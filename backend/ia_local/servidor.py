"""Puente local entre CodeQuest y un modelo de Ollama (Modelo de IA #1).

Sirve frontend/ y atiende POST /api/ia/ejercicios con el contrato de docs/api.md.
El modelo propone el ejercicio; este servidor ejecuta el código en un proceso
aparte, calcula la salida esperada y los casos, y reintenta si algo falla.
Solo usa la biblioteca estándar (Python 3.9 o superior).

Uso:  python3 backend/ia_local/servidor.py            (puerto 8090)
Variables: CQ_PUERTO, CQ_HOST, OLLAMA_URL, CQ_MODELO, CQ_INTENTOS
"""
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
FRONTEND = RAIZ / "frontend"
DATA = FRONTEND / "data"
OLLAMA = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11435")
MODELO = os.environ.get("CQ_MODELO", "qwen4:35b-a3b-q4_K_M")
INTENTOS = int(os.environ.get("CQ_INTENTOS", "3"))
MAX_CUERPO = 20_000

TIPOS = ("arrastre", "explicacion", "desde-cero")
USOS = {"clase": "ejercitar en clase", "control": "un control (evaluación corta)", "solemne": "una solemne (prueba)"}
DIFICULTADES = {
    1: "básica: un solo concepto, 3 a 6 líneas, nombres y datos muy concretos",
    2: "media: combina dos conceptos, 6 a 12 líneas",
    3: "avanzada: combina varios conceptos y casos borde, 10 a 20 líneas",
}

# Las mismas construcciones que revisa frontend/js/core/verificador.js
CONSTRUCCIONES = {
    "print": r"\bprint\s*\(",
    "if": r"\bif\b",
    "for": r"\bfor\b",
    "while": r"(?m)^\s*while\b",
    "def": r"(?m)^\s*def\s+\w+\s*\(",
    "return": r"(?m)^\s*(.*:\s*)?return\b",
    "class": r"(?m)^\s*class\s+\w+",
    "herencia": r"(?m)^\s*class\s+\w+\s*\(\s*\w+",
    "try": r"(?ms)^\s*try\s*:.*^\s*except\b",
    "conversion": r"\b(int|float)\s*\(",
    "lista": r"(=|\(|return|in)\s*\[|\blist\s*\(",
    "diccionario": r"(=|\(|return)\s*\{|\bdict\s*\(",
}
HUECO = re.compile(r"\{\{(.+?)\}\}")


def limpiar(codigo):
    """Vacía cadenas y quita comentarios, como limpiar() del verificador."""
    patron = r'("""|\'\'\')[\s\S]*?\1|"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'|#[^\n]*'
    return re.sub(patron, lambda m: "" if m.group(0)[0] == "#" else '""' + re.sub(r"[^\n]", "", m.group(0)), codigo)


# ------------------------------------------------------------- ejecución aislada
EJECUTOR = r'''
import contextlib, io, json, sys
d = json.load(sys.stdin)
ns, buf = {"__name__": "__main__"}, io.StringIO()
try:
    with contextlib.redirect_stdout(buf):
        exec(compile(d["codigo"], "<ejercicio>", "exec"), ns)
        casos = [repr(eval(e, ns)) for e in d["entradas"]]
    r = {"ok": True, "salida": buf.getvalue().rstrip("\n"), "casos": casos}
except BaseException as e:
    r = {"ok": False, "error": "%s: %s" % (type(e).__name__, e)}
sys.__stdout__.write(json.dumps(r))
'''


def ejecutar(codigo, entradas=()):
    """Corre el código en otro proceso, en una carpeta temporal y con 5 s de límite."""
    with tempfile.TemporaryDirectory() as tmp:
        try:
            p = subprocess.run([sys.executable, "-I", "-c", EJECUTOR], cwd=tmp, capture_output=True, text=True,
                               input=json.dumps({"codigo": codigo, "entradas": list(entradas)}), timeout=5)
        except subprocess.TimeoutExpired:
            raise ValueError("el programa tardó más de 5 segundos (¿un bucle infinito o un input()?)")
    try:
        r = json.loads(p.stdout)
    except ValueError:
        raise ValueError("el programa terminó sin resultado: " + p.stderr.strip()[-300:])
    if not r["ok"]:
        raise ValueError("el programa falla al ejecutarse: " + r["error"])
    return r


# ----------------------------------------------------------- formato y validación
def esquema(tipo, subtemas):
    base = {"nombre": {"type": "string"}, "subtema": {"type": "string", "enum": subtemas}, "enunciado": {"type": "string"}}
    texto = {"type": "string"}
    if tipo == "arrastre":
        extra = {"codigo": texto, "distractores": {"type": "array", "items": texto, "minItems": 2, "maxItems": 4}}
    elif tipo == "explicacion":
        linea = {"type": "object", "properties": {"codigo": texto, "explicacion": texto}, "required": ["codigo", "explicacion"]}
        extra = {"lineas": {"type": "array", "items": linea, "minItems": 3, "maxItems": 12}}
    else:
        extra = {"inicial": texto, "solucion": texto,
                 "requiere": {"type": "array", "items": {"type": "string", "enum": list(CONSTRUCCIONES)}, "minItems": 1},
                 "casos": {"type": "array", "items": texto, "maxItems": 4}}
    props = {**base, **extra}
    return {"type": "object", "properties": props, "required": list(props)}


def validar(tipo, b, subtemas):
    """Devuelve {nombre, subtema, enunciado, contenido} o lanza ValueError con el motivo."""
    nombre, enunciado = b["nombre"].strip(), b["enunciado"].strip()
    if not nombre or len(nombre) > 80:
        raise ValueError("el nombre debe tener entre 1 y 80 caracteres")
    if not enunciado:
        raise ValueError("falta el enunciado")
    if b["subtema"] not in subtemas:
        raise ValueError("el subtema debe ser uno de: " + ", ".join(subtemas))
    codigos = [b.get("codigo", ""), b.get("solucion", "")] + [l["codigo"] for l in b.get("lineas", [])]
    if any(re.search(r"\binput\s*\(", c) for c in codigos):
        raise ValueError("no uses input(): el programa debe usar datos fijos")

    if tipo == "arrastre":
        codigo = b["codigo"].strip("\n")
        claves = HUECO.findall(codigo)
        if not 1 <= len(claves) <= 6:
            raise ValueError("marca entre 1 y 6 fragmentos con llaves dobles {{...}}")
        distractores = list(dict.fromkeys(x.strip() for x in b["distractores"] if x.strip()))
        if not distractores or any(x in claves for x in distractores):
            raise ValueError("los distractores deben ser fragmentos incorrectos distintos de las respuestas")
        r = ejecutar(HUECO.sub(r"\1", codigo))
        contenido = {"codigo": codigo, "distractores": distractores, "salidaEsperada": r["salida"]}
    elif tipo == "explicacion":
        lineas = [{"codigo": l["codigo"].rstrip(), "explicacion": l["explicacion"].strip()} for l in b["lineas"] if l["codigo"].strip()]
        if len(lineas) < 3 or any(not l["explicacion"] for l in lineas):
            raise ValueError("cada línea de código necesita su explicación (mínimo 3 líneas)")
        r = ejecutar("\n".join(l["codigo"] for l in lineas))
        contenido = {"lineas": lineas, "salidaEsperada": r["salida"]}
    else:
        solucion, inicial = b["solucion"].strip("\n"), b["inicial"].strip("\n")
        requiere = list(dict.fromkeys(b["requiere"]))
        faltan = [c for c in requiere if not re.search(CONSTRUCCIONES[c], limpiar(solucion))]
        if faltan:
            raise ValueError("la solución no usa lo que exige en requiere: " + ", ".join(faltan))
        if not inicial or inicial == solucion:
            raise ValueError("el código inicial debe ser un punto de partida, distinto de la solución")
        entradas = [c.strip() for c in b["casos"] if c.strip()]
        r = ejecutar(solucion, entradas)
        contenido = {"inicial": inicial, "solucion": solucion, "requiere": requiere, "salidaEsperada": r["salida"],
                     "casos": [{"entrada": e, "salida": s} for e, s in zip(entradas, r["casos"])]}
    if not contenido["salidaEsperada"]:
        raise ValueError("el programa no imprime nada: termina con un print() del resultado")
    return {"nombre": nombre, "subtema": b["subtema"], "enunciado": enunciado, "contenido": contenido}


# ------------------------------------------------------------------- indicación
def leer_json(nombre):
    return json.loads((DATA / f"{nombre}.json").read_text(encoding="utf-8"))


def extraer_texto(extension, datos):
    """Texto plano de un documento (txt, md, py, docx o los PDF simples de data/docs), hasta 4000 caracteres."""
    try:
        if extension == "docx":
            with zipfile.ZipFile(io.BytesIO(datos)) as z:
                xml = z.read("word/document.xml").decode("utf-8")
            texto = re.sub(r"<[^>]+>", " ", re.sub(r"</w:p>", "\n", xml))
        elif extension == "pdf":
            crudo = datos.decode("cp1252", "replace")
            texto = "\n".join(re.sub(r"\\([()\\])", r"\1", t) for t in re.findall(r"\(((?:\\.|[^\\)])*)\) Tj", crudo))
        elif extension in ("txt", "md", "py"):
            texto = datos.decode("utf-8", "replace")
        else:
            return ""
    except (zipfile.BadZipFile, KeyError):
        return ""
    return re.sub(r"[ \t]+", " ", texto).strip()[:4000]


def texto_documento(documento_id):
    """(título, texto) de un documento de data/docs, para usarlo de base."""
    doc = next((d for d in leer_json("documentos") if d["id"] == documento_id), None)
    if not doc or not doc.get("url"):
        return None
    ruta = (FRONTEND / doc["url"]).resolve()
    if FRONTEND.resolve() not in ruta.parents or not ruta.is_file():
        return None
    return doc["titulo"], extraer_texto(doc["extension"], ruta.read_bytes())


REGLAS = {
    "arrastre": (
        "Tipo «Completar código»: un programa corto en el que el estudiante arrastra fragmentos a los espacios. "
        "En «codigo» marca cada fragmento que el estudiante debe poner con llaves dobles, por ejemplo total = {{0}}. "
        "Al quitar las llaves el programa debe ser Python válido. No pongas llaves dobles dentro de f-strings ni de diccionarios. "
        "«distractores» son 2 a 4 fragmentos incorrectos pero creíbles (errores típicos), distintos de las respuestas."),
    "explicacion": (
        "Tipo «Código explicado»: material de estudio. Escribe el programa en «lineas», una línea de código por elemento, "
        "conservando la sangría con espacios. Cada línea lleva una explicación breve y precisa de qué hace y por qué."),
    "desde-cero": (
        "Tipo «Programar desde cero»: el estudiante escribe la solución completa. «inicial» es el punto de partida que verá "
        "(datos de ejemplo y comentarios con lo que falta, sin resolverlo). «solucion» es una solución completa y correcta. "
        "«requiere» lista las construcciones que la solución debe usar: " + ", ".join(CONSTRUCCIONES) + ". "
        "Si la solución define funciones, en «casos» escribe de 2 a 4 llamadas de prueba como expresiones de Python, "
        "por ejemplo contar_vocales(\"murcielago\"); si no define funciones, deja «casos» vacío."),
}


def ejemplo(tipo, tema):
    """Un ejercicio del banco, del mismo tipo, en el formato de salida del modelo."""
    banco = [e for e in leer_json("ejercicios") if e["tipo"] == tipo]
    e = next((x for x in banco if x["tema"] == tema), banco[0] if banco else None)
    if not e:
        return None
    c = e["contenido"]
    salida = {"nombre": e["nombre"], "subtema": e["subtema"], "enunciado": e["enunciado"]}
    if tipo == "arrastre":
        salida.update(codigo=c["codigo"], distractores=c["distractores"])
    elif tipo == "explicacion":
        salida.update(lineas=c["lineas"])
    else:
        salida.update(inicial=c["inicial"], solucion=c["solucion"], requiere=c["requiere"], casos=[x["entrada"] for x in c["casos"]])
    return json.dumps(salida, ensure_ascii=False)


def mensajes(p, tema):
    sistema = (
        "Eres el generador de ejercicios de CodeQuest, una plataforma para enseñar Python en una universidad chilena. "
        "Escribes en español de Chile, tuteando (usa «tú», nunca «vos» ni voseo como «escribí» o «fijate»), "
        "con contextos cotidianos de Chile (pesos chilenos, notas de 1,0 a 7,0, ciudades, transporte, comida). "
        "Los programas usan datos fijos: nunca input(), nunca bibliotecas externas, y terminan mostrando el resultado con print(). "
        "Si el tema es de archivos, el programa crea el archivo que lee y lo borra al final con os.remove. "
        "El nombre del ejercicio es corto (máximo 6 palabras). El enunciado dice qué debe lograr el estudiante, en 1 a 3 oraciones. "
        "Responde solo con el JSON pedido.")
    partes = [
        f"Crea un ejercicio nuevo del tema «{tema['nombre']}» ({tema['descripcion']}).",
        f"Elige el subtema entre: {', '.join(tema['subtemas'])}.",
        f"Dificultad {DIFICULTADES[p['dificultad']]}.",
        f"Se usará en {USOS[p['uso']]}.",
        REGLAS[p["tipo"]],
    ]
    if p.get("subtema"):
        partes.append(f"Usa el subtema «{p['subtema']}».")
    doc = p.get("documento") or (texto_documento(p["documentoId"]) if p.get("documentoId") else None)
    if doc and doc[1]:
        partes.append(f"Basa el ejercicio en este documento del curso, «{doc[0]}»:\n\"\"\"\n{doc[1]}\n\"\"\"")
    if p.get("instrucciones"):
        partes.append(f"Indicaciones del profesor (síguelas si no contradicen lo anterior): {p['instrucciones']}")
    evitar = sorted({e["nombre"] for e in leer_json("ejercicios") if e["tema"] == p["tema"]} | set(p.get("evitar") or []))
    if evitar:
        partes.append("No repitas estos ejercicios que ya existen: " + "; ".join(evitar) + ".")
    ej = ejemplo(p["tipo"], p["tema"])
    if ej:
        partes.append("Ejemplo del formato (de otro ejercicio; no lo copies):\n" + ej)
    return [{"role": "system", "content": sistema}, {"role": "user", "content": "\n\n".join(partes)}]


# ------------------------------------------------------------------- generación
def ollama(ruta, cuerpo=None, espera=600):
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    pedido = urllib.request.Request(OLLAMA + ruta, data=datos, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(pedido, timeout=espera) as r:
        return json.loads(r.read())


def leer_pedido(p):
    """Normaliza y valida el cuerpo de POST /ia/ejercicios."""
    ontologia = {t["id"]: t for t in leer_json("ontologia")}
    if p.get("tema") not in ontologia:
        raise LookupError("Tema desconocido.")
    if p.get("tipo") not in TIPOS:
        raise LookupError("Tipo de ejercicio desconocido.")
    try:
        dificultad = int(p.get("dificultad") or 1)
    except (TypeError, ValueError):
        dificultad = 0
    if dificultad not in DIFICULTADES:
        raise LookupError("La dificultad debe ser 1, 2 o 3.")
    uso = "clase" if p["tipo"] == "explicacion" else (p.get("uso") or "clase")
    if uso not in USOS:
        raise LookupError("Uso desconocido.")
    subtema = p.get("subtema") if p.get("subtema") in ontologia[p["tema"]]["subtemas"] else None
    return {"tema": p["tema"], "tipo": p["tipo"], "dificultad": dificultad, "uso": uso, "subtema": subtema,
            "documentoId": p.get("documentoId") or None, "instrucciones": str(p.get("instrucciones") or "")[:1000],
            "evitar": [str(x) for x in (p.get("evitar") or [])][:200],
            "documento": p.get("documento")}, ontologia[p["tema"]]


def generar(pedido):
    """Pide el ejercicio al modelo y lo valida; ante un error, le muestra el motivo y reintenta."""
    p, tema = leer_pedido(pedido)
    subtemas = [p["subtema"]] if p["subtema"] else tema["subtemas"]
    historia = mensajes(p, tema)
    motivo = None
    for intento in range(1, INTENTOS + 1):
        r = ollama("/api/chat", {
            "model": MODELO, "messages": historia, "stream": False, "think": "low", "keep_alive": "30m",
            "format": esquema(p["tipo"], subtemas), "options": {"num_ctx": 16384, "temperature": 0.7},
        })
        texto = r["message"]["content"]
        try:
            resultado = validar(p["tipo"], json.loads(texto), subtemas)
            resultado["modelo"] = MODELO
            resultado["intentos"] = intento
            return resultado
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            motivo = str(e) or type(e).__name__
            print(f"[ia] intento {intento} rechazado: {motivo}", file=sys.stderr)
            historia = historia + [{"role": "assistant", "content": texto},
                                   {"role": "user", "content": f"Ese ejercicio no sirve: {motivo}. Corrígelo y responde de nuevo el JSON completo."}]
    raise RuntimeError(f"El modelo no logró un ejercicio válido en {INTENTOS} intentos (último problema: {motivo}).")


# ---------------------------------------------------------------------- HTTP
class Manejador(SimpleHTTPRequestHandler):
    def responder(self, estado, cuerpo):
        datos = json.dumps(cuerpo, ensure_ascii=False).encode()
        self.send_response(estado)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(datos)

    def do_GET(self):
        if self.path.split("?")[0].endswith("/api/ia/estado"):
            try:
                cargados = [m["name"] for m in ollama("/api/ps", espera=3).get("models", [])]
                return self.responder(200, {"conectado": True, "modelo": MODELO, "cargado": MODELO in cargados})
            except OSError:
                return self.responder(503, {"conectado": False, "mensaje": "Ollama no responde."})
        return super().do_GET()

    def do_POST(self):
        if not self.path.split("?")[0].endswith("/api/ia/ejercicios"):
            return self.responder(404, {"mensaje": "Ruta desconocida."})
        largo = int(self.headers.get("Content-Length") or 0)
        if largo > MAX_CUERPO:
            return self.responder(413, {"mensaje": "La solicitud es demasiado grande."})
        try:
            pedido = json.loads(self.rfile.read(largo) or b"{}")
            inicio = time.time()
            resultado = generar(pedido)
            print(f"[ia] {pedido.get('tema')}/{pedido.get('tipo')} listo en {time.time() - inicio:.0f} s", file=sys.stderr)
            self.responder(200, resultado)
        except (LookupError, ValueError) as e:
            self.responder(400, {"mensaje": str(e)})
        except OSError:
            self.responder(503, {"mensaje": "El modelo de IA no responde. Revisa que Ollama esté en marcha."})
        except RuntimeError as e:
            self.responder(502, {"mensaje": str(e)})


if __name__ == "__main__":
    host, puerto = os.environ.get("CQ_HOST", "0.0.0.0"), int(os.environ.get("CQ_PUERTO", "8090"))
    servidor = ThreadingHTTPServer((host, puerto), partial(Manejador, directory=str(FRONTEND)))
    print(f"CodeQuest en http://{host}:{puerto}  ·  modelo {MODELO} en {OLLAMA}", file=sys.stderr)
    def precargar():
        """Carga el modelo en memoria para que el primer pedido no espere."""
        try:
            ollama("/api/generate", {"model": MODELO, "keep_alive": "30m"})
        except OSError as e:
            print(f"Aviso: Ollama no responde en {OLLAMA} ({e})", file=sys.stderr)

    threading.Thread(target=precargar, daemon=True).start()
    servidor.serve_forever()

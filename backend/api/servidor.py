"""Backend de CodeQuest sobre PostgreSQL.

Implementa el contrato de docs/api.md: recursos, sesión con cookie HttpOnly,
permisos por rol, Elo y notas calculados en el servidor, archivos y el
modelo de IA #1 (backend/ia_local). También sirve frontend/.

Requiere Python 3.9 o superior y psycopg 3 (ver requirements.txt).
Configuración en variables de entorno o en backend/api/.env:
  CQ_DB       postgresql://usuario:clave@127.0.0.1:5433/codequest   (obligatoria)
  CQ_HOST     0.0.0.0        CQ_PUERTO   8090
Uso:  python3 backend/api/servidor.py
"""
import email
import hashlib
import hmac
import importlib.util
import json
import os
import re
import secrets
import sys
import threading
import time
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

import psycopg
from psycopg import errors
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

AQUI = Path(__file__).resolve().parent
FRONTEND = AQUI.parents[1] / "frontend"

# backend/ia_local/servidor.py, cargado por ruta porque este archivo tiene el mismo nombre.
_spec = importlib.util.spec_from_file_location("ia_local", AQUI.parent / "ia_local" / "servidor.py")
ia = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ia)


def cargar_env(ruta):
    if ruta.exists():
        for linea in ruta.read_text(encoding="utf-8").splitlines():
            if "=" in linea and not linea.lstrip().startswith("#"):
                k, v = linea.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())


cargar_env(AQUI / ".env")
DB = os.environ.get("CQ_DB")
SESION_HORAS = 12
COOKIE = "cq_sesion"
MAX_JSON = 2 * 1024 ** 2
MAX_ARCHIVO = 20 * 1024 ** 2
ID_VALIDO = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
ELO_DIFICULTAD = {1: 1000, 2: 1250, 3: 1500}
EXTENSIONES = {"pdf", "docx", "pptx", "txt", "md", "py"}


class Fallo(Exception):
    def __init__(self, estado, mensaje):
        super().__init__(mensaje)
        self.estado, self.mensaje = estado, mensaje


def conectar():
    return psycopg.connect(DB, row_factory=dict_row)


# ------------------------------------------------------------------- claves
ITERACIONES = 600_000


def hash_clave(clave):
    sal = secrets.token_bytes(16)
    h = hashlib.pbkdf2_hmac("sha256", clave.encode(), sal, ITERACIONES)
    return f"pbkdf2_sha256${ITERACIONES}${sal.hex()}${h.hex()}"


def verificar_clave(clave, guardado):
    try:
        _, it, sal, h = guardado.split("$")
        calculado = hashlib.pbkdf2_hmac("sha256", clave.encode(), bytes.fromhex(sal), int(it))
        return hmac.compare_digest(calculado.hex(), h)
    except (ValueError, TypeError):
        return False


# ------------------------------------------- reglas (copia de frontend/js/core/elo.js)
def variacion_elo(elo_estudiante, elo_ejercicio, intentos):
    esperado = 1 / (1 + 10 ** ((elo_ejercicio - elo_estudiante) / 400))
    resultado = max(0.4, 1 - 0.15 * (intentos - 1))
    return max(1, round_js(32 * (resultado - esperado)))


def calcular_nota(logro):
    n = 1 + 3 * logro / 0.6 if logro < 0.6 else 4 + 3 * (logro - 0.6) / 0.4
    return round_js(n * 10) / 10


def round_js(x):
    """Math.round de JavaScript: los .5 suben siempre (round() de Python redondea al par)."""
    return int(Decimal(str(x)).quantize(Decimal(1), rounding="ROUND_HALF_UP")) if x >= 0 else -round_js(-x)


def promedio(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def nuevo_id(prefijo):
    return f"{prefijo}-{int(time.time() * 1000):x}{secrets.token_hex(2)}"


# ------------------------------------------------------------ lecturas SQL
SQL = {
    "profesores": "SELECT id, nombre, correo, departamento, oficina FROM profesores",
    "secciones": 'SELECT id, nombre, horario, sala, profesor_id AS "profesorId" FROM secciones',
    "estudiantes": """
        SELECT e.id, e.nombre, e.seccion_id AS "seccionId", e.elo,
          COALESCE((SELECT json_agg(json_build_object('evaluacion', n.evaluacion, 'fecha', n.fecha, 'nota', n.nota) ORDER BY n.fecha, n.id)
                    FROM notas n WHERE n.estudiante_id = e.id), '[]') AS notas,
          COALESCE((SELECT json_agg(json_build_object('fecha', h.fecha, 'elo', h.elo) ORDER BY h.fecha)
                    FROM historial_elo h WHERE h.estudiante_id = e.id), '[]') AS "historialElo"
        FROM estudiantes e""",
    "ontologia": "SELECT id, nombre, descripcion, subtemas FROM ontologia",
    "ejercicios": """SELECT id, nombre, tema, subtema, tipo, uso, dificultad, elo, enunciado, fecha,
                            autor_id AS "autorId", contenido FROM ejercicios""",
    "tests": """
        SELECT t.id, t.clave, t.nombre, t.creado,
          COALESCE((SELECT array_agg(te.ejercicio_id ORDER BY te.orden) FROM test_ejercicios te WHERE te.test_id = t.id), '{}') AS ejercicios
        FROM tests t""",
    "entregas": """SELECT id, test_id AS "testId", estudiante_id AS "estudianteId", nombre_test AS "nombreTest",
                          unido, entregado, resultados, nota FROM entregas""",
    "intentos": """SELECT id, estudiante_id AS "estudianteId", ejercicio_id AS "ejercicioId", intentos, segundos,
                          resuelto, fecha FROM intentos""",
    "documentos": "SELECT id, titulo, archivo, tema, extension, bytes, fecha, url FROM documentos",
}
ORDEN = {"ontologia": " ORDER BY orden, id", "tests": " ORDER BY t.creado, t.id"}
ALIAS = {"estudiantes": "e.", "tests": "t."}


def leer(cur, recurso, u, id_=None):
    """Filas visibles para el usuario `u`, ya en el formato de frontend/data/*.json."""
    a = ALIAS.get(recurso, "")
    condiciones, params = [], []
    if id_ is not None:
        condiciones.append(f"{a}id = %s")
        params.append(id_)
    if u["rol"] == "estudiante":
        if recurso == "estudiantes":
            condiciones.append("e.id = %s")
            params.append(u["id"])
        elif recurso in ("intentos", "entregas"):
            condiciones.append("estudiante_id = %s")
            params.append(u["id"])
        elif recurso == "tests":
            condiciones.append("t.id IN (SELECT test_id FROM entregas WHERE estudiante_id = %s)")
            params.append(u["id"])
        elif recurso == "ejercicios":
            # Los de clase, más los de los tests a los que se unió.
            condiciones.append("(uso = 'clase' OR id IN (SELECT te.ejercicio_id FROM test_ejercicios te "
                               "JOIN entregas en ON en.test_id = te.test_id WHERE en.estudiante_id = %s))")
            params.append(u["id"])
    sql = SQL[recurso] + (" WHERE " + " AND ".join(condiciones) if condiciones else "") + ORDEN.get(recurso, f" ORDER BY length({a}id), {a}id")
    filas = cur.execute(sql, params).fetchall()
    if u["rol"] == "estudiante":
        for f in filas:
            if recurso == "tests":
                f.pop("clave", None)
            elif recurso == "ejercicios":
                f["contenido"].pop("solucion", None)
    return filas


# ----------------------------------------------------------- escrituras
def exigir(condicion, estado, mensaje):
    if not condicion:
        raise Fallo(estado, mensaje)


def solo_profesor(u):
    exigir(u["rol"] == "profesor", 403, "Solo un profesor puede hacer esto.")


def texto(item, campo, maximo=500, obligatorio=True):
    v = item.get(campo)
    v = "" if v is None else str(v).strip()
    exigir(v or not obligatorio, 400, f"Falta «{campo}».")
    exigir(len(v) <= maximo, 400, f"«{campo}» es demasiado largo.")
    return v


def guardar(cur, recurso, id_, item, u):
    """PUT /{recurso}/{id}: crea o reemplaza, solo con los campos que el rol puede cambiar."""
    exigir(ID_VALIDO.match(id_), 400, "Identificador inválido.")
    if recurso == "estudiantes":
        exigir(u["rol"] == "profesor" or u["id"] == id_, 403, "Solo puedes cambiar tu propio perfil.")
        actual = cur.execute("SELECT id FROM estudiantes WHERE id = %s", [id_]).fetchone()
        exigir(actual, 404, "Ese estudiante no existe.")
        seccion = item.get("seccionId")
        exigir(seccion is None or cur.execute("SELECT 1 FROM secciones WHERE id = %s", [seccion]).fetchone(), 400, "Esa sección no existe.")
        cur.execute("UPDATE estudiantes SET seccion_id = %s WHERE id = %s", [seccion, id_])
        if u["rol"] == "profesor" and item.get("nombre"):
            cur.execute("UPDATE estudiantes SET nombre = %s WHERE id = %s", [texto(item, "nombre", 120), id_])
    elif recurso == "entregas":
        # El estudiante guarda la respuesta de cada ejercicio; la nota la pone POST /tests/{id}/entregar.
        exigir(u["rol"] == "estudiante", 403, "Las entregas las responde el estudiante.")
        e = cur.execute("SELECT test_id, estudiante_id, nota FROM entregas WHERE id = %s FOR UPDATE", [id_]).fetchone()
        exigir(e and e["estudiante_id"] == u["id"], 404, "Esa entrega no existe.")
        exigir(e["nota"] is None, 409, "Este test ya fue entregado.")
        validos = {r["ejercicio_id"] for r in cur.execute("SELECT ejercicio_id FROM test_ejercicios WHERE test_id = %s", [e["test_id"]])}
        resultados = item.get("resultados") or {}
        exigir(isinstance(resultados, dict) and set(resultados) <= validos, 400, "Respuestas de ejercicios que no son de este test.")
        exigir(all(isinstance(v, (int, float)) and 0 <= v <= 1 for v in resultados.values()), 400, "Cada resultado va de 0 a 1.")
        cur.execute("UPDATE entregas SET resultados = %s WHERE id = %s", [Jsonb(resultados), id_])
    else:
        solo_profesor(u)
        if recurso == "ejercicios":
            dificultad = item.get("dificultad")
            exigir(dificultad in ELO_DIFICULTAD, 400, "La dificultad debe ser 1, 2 o 3.")
            exigir(isinstance(item.get("contenido"), dict), 400, "Falta el contenido del ejercicio.")
            tipo = item.get("tipo")
            previo = cur.execute("SELECT autor_id FROM ejercicios WHERE id = %s", [id_]).fetchone()
            cur.execute("""
                INSERT INTO ejercicios (id, nombre, tema, subtema, tipo, uso, dificultad, elo, enunciado, fecha, autor_id, contenido)
                VALUES (%(id)s, %(nombre)s, %(tema)s, %(subtema)s, %(tipo)s, %(uso)s, %(dif)s, %(elo)s, %(enunciado)s,
                        COALESCE(%(fecha)s::date, current_date), %(autor)s, %(contenido)s)
                ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre, tema = EXCLUDED.tema, subtema = EXCLUDED.subtema,
                  tipo = EXCLUDED.tipo, uso = EXCLUDED.uso, dificultad = EXCLUDED.dificultad, elo = EXCLUDED.elo,
                  enunciado = EXCLUDED.enunciado, contenido = EXCLUDED.contenido""", {
                "id": id_, "nombre": texto(item, "nombre", 80), "tema": item.get("tema"), "subtema": texto(item, "subtema", 80),
                "tipo": tipo, "uso": "clase" if tipo == "explicacion" else item.get("uso"), "dif": dificultad,
                "elo": ELO_DIFICULTAD[dificultad], "enunciado": texto(item, "enunciado", 2000), "fecha": item.get("fecha"),
                "autor": previo["autor_id"] if previo else u["id"], "contenido": Jsonb(item["contenido"])})
        elif recurso == "tests":
            ejercicios = item.get("ejercicios") or []
            exigir(isinstance(ejercicios, list) and ejercicios, 400, "Elige al menos un ejercicio.")
            cur.execute("""INSERT INTO tests (id, clave, nombre, creado) VALUES (%s, %s, %s, COALESCE(%s::date, current_date))
                           ON CONFLICT (id) DO UPDATE SET clave = EXCLUDED.clave, nombre = EXCLUDED.nombre""",
                        [id_, texto(item, "clave", 80), texto(item, "nombre", 120), item.get("creado")])
            cur.execute("DELETE FROM test_ejercicios WHERE test_id = %s", [id_])
            for orden, ej in enumerate(dict.fromkeys(ejercicios)):
                cur.execute("INSERT INTO test_ejercicios (test_id, ejercicio_id, orden) VALUES (%s, %s, %s)", [id_, ej, orden])
        elif recurso == "secciones":
            previo = cur.execute("SELECT profesor_id FROM secciones WHERE id = %s", [id_]).fetchone()
            exigir(not previo or previo["profesor_id"] == u["id"], 403, "Solo puedes cambiar tus propias secciones.")
            cur.execute("""INSERT INTO secciones (id, nombre, horario, sala, profesor_id) VALUES (%s, %s, %s, %s, %s)
                           ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre, horario = EXCLUDED.horario, sala = EXCLUDED.sala""",
                        [id_, texto(item, "nombre", 80), texto(item, "horario", 120, False), texto(item, "sala", 80, False), u["id"]])
        elif recurso == "profesores":
            exigir(id_ == u["id"], 403, "Solo puedes cambiar tu propio perfil.")
            cur.execute("UPDATE profesores SET nombre = %s, departamento = %s, oficina = %s WHERE id = %s",
                        [texto(item, "nombre", 120), texto(item, "departamento", 120, False), texto(item, "oficina", 80, False), id_])
        elif recurso == "documentos":
            extension = texto(item, "extension", 10).lower()
            exigir(extension in EXTENSIONES, 400, "Tipo de archivo no permitido.")
            previo = cur.execute("SELECT url, contenido IS NOT NULL AS subido FROM documentos WHERE id = %s", [id_]).fetchone()
            url = previo["url"] if previo and previo["url"] and not previo["subido"] else f"api/documentos/{id_}/archivo"
            cur.execute("""INSERT INTO documentos (id, titulo, archivo, tema, extension, bytes, fecha, url)
                           VALUES (%s, %s, %s, %s, %s, %s, COALESCE(%s::date, current_date), %s)
                           ON CONFLICT (id) DO UPDATE SET titulo = EXCLUDED.titulo, archivo = EXCLUDED.archivo,
                             tema = EXCLUDED.tema, extension = EXCLUDED.extension, url = EXCLUDED.url""",
                        [id_, texto(item, "titulo", 160), texto(item, "archivo", 160), item.get("tema"), extension,
                         int(item.get("bytes") or 0), item.get("fecha"), url])
        elif recurso == "ontologia":
            subtemas = item.get("subtemas") or []
            exigir(isinstance(subtemas, list) and all(isinstance(s, str) for s in subtemas), 400, "Los subtemas deben ser textos.")
            cur.execute("""INSERT INTO ontologia (id, nombre, descripcion, subtemas, orden)
                           VALUES (%s, %s, %s, %s, (SELECT COALESCE(max(orden), 0) + 1 FROM ontologia))
                           ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion,
                             subtemas = EXCLUDED.subtemas""",
                        [id_, texto(item, "nombre", 120), texto(item, "descripcion", 500, False), subtemas])
        else:
            raise Fallo(405, "Este recurso no se modifica así.")
    return leer(cur, recurso, u, id_)[0]


EN_USO = {
    "ejercicios": "Está en un test. Elimina primero ese test.",
    "secciones": "La sección todavía tiene estudiantes.",
    "ontologia": "Hay ejercicios o documentos de ese tema.",
}


def eliminar(cur, recurso, id_, u):
    solo_profesor(u)
    exigir(recurso in ("ejercicios", "tests", "secciones", "documentos", "ontologia"), 405, "Este recurso no se elimina así.")
    if recurso == "secciones":
        previo = cur.execute("SELECT profesor_id FROM secciones WHERE id = %s", [id_]).fetchone()
        exigir(not previo or previo["profesor_id"] == u["id"], 403, "Solo puedes eliminar tus propias secciones.")
    try:
        with cur.connection.transaction():
            cur.execute(f"DELETE FROM {recurso} WHERE id = %s", [id_])
    except errors.ForeignKeyViolation:
        raise Fallo(409, EN_USO.get(recurso, "Hay datos que dependen de este elemento."))


# ---------------------------------------------------------------- operaciones
def iniciar_sesion(cur, cuerpo):
    correo = str(cuerpo.get("correo") or "").strip().lower()
    u = cur.execute("SELECT id, correo, clave, rol, nombre FROM usuarios WHERE correo = %s", [correo]).fetchone()
    if not u or not verificar_clave(str(cuerpo.get("clave") or ""), u["clave"]):
        raise Fallo(401, "El correo o la contraseña no coinciden. Revísalos e inténtalo otra vez.")
    if u["rol"] != cuerpo.get("rol"):
        otro = "Profesor" if u["rol"] == "profesor" else "Estudiante"
        raise Fallo(400, f"Esta cuenta es de {u['rol']}. Cambia el selector a «{otro}» para entrar.")
    token = secrets.token_urlsafe(32)
    cur.execute("DELETE FROM sesiones WHERE expira < now()")
    cur.execute("INSERT INTO sesiones (token_hash, usuario_id, expira) VALUES (%s, %s, %s)",
                [hashlib.sha256(token.encode()).hexdigest(), u["id"], datetime.now(timezone.utc) + timedelta(hours=SESION_HORAS)])
    return token, {k: u[k] for k in ("id", "nombre", "correo", "rol")}


def usuario_de(cur, token):
    if not token:
        return None
    return cur.execute("""SELECT u.id, u.nombre, u.correo, u.rol FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
                          WHERE s.token_hash = %s AND s.expira > now()""", [hashlib.sha256(token.encode()).hexdigest()]).fetchone()


def ranking(cur, limite):
    limite = max(1, min(100, limite))
    return cur.execute("SELECT nombre, elo FROM estudiantes ORDER BY elo DESC, nombre LIMIT %s", [limite]).fetchall()


def resumen(cur, id_, u):
    exigir(u["rol"] == "profesor" or u["id"] == id_, 403, "Solo puedes ver tu propio resumen.")
    todos = cur.execute("SELECT id FROM estudiantes ORDER BY elo DESC, nombre").fetchall()
    posicion = next((i for i, e in enumerate(todos, 1) if e["id"] == id_), None)
    exigir(posicion, 404, "Ese estudiante no existe.")
    e = leer(cur, "estudiantes", {"rol": "profesor"}, id_)[0]
    resueltos = cur.execute("SELECT count(*) AS n FROM intentos WHERE estudiante_id = %s AND resuelto", [id_]).fetchone()["n"]
    return {**e, "posicion": posicion, "total": len(todos), "promedio": promedio([n["nota"] for n in e["notas"]]), "resueltos": resueltos}


def metricas(cur, seccion_ids, u):
    """Igual que metricasSeccion() de estudianteService.js."""
    solo_profesor(u)
    prof = {"rol": "profesor"}
    estudiantes = [e for e in leer(cur, "estudiantes", prof) if e["seccionId"] in seccion_ids]
    ids = {e["id"] for e in estudiantes}
    intentos = [i for i in leer(cur, "intentos", prof) if i["estudianteId"] in ids]
    ejercicios = leer(cur, "ejercicios", prof)
    evaluaciones = []
    for e in estudiantes:
        for n in e["notas"]:
            if not any(x["nombre"] == n["evaluacion"] for x in evaluaciones):
                evaluaciones.append({"nombre": n["evaluacion"], "fecha": n["fecha"]})
    evaluaciones.sort(key=lambda x: x["fecha"])

    def nota_de(e, ev):
        return next((n["nota"] for n in e["notas"] if n["evaluacion"] == ev), None)

    def ultimo_elo(e, fecha):
        previos = [p["elo"] for p in e["historialElo"] if p["fecha"] <= fecha]
        return previos[-1] if previos else None

    fechas = sorted({p["fecha"] for e in estudiantes for p in e["historialElo"]})
    por_ejercicio = []
    for ej in ejercicios:
        propios = [i for i in intentos if i["ejercicioId"] == ej["id"]]
        if propios:
            por_ejercicio.append({"id": ej["id"], "nombre": ej["nombre"], "tema": ej["tema"], "estudiantes": len(propios),
                                  "segundos": promedio([i["segundos"] for i in propios]), "intentos": promedio([i["intentos"] for i in propios])})
    return {
        "evaluaciones": [{**ev, "promedio": promedio([nota_de(e, ev["nombre"]) for e in estudiantes])} for ev in evaluaciones],
        "promedioNotas": promedio([promedio([n["nota"] for n in e["notas"]]) for e in estudiantes]),
        "eloSeccion": promedio([e["elo"] for e in estudiantes]),
        "historialElo": [{"fecha": f, "elo": promedio([x for x in (ultimo_elo(e, f) for e in estudiantes) if x])} for f in fechas],
        "segundosPromedio": promedio([i["segundos"] for i in intentos]),
        "intentosPromedio": promedio([i["intentos"] for i in intentos]),
        "ejercicios": por_ejercicio,
        "estudiantes": [{
            "id": e["id"], "nombre": e["nombre"], "seccionId": e["seccionId"], "elo": e["elo"],
            "notas": [nota_de(e, ev["nombre"]) for ev in evaluaciones], "promedio": promedio([n["nota"] for n in e["notas"]]),
            "segundos": promedio([i["segundos"] for i in intentos if i["estudianteId"] == e["id"]]),
            "intentos": sum(i["intentos"] for i in intentos if i["estudianteId"] == e["id"])} for e in estudiantes],
    }


def registrar_intento(cur, cuerpo, u):
    """POST /intentos. El estudiante sale de la sesión, no del cuerpo."""
    exigir(u["rol"] == "estudiante", 403, "Solo los estudiantes registran intentos.")
    ej = leer(cur, "ejercicios", u, str(cuerpo.get("ejercicioId") or ""))
    exigir(ej, 404, "Ese ejercicio no existe.")
    ej = ej[0]
    segundos = max(0, min(86400, int(cuerpo.get("segundos") or 0)))
    correcto = cuerpo.get("correcto") is True
    previo = cur.execute("SELECT * FROM intentos WHERE estudiante_id = %s AND ejercicio_id = %s FOR UPDATE", [u["id"], ej["id"]]).fetchone()
    if previo and previo["resuelto"]:
        return {"yaResuelto": True, "variacion": 0}
    if previo:
        cur.execute("UPDATE intentos SET intentos = intentos + 1, segundos = segundos + %s, resuelto = %s, fecha = current_date "
                    "WHERE id = %s RETURNING intentos", [segundos, correcto, previo["id"]])
    else:
        cur.execute("INSERT INTO intentos (id, estudiante_id, ejercicio_id, intentos, segundos, resuelto) "
                    "VALUES (%s, %s, %s, 1, %s, %s) RETURNING intentos", [nuevo_id("int"), u["id"], ej["id"], segundos, correcto])
    n = cur.fetchone()["intentos"]
    if not correcto or ej["tipo"] == "explicacion":
        return {"variacion": 0}
    elo = cur.execute("SELECT elo FROM estudiantes WHERE id = %s FOR UPDATE", [u["id"]]).fetchone()["elo"]
    variacion = variacion_elo(elo, ej["elo"], n)
    cur.execute("UPDATE estudiantes SET elo = elo + %s WHERE id = %s", [variacion, u["id"]])
    cur.execute("""INSERT INTO historial_elo (estudiante_id, fecha, elo) VALUES (%s, current_date, %s)
                   ON CONFLICT (estudiante_id, fecha) DO UPDATE SET elo = EXCLUDED.elo""", [u["id"], elo + variacion])
    return {"variacion": variacion, "elo": elo + variacion}


def normalizar_test(id_):
    return re.sub(r"\s+", "-", str(id_ or "").strip().upper())


def unirse(cur, cuerpo, u):
    exigir(u["rol"] == "estudiante", 403, "Solo los estudiantes se unen a un test.")
    t = cur.execute("SELECT id, clave, nombre FROM tests WHERE id = %s", [normalizar_test(cuerpo.get("id"))]).fetchone()
    if not t or not hmac.compare_digest(t["clave"].encode(), str(cuerpo.get("clave") or "").strip().encode()):
        raise Fallo(400, "El ID o la clave no coinciden. Pídele los datos a tu profesor o profesora.")
    cur.execute("""INSERT INTO entregas (id, test_id, estudiante_id, nombre_test) VALUES (%s, %s, %s, %s)
                   ON CONFLICT (test_id, estudiante_id) DO NOTHING""", [nuevo_id("ent"), t["id"], u["id"], t["nombre"]])
    return leer(cur, "tests", u, t["id"])[0]


def entregar(cur, test_id, u):
    exigir(u["rol"] == "estudiante", 403, "Solo los estudiantes entregan tests.")
    e = cur.execute("SELECT id, resultados, nota FROM entregas WHERE test_id = %s AND estudiante_id = %s FOR UPDATE", [test_id, u["id"]]).fetchone()
    exigir(e, 404, "No te has unido a ese test.")
    if e["nota"] is None:
        calificables = [r["id"] for r in cur.execute(
            "SELECT ej.id FROM test_ejercicios te JOIN ejercicios ej ON ej.id = te.ejercicio_id "
            "WHERE te.test_id = %s AND ej.tipo <> 'explicacion'", [test_id])]
        nota = calcular_nota(promedio([e["resultados"].get(i, 0) for i in calificables]) or 0)
        nombre = cur.execute("SELECT nombre FROM tests WHERE id = %s", [test_id]).fetchone()["nombre"]
        cur.execute("UPDATE entregas SET nota = %s, entregado = current_date WHERE id = %s", [nota, e["id"]])
        cur.execute("INSERT INTO notas (estudiante_id, evaluacion, fecha, nota) VALUES (%s, %s, current_date, %s)", [u["id"], nombre, nota])
    return leer(cur, "entregas", u, e["id"])[0]


def subir_archivo(cur, id_, tipo, cuerpo, u):
    solo_profesor(u)
    exigir(ID_VALIDO.match(id_), 400, "Identificador inválido.")
    mensaje = email.message_from_bytes(b"Content-Type: " + tipo.encode() + b"\r\n\r\n" + cuerpo)
    parte = next((p for p in mensaje.walk() if p.get_param("name", header="content-disposition") == "archivo"), None)
    exigir(parte is not None, 400, "Falta el archivo.")
    nombre = Path(parte.get_filename() or "archivo").name[:160]
    datos = parte.get_payload(decode=True) or b""
    extension = nombre.rsplit(".", 1)[-1].lower()
    exigir(extension in EXTENSIONES, 400, "Tipo de archivo no permitido.")
    exigir(datos, 400, "El archivo está vacío.")
    cur.execute("""INSERT INTO documentos (id, titulo, archivo, extension, bytes, url, contenido) VALUES (%s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (id) DO UPDATE SET archivo = EXCLUDED.archivo, extension = EXCLUDED.extension,
                     bytes = EXCLUDED.bytes, url = EXCLUDED.url, contenido = EXCLUDED.contenido""",
                [id_, nombre, nombre, extension, len(datos), f"api/documentos/{id_}/archivo", datos])


def generar_ejercicio(cur, cuerpo, u):
    solo_profesor(u)
    tema = cuerpo.get("tema")
    evitar = [r["nombre"] for r in cur.execute("SELECT nombre FROM ejercicios WHERE tema = %s", [tema])]
    documento = None
    if cuerpo.get("documentoId"):
        d = cur.execute("SELECT titulo, extension, contenido FROM documentos WHERE id = %s", [cuerpo["documentoId"]]).fetchone()
        if d and d["contenido"] is not None:
            documento = (d["titulo"], ia.extraer_texto(d["extension"], bytes(d["contenido"])))
    return ia.generar({**cuerpo, "evitar": evitar, "documento": documento})


# ----------------------------------------------------------------- HTTP
INTENTOS_LOGIN = {}
CANDADO = threading.Lock()


def demasiados_intentos(ip):
    """Como mucho 10 intentos de inicio de sesión por minuto y dirección."""
    ahora = time.time()
    with CANDADO:
        recientes = [t for t in INTENTOS_LOGIN.get(ip, []) if ahora - t < 60]
        recientes.append(ahora)
        INTENTOS_LOGIN[ip] = recientes
        return len(recientes) > 10


def a_json(x):
    if isinstance(x, (date, datetime)):
        return x.isoformat()[:10] if isinstance(x, date) and not isinstance(x, datetime) else x.isoformat()
    if isinstance(x, Decimal):
        return float(x)
    if isinstance(x, (bytes, memoryview)):
        return None
    raise TypeError(type(x).__name__)


RECURSOS = set(SQL)


class Manejador(SimpleHTTPRequestHandler):
    def log_message(self, formato, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), formato % args))

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def enviar(self, estado, cuerpo=None, cabeceras=()):
        datos = b"" if cuerpo is None else json.dumps(cuerpo, ensure_ascii=False, default=a_json).encode()
        self.send_response(estado)
        for k, v in cabeceras:
            self.send_header(k, v)
        if cuerpo is not None:
            self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(datos)

    def ruta_api(self):
        """('ejercicios/ej-01', {consulta}) si la ruta es de la API; si no, None."""
        partes = urlsplit(self.path)
        i = partes.path.find("/api/")
        if i < 0:
            return None
        return unquote(partes.path[i + 5:]).strip("/"), parse_qs(partes.query)

    def token(self):
        for trozo in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = trozo.strip().partition("=")
            if k == COOKIE:
                return v
        return None

    def cuerpo(self, maximo=MAX_JSON):
        largo = int(self.headers.get("Content-Length") or 0)
        exigir(largo <= maximo, 413, "La solicitud es demasiado grande.")
        return self.rfile.read(largo)

    def cuerpo_json(self):
        try:
            datos = json.loads(self.cuerpo() or b"{}")
        except ValueError:
            raise Fallo(400, "El cuerpo no es JSON válido.")
        exigir(isinstance(datos, dict), 400, "El cuerpo debe ser un objeto JSON.")
        return datos

    # -- estáticos: nunca los JSON de data/, que tienen claves y soluciones
    def oculto(self):
        return re.search(r"/data/[^/]+\.json$", urlsplit(self.path).path)

    def do_GET(self):
        if self.ruta_api() is not None:
            return self.atender("GET")
        if self.oculto():
            return self.enviar(404, {"mensaje": "No encontrado."})
        return super().do_GET()

    def do_HEAD(self):
        if self.ruta_api() is not None or self.oculto():
            return self.enviar(404, {"mensaje": "No encontrado."})
        return super().do_HEAD()

    def list_directory(self, ruta):
        self.send_error(404, "No encontrado")
        return None

    def do_POST(self):
        self.atender("POST")

    def do_PUT(self):
        self.atender("PUT")

    def do_DELETE(self):
        self.atender("DELETE")

    def atender(self, metodo):
        api = self.ruta_api()
        if api is None:
            return self.enviar(404, {"mensaje": "Ruta desconocida."})
        ruta, consulta = api
        partes = ruta.split("/")
        try:
            if ruta == "estado":
                return self.enviar(200, {"modo": "api"})
            with conectar() as con, con.cursor() as cur:
                if (metodo, ruta) == ("POST", "auth/login"):
                    exigir(not demasiados_intentos(self.client_address[0]), 429, "Demasiados intentos. Espera un minuto.")
                    token, usuario = iniciar_sesion(cur, self.cuerpo_json())
                    return self.enviar(200, usuario, [("Set-Cookie", f"{COOKIE}={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={SESION_HORAS * 3600}")])
                if (metodo, ruta) == ("POST", "auth/recuperar"):
                    self.cuerpo()
                    return self.enviar(204)  # exista o no la cuenta; el correo de recuperación no está implementado
                if (metodo, ruta) == ("POST", "auth/logout"):
                    if self.token():
                        cur.execute("DELETE FROM sesiones WHERE token_hash = %s", [hashlib.sha256(self.token().encode()).hexdigest()])
                    return self.enviar(204, None, [("Set-Cookie", f"{COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0")])
                u = usuario_de(cur, self.token())
                exigir(u, 401, "Tu sesión expiró. Vuelve a iniciar sesión.")
                resultado = self.operar(cur, metodo, ruta, partes, consulta, u)
                if isinstance(resultado, tuple):  # archivo
                    return self.enviar_archivo(*resultado)
                return self.enviar(204) if resultado is None else self.enviar(200, resultado)
        except Fallo as f:
            self.enviar(f.estado, {"mensaje": f.mensaje})
        except (errors.IntegrityError, errors.DataError, errors.InvalidTextRepresentation) as e:
            self.log_message("datos inválidos: %s", str(e).splitlines()[0])
            self.enviar(400, {"mensaje": "Los datos no son válidos. Revisa los campos e inténtalo otra vez."})
        except psycopg.OperationalError as e:
            self.log_message("base de datos: %s", e)
            self.enviar(503, {"mensaje": "La base de datos no responde."})
        except (LookupError, ValueError) as e:
            self.enviar(400, {"mensaje": str(e)})
        except OSError:
            self.enviar(503, {"mensaje": "El modelo de IA no responde. Revisa que Ollama esté en marcha."})
        except RuntimeError as e:
            self.enviar(502, {"mensaje": str(e)})

    def operar(self, cur, metodo, ruta, partes, consulta, u):
        primero = partes[0]
        if metodo == "GET" and ruta == "ranking":
            return ranking(cur, int((consulta.get("limite") or ["10"])[0]))
        if metodo == "GET" and ruta == "metricas":
            return metricas(cur, (consulta.get("secciones") or [""])[0].split(","), u)
        if metodo == "GET" and len(partes) == 3 and primero == "estudiantes" and partes[2] == "resumen":
            return resumen(cur, partes[1], u)
        if metodo == "POST" and ruta == "intentos":
            return registrar_intento(cur, self.cuerpo_json(), u)
        if metodo == "POST" and ruta == "tests/unirse":
            return unirse(cur, self.cuerpo_json(), u)
        if metodo == "POST" and len(partes) == 3 and primero == "tests" and partes[2] == "entregar":
            return entregar(cur, partes[1], u)
        if len(partes) == 3 and primero == "documentos" and partes[2] == "archivo":
            if metodo == "POST":
                subir_archivo(cur, partes[1], self.headers.get("Content-Type") or "", self.cuerpo(MAX_ARCHIVO), u)
                return {"ok": True}
            d = cur.execute("SELECT archivo, contenido FROM documentos WHERE id = %s", [partes[1]]).fetchone()
            exigir(d and d["contenido"] is not None, 404, "No se encontró el archivo.")
            return (d["archivo"], bytes(d["contenido"]))
        if metodo == "GET" and ruta == "ia/estado":
            try:
                cargados = [m["name"] for m in ia.ollama("/api/ps", espera=3).get("models", [])]
                return {"conectado": True, "modelo": ia.MODELO, "cargado": ia.MODELO in cargados}
            except OSError:
                return {"conectado": False}
        if metodo == "POST" and ruta == "ia/ejercicios":
            return generar_ejercicio(cur, self.cuerpo_json(), u)
        if primero in RECURSOS and len(partes) <= 2:
            if len(partes) == 1:
                exigir(metodo == "GET", 405, "Método no permitido.")
                return leer(cur, primero, u)
            if metodo == "GET":
                filas = leer(cur, primero, u, partes[1])
                exigir(filas, 404, "No encontrado.")
                return filas[0]
            if metodo == "PUT":
                return guardar(cur, primero, partes[1], self.cuerpo_json(), u)
            if metodo == "DELETE":
                return eliminar(cur, primero, partes[1], u)
        raise Fallo(404, "Ruta desconocida.")

    def enviar_archivo(self, nombre, datos):
        self.send_response(200)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + re.sub(r"[^A-Za-z0-9._-]", "_", nombre))
        self.send_header("Content-Length", str(len(datos)))
        self.send_header("Cache-Control", "private, no-store")
        self.end_headers()
        self.wfile.write(datos)


if __name__ == "__main__":
    if not DB:
        sys.exit("Falta CQ_DB (por ejemplo postgresql://codequest:clave@127.0.0.1:5433/codequest) en el entorno o en backend/api/.env")
    host, puerto = os.environ.get("CQ_HOST", "0.0.0.0"), int(os.environ.get("CQ_PUERTO", "8090"))
    with conectar() as c:
        c.execute("SELECT 1")
    servidor = ThreadingHTTPServer((host, puerto), partial(Manejador, directory=str(FRONTEND)))
    print(f"CodeQuest (API + PostgreSQL) en http://{host}:{puerto}  ·  IA {ia.MODELO}", file=sys.stderr)
    servidor.serve_forever()

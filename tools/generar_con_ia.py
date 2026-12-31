"""Genera con el modelo de IA #1 un ejercicio por cada subtema y tipo de la ontología.

Guarda tools/ejercicios_ia.json después de cada ejercicio; si se corta, al volver
a ejecutarlo sigue donde quedó. Después, tools/generar_datos.py los agrega al
banco, los vuelve a ejecutar y rehace estudiantes e intentos.

Requiere Ollama con el modelo (ver backend/ia_local/servidor.py).
Uso:  python3 tools/generar_con_ia.py [--tema bucles]
"""
import json
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "backend" / "ia_local"))
import servidor  # noqa: E402

SALIDA = Path(__file__).resolve().parent / "ejercicios_ia.json"
TIPOS = ("arrastre", "explicacion", "desde-cero")


def plan(ontologia, solo=None):
    """Dificultad según la posición del subtema; en desde-cero, la media va a control y la avanzada a solemne."""
    for tema in ontologia:
        if solo and tema["id"] != solo:
            continue
        for i, subtema in enumerate(tema["subtemas"]):
            for j, tipo in enumerate(TIPOS):
                dificultad = (i + j) % 3 + 1
                uso = {2: "control", 3: "solemne"}.get(dificultad, "clase") if tipo == "desde-cero" else "clase"
                yield {"tema": tema["id"], "subtema": subtema, "tipo": tipo, "dificultad": dificultad, "uso": uso}


def main():
    solo = sys.argv[sys.argv.index("--tema") + 1] if "--tema" in sys.argv else None
    hechos = json.loads(SALIDA.read_text(encoding="utf-8")) if SALIDA.exists() else []
    clave = lambda x: (x["tema"], x["subtema"], x["tipo"])  # noqa: E731
    listos = {clave(x) for x in hechos}
    pendientes = [p for p in plan(servidor.leer_json("ontologia"), solo) if clave(p) not in listos]
    print(f"{len(hechos)} ya generados, {len(pendientes)} pendientes", flush=True)
    fallidos = []
    for n, p in enumerate(pendientes, 1):
        inicio = time.time()
        evitar = [x["nombre"] for x in hechos if x["tema"] == p["tema"]]
        try:
            r = servidor.generar({**p, "evitar": evitar})
        except Exception as e:  # sigue con el resto y lo informa al final
            fallidos.append((clave(p), str(e)))
            print(f"[{n}/{len(pendientes)}] FALLÓ {clave(p)}: {e}", flush=True)
            continue
        hechos.append({"nombre": r["nombre"], "tema": p["tema"], "subtema": r["subtema"], "tipo": p["tipo"],
                       "uso": p["uso"], "dificultad": p["dificultad"], "enunciado": r["enunciado"],
                       "contenido": r["contenido"], "modelo": r["modelo"]})
        SALIDA.write_text(json.dumps(hechos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[{n}/{len(pendientes)}] {p['tema']} · {r['subtema']} · {p['tipo']}: {r['nombre']}"
              f"  ({time.time() - inicio:.0f} s, {r['intentos']} intento/s)", flush=True)
    print(f"Listo: {len(hechos)} ejercicios en {SALIDA.name}. Fallidos: {len(fallidos)}", flush=True)
    for c, e in fallidos:
        print("  ", c, e)


if __name__ == "__main__":
    main()

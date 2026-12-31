"""Crea el esquema y carga frontend/data/*.json en PostgreSQL.

Las contraseñas de usuarios.json se guardan con hash; los archivos de ejemplo
siguen en frontend/data/docs. Con --reiniciar borra antes todas las tablas
(y con ellas lo que se haya creado desde la aplicación).

Uso:  python3 backend/api/cargar_datos.py [--reiniciar]
"""
import json
import sys
from pathlib import Path

from psycopg.types.json import Jsonb

import servidor as s

DATA = s.FRONTEND / "data"
TABLAS = ["sesiones", "usuarios", "intentos", "entregas", "test_ejercicios", "tests", "documentos", "ejercicios",
          "ontologia", "historial_elo", "notas", "estudiantes", "secciones", "profesores"]


def leer(nombre):
    return json.loads((DATA / f"{nombre}.json").read_text(encoding="utf-8"))


def main():
    if not s.DB:
        sys.exit("Falta CQ_DB en el entorno o en backend/api/.env")
    with s.conectar() as con, con.cursor() as cur:
        if "--reiniciar" in sys.argv:
            cur.execute("DROP TABLE IF EXISTS " + ", ".join(TABLAS) + " CASCADE")
        cur.execute((Path(__file__).parent / "esquema.sql").read_text(encoding="utf-8"))
        if cur.execute("SELECT count(*) AS n FROM ejercicios").fetchone()["n"]:
            sys.exit("La base ya tiene datos. Usa --reiniciar para borrarla y cargar de nuevo.")

        for p in leer("profesores"):
            cur.execute("INSERT INTO profesores VALUES (%(id)s, %(nombre)s, %(correo)s, %(departamento)s, %(oficina)s)", p)
        for x in leer("secciones"):
            cur.execute("INSERT INTO secciones VALUES (%(id)s, %(nombre)s, %(horario)s, %(sala)s, %(profesorId)s)", x)
        for e in leer("estudiantes"):
            cur.execute("INSERT INTO estudiantes VALUES (%(id)s, %(nombre)s, %(seccionId)s, %(elo)s)", e)
            for n in e["notas"]:
                cur.execute("INSERT INTO notas (estudiante_id, evaluacion, fecha, nota) VALUES (%s, %s, %s, %s)",
                            [e["id"], n["evaluacion"], n["fecha"], n["nota"]])
            for h in e["historialElo"]:
                cur.execute("INSERT INTO historial_elo VALUES (%s, %s, %s)", [e["id"], h["fecha"], h["elo"]])
        for i, t in enumerate(leer("ontologia")):
            cur.execute("INSERT INTO ontologia VALUES (%s, %s, %s, %s, %s)", [t["id"], t["nombre"], t["descripcion"], t["subtemas"], i])
        for e in leer("ejercicios"):
            cur.execute("""INSERT INTO ejercicios VALUES (%(id)s, %(nombre)s, %(tema)s, %(subtema)s, %(tipo)s, %(uso)s,
                           %(dificultad)s, %(elo)s, %(enunciado)s, %(fecha)s, %(autorId)s, %(contenido)s)""",
                        {**e, "contenido": Jsonb(e["contenido"])})
        for t in leer("tests"):
            cur.execute("INSERT INTO tests VALUES (%(id)s, %(clave)s, %(nombre)s, %(creado)s)", t)
            for orden, ej in enumerate(t["ejercicios"]):
                cur.execute("INSERT INTO test_ejercicios VALUES (%s, %s, %s)", [t["id"], ej, orden])
        for e in leer("entregas"):
            cur.execute("""INSERT INTO entregas VALUES (%(id)s, %(testId)s, %(estudianteId)s, %(nombreTest)s, %(unido)s,
                           %(entregado)s, %(resultados)s, %(nota)s)""", {"entregado": None, **e, "resultados": Jsonb(e["resultados"])})
        for i in leer("intentos"):
            cur.execute("""INSERT INTO intentos VALUES (%(id)s, %(estudianteId)s, %(ejercicioId)s, %(intentos)s,
                           %(segundos)s, %(resuelto)s, %(fecha)s)""", i)
        for d in leer("documentos"):
            cur.execute("""INSERT INTO documentos (id, titulo, archivo, tema, extension, bytes, fecha, url)
                           VALUES (%(id)s, %(titulo)s, %(archivo)s, %(tema)s, %(extension)s, %(bytes)s, %(fecha)s, %(url)s)""", d)
        for u in leer("usuarios"):
            cur.execute("INSERT INTO usuarios VALUES (%s, %s, %s, %s, %s)",
                        [u["id"], u["correo"].lower(), s.hash_clave(u["clave"]), u["rol"], u["nombre"]])

        for tabla in reversed(TABLAS):
            print(f"{tabla:16} {cur.execute(f'SELECT count(*) AS n FROM {tabla}').fetchone()['n']}")


if __name__ == "__main__":
    main()

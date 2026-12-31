# Backend

## `api/`: backend con PostgreSQL

Implementa el contrato de [`docs/api.md`](../docs/api.md) en Python (3.9 o superior) con psycopg 3. Sirve también `frontend/`, que lo detecta solo: si responde `api/estado`, el frontend usa la API; si no (GitHub Pages), usa los JSON de `frontend/data`.

| Archivo | Qué hace |
|---|---|
| `esquema.sql` | Tablas, claves foráneas y restricciones |
| `cargar_datos.py` | Crea el esquema y carga `frontend/data/*.json`; `--reiniciar` borra todo antes |
| `servidor.py` | Rutas, sesión, permisos, Elo, notas, archivos y el modelo de IA #1 |

```bash
python3 -m venv .venv && .venv/bin/pip install -r backend/api/requirements.txt
echo 'CQ_DB=postgresql://codequest:CLAVE@127.0.0.1:5433/codequest' > backend/api/.env
.venv/bin/python backend/api/cargar_datos.py
.venv/bin/python backend/api/servidor.py          # http://localhost:8090
```

Lo que ya hace el servidor (los puntos de «Lo que debe cambiar en el servidor» de `docs/api.md`):

- **Sesión:** cookie `HttpOnly` y `SameSite=Strict` de 12 horas; en la base solo queda el SHA-256 del token. Contraseñas con PBKDF2-SHA256 de 600 000 iteraciones. Como mucho 10 intentos de inicio de sesión por minuto y dirección.
- **Permisos:** el estudiante solo ve sus propios intentos, entregas y perfil, y solo cambia su `seccionId`. No recibe `solucion` ni las claves de los tests, y solo ve los ejercicios de Control y Solemne de los tests a los que se unió. El profesor solo cambia sus propias secciones. El `estudianteId` sale de la sesión, nunca del cuerpo.
- **Reglas:** Elo, historial y notas se calculan en el servidor con las fórmulas de `frontend/js/core/elo.js`.
- **Archivos:** los subidos se guardan en la tabla `documentos`. Los JSON de `frontend/data` no se sirven, porque tienen claves y soluciones.

Lo que falta:

- **Calificar en el servidor.** El navegador todavía decide si una respuesta es `correcto` y envía el logro de cada ejercicio del test. Para que no se pueda hacer trampa hay que ejecutar Python aislado en el servidor (`ia_local` ya lo hace para validar ejercicios). Por lo mismo, en «Completar código» las respuestas van dentro de `codigo`.
- **Recuperar contraseña:** responde 204 pero no envía correo.
- **Modelo #2:** la retroalimentación sigue con reglas fijas en el navegador.
- **HTTPS:** el servidor habla HTTP; ponlo detrás de un proxy con TLS antes de abrirlo fuera de la red interna.

## `ia_local/`: modelo de IA #1

Puente con Ollama que genera ejercicios y ejecuta su código para validarlo. Lo usa `api/servidor.py`; también funciona solo, sin base de datos (ver el README principal).

## Java (propuesta original de la Fase 2)

```
cl.codequest
  auth/        authService.js        sesión, roles, recuperación de contraseña
  ejercicio/   ejercicioService.js   ontología y banco de ejercicios
  test/        testService.js        sesiones evaluativas y entregas
  documento/   documentoService.js   archivos y biblioteca
  estudiante/  estudianteService.js  intentos, Elo, métricas y ranking
  ejecucion/   verificador.js        ejecución aislada de Python
  ia/          iaService.js          GeneradorEjercicios (#1) y Retroalimentador (#2)
```

`esquema.sql` sirve igual para un backend en Java: basta con implementar las mismas rutas sobre esas tablas.

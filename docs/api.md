# Contrato HTTP

El frontend usa estas rutas al poner `MODO: 'api'` en `frontend/js/config.js`. La base es `/api`, con JSON y sesión en cookie `HttpOnly`. Los errores responden `{ "mensaje": "..." }`, que se muestra tal cual en pantalla. Los ejemplos de cada recurso están en `frontend/data/*.json`.

## Recursos

`GET /{recurso}`, `GET /{recurso}/{id}`, `PUT /{recurso}/{id}` (crea o reemplaza) y `DELETE /{recurso}/{id}` para `ontologia`, `ejercicios`, `documentos`, `tests`, `entregas`, `intentos`, `profesores`, `secciones` y `estudiantes`. Un estudiante solo puede cambiar su propia `seccionId`, y un profesor solo sus propias secciones.

## Operaciones

| Método y ruta | Cuerpo | Respuesta |
|---|---|---|
| `POST /auth/login` | `{correo, clave, rol}` | `{id, nombre, correo, rol}` |
| `POST /auth/logout` | | 204 |
| `POST /auth/recuperar` | `{correo}` | 204, exista o no la cuenta |
| `POST /documentos/{id}/archivo` | multipart `archivo` | 200 |
| `GET /documentos/{id}/archivo` | | el archivo |
| `GET /ranking?limite=10` | | `[{nombre, elo}]`, nada más |
| `GET /estudiantes/{id}/resumen` | | estudiante, `posicion`, `total`, `promedio`, `resueltos` |
| `GET /metricas?secciones=sec-1,sec-2` | | ver `metricasSeccion()` en `estudianteService.js` |
| `POST /intentos` | `{estudianteId, ejercicioId, segundos, correcto}` | `{variacion, elo}` o `{yaResuelto: true, variacion: 0}` |
| `POST /tests/unirse` | `{id, clave, estudianteId}` | el test |
| `POST /tests/{id}/entregar` | `{estudianteId}` | la entrega con `nota` |

## Modelos de IA

| Modelo | Método y ruta | Cuerpo | Respuesta |
|---|---|---|---|
| #1 | `POST /ia/ejercicios` | `{tema, tipo, uso, dificultad, documentoId, instrucciones}` | `{nombre, subtema, enunciado, contenido}` |
| #2 | `POST /ia/retroalimentacion` | `{ejercicioId, respuesta, resultado}` | `{mensajes: [texto]}` |

`contenido` depende del tipo:

- `arrastre`: `{codigo, distractores[], salidaEsperada}`, con los espacios marcados como `{{fragmento}}`
- `explicacion`: `{lineas: [{codigo, explicacion}], salidaEsperada}`
- `desde-cero`: `{inicial, solucion, requiere[], salidaEsperada, casos: [{entrada, salida}]}`

## Lo que debe cambiar en el servidor

El cliente de la Fase 1 decide cosas que en producción no puede decidir:

1. Autorizar cada ruta según la sesión. No confiar en el `estudianteId` ni en el `correcto` que envía el navegador.
2. Ejecutar Python en un entorno aislado, con límites de tiempo y memoria, y calificar allí.
3. No enviar soluciones, respuestas ni claves de test a los estudiantes.
4. Guardar las contraseñas con un hash como Argon2 o bcrypt.

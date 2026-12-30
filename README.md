# CodeQuest

Plataforma para enseñar y aprender Python. Esta es la **Fase 1**: una aplicación estática con datos simulados, preparada para conectarse a un backend en Java y a dos modelos de IA.

## Iniciar

Desde la carpeta del proyecto:

```bash
python3 -m http.server 8080 -d frontend
```

Abre <http://localhost:8080>. No hay que instalar ni compilar nada. Abrir `index.html` con doble clic no funciona, porque los módulos de JavaScript necesitan un servidor.

| Rol | Correo | Contraseña |
|---|---|---|
| Profesor | `profesor@codequest.cl` | `prof123` |
| Estudiante | `alumno@codequest.cl` | `alum123` |

Tests de ejemplo para «Unirse a test»: `PY-CONTROL-3` con clave `bucles27`, y `PY-SOLEMNE-3` con clave `objetos27`.

## Publicación

Cada cambio en `main` publica la carpeta `frontend/` en <https://sheelooll.github.io/PracticaUDP2027/> (`.github/workflows/pages.yml`). Requiere elegir «GitHub Actions» en *Settings → Pages*. El sitio es público, incluidas las contraseñas de prueba y las soluciones de los JSON.

## Estructura

```
frontend/
  data/         Datos simulados en JSON y documentos de ejemplo
  js/config.js  Cambia entre datos simulados y API
  js/core/      Repositorio, rutas, verificador, Elo y notas, utilidades
  js/services/  Lógica por dominio; las vistas solo hablan con esta capa
  css/          base (colores), componentes, vistas y movimiento (fondo y botones)
  js/components/ Editor, arrastre, explicación, gráficos, árbol de temas, fondo animado
  js/views/     Una vista por sección, separadas por rol
backend/        Estructura propuesta para Java
docs/api.md     Contrato HTTP que el frontend ya espera
tools/          Generador de los datos simulados
tests/          Pruebas unitarias y recorridos en navegador
graphify-out/   Grafo del proyecto
```

## Qué es simulado

- **Consola:** revisa sintaxis básica y que se usen las construcciones pedidas. No ejecuta Python, así que una solución con la estructura correcta y un resultado equivocado se acepta.
- **Código explicado:** es material de estudio. Se marca como estudiado, no cambia el Elo y no se puede usar en tests.
- **Modelos de IA:** ninguno está conectado. El #1 carga un ejemplo del tema elegido y el #2 usa reglas fijas (`js/services/iaService.js`).
- **Sesión y roles:** se controlan solo en el navegador. Las contraseñas y soluciones están en archivos JSON públicos. No uses esta fase con estudiantes ni notas reales.
- **Datos:** lo que creas queda en el navegador (`localStorage` e IndexedDB) y no se comparte entre equipos. «Restablecer datos», al pie de la página, vuelve al estado inicial.
- **Elo y notas:** las fórmulas de `js/core/elo.js` son provisionales. La nota usa la escala 1,0 a 7,0 con 60 % de exigencia.

## Pruebas

```bash
node --test tests/*.test.mjs                    # lógica
cd tests/e2e && npm install && npm test         # navegador (requiere Chrome y la app en marcha)
python3 tools/generar_datos.py                  # regenera los datos y ejecuta cada solución de ejemplo
```

Para explorar la app a mano con la CLI de Playwright: `cd tests/e2e && npx playwright-cli open http://localhost:8080`.

## Diseño

Los colores del modo claro y del oscuro se cambian al inicio de `css/base.css`. El fondo se detiene con «Pausar el fondo» o con la opción «reducir movimiento» del sistema. Los logos vienen de [Simple Icons](https://simpleicons.org) (CC0) y son marcas de sus respectivos dueños.

## Grafo del proyecto

`graphify-out/graph.html` se abre en el navegador. Para actualizarlo o consultarlo:

```bash
python3 -m venv .tools/graphify && .tools/graphify/bin/pip install graphifyy   # solo la primera vez
.tools/graphify/bin/graphify update .
.tools/graphify/bin/graphify explain "registrarIntento"
```

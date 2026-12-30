# Graph Report - PracticaUDP2027  (2026-12-30)

## Corpus Check
- 55 files · ~31,306 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: .woff2 3, (none) 2)

## Summary
- 317 nodes · 1270 edges · 13 communities (12 shown, 1 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 41 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- trabajo.js
- crear.js
- contenidos.js
- h
- main.js
- generar_datos.py
- recorridos.mjs
- unirse.js
- Contrato HTTP
- CodeQuest
- js/package.json
- aviso
- e2e/package.json

## God Nodes (most connected - your core abstractions)
1. `h()` - 93 edges
2. `aviso()` - 39 edges
3. `encabezado()` - 27 edges
4. `campo()` - 26 edges
5. `plural()` - 24 edges
6. `vacio()` - 24 edges
7. `confirmar()` - 23 edges
8. `contenidos()` - 23 edges
9. `test()` - 21 edges
10. `espacioDeTrabajo()` - 20 edges

## Surprising Connections (you probably didn't know these)
- `Operaciones` --references--> `metricasSeccion()`  [INFERRED]
  docs/api.md → frontend/js/services/estudianteService.js
- `pintar()` --calls--> `h()`  [EXTRACTED]
  frontend/js/components/ontologia.js → frontend/js/core/dom.js
- `pintarSecciones()` --calls--> `opciones()`  [EXTRACTED]
  frontend/js/views/estudiante/perfil.js → frontend/js/core/dom.js
- `crearExplicacion()` --calls--> `h()`  [EXTRACTED]
  frontend/js/components/explicacion.js → frontend/js/core/dom.js
- `leccion()` --calls--> `crearExplicacion()`  [EXTRACTED]
  frontend/js/views/estudiante/leccion.js → frontend/js/components/explicacion.js

## Import Cycles
- None detected.

## Communities (13 total, 1 thin omitted)

### Community 0 - "trabajo.js"
Cohesion: 0.09
Nodes (42): crearArrastre(), arrastrar(), clicHueco(), clicPieza(), colocar(), devolver(), pintar(), mezclar() (+34 more)

### Community 1 - "crear.js"
Cohesion: 0.13
Nodes (28): crearArbol(), pintar(), sinTildes(), enlace(), DIFICULTADES, eliminarEjercicio(), ELO, guardarEjercicio() (+20 more)

### Community 2 - "contenidos.js"
Cohesion: 0.20
Nodes (29): descargar(), insignia(), verDocumento(), abrir(), borrarArchivo(), borrarTodosLosArchivos(), guardarArchivo(), leerArchivo() (+21 more)

### Community 3 - "h"
Cohesion: 0.18
Nodes (33): barras(), cifra(), columnasNotas(), conGlobo(), figura(), linea(), dibujar(), s() (+25 more)

### Community 4 - "main.js"
Cohesion: 0.11
Nodes (33): activarOndas(), botonPausa(), CAPAS, logo(), montarFondo(), ocultarGlobo(), LOGOS, CONFIG (+25 more)

### Community 5 - "generar_datos.py"
Cohesion: 0.13
Nodes (7): agregar(), arrastre(), crear_pdf(), d(), desde_cero(), ejecutar(), explicacion()

### Community 6 - "recorridos.mjs"
Cohesion: 0.49
Nodes (14): abrir(), accesos(), aceptar(), animaciones(), aviso(), boton(), entrar(), estudiante() (+6 more)

### Community 7 - "unirse.js"
Cohesion: 0.27
Nodes (17): hoy(), confirmar(), sePuedeCalificar(), crearTest(), eliminarTest(), entregaDe(), entregarTest(), guardarRespuesta() (+9 more)

### Community 8 - "Contrato HTTP"
Cohesion: 0.25
Nodes (6): Backend en Java (Fase 2), Contrato HTTP, Lo que debe cambiar en el servidor, Modelos de IA, Operaciones, Recursos

### Community 9 - "CodeQuest"
Cohesion: 0.25
Nodes (7): CodeQuest, Diseño, Estructura, Grafo del proyecto, Iniciar, Pruebas, Qué es simulado

### Community 11 - "aviso"
Cohesion: 0.21
Nodes (20): avatar(), ficha(), iniciales(), campo(), idUnico(), nuevoId(), aviso(), agregarSeccion() (+12 more)

### Community 12 - "e2e/package.json"
Cohesion: 0.22
Nodes (10): @playwright/cli, playwright-core, devDependencies, @playwright/cli@^0.1.27, playwright-core@^1.50.0, name, private, scripts (+2 more)

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `h()` connect `h` to `trabajo.js`, `crear.js`, `contenidos.js`, `main.js`, `unirse.js`, `aviso`?**
  _High betweenness centrality (0.212) - this node is a cross-community bridge._
- **Should `trabajo.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08754208754208755 - nodes in this community are weakly interconnected._
- **Why does `playwright-core` connect `e2e/package.json` to `recorridos.mjs`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `crear.js` be split into smaller, more focused modules?**
  _Cohesion score 0.13445378151260504 - nodes in this community are weakly interconnected._
- **Why does `metricasSeccion()` connect `h` to `main.js`, `Contrato HTTP`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `main.js` be split into smaller, more focused modules?**
  _Cohesion score 0.10801393728222997 - nodes in this community are weakly interconnected._
- **Should `generar_datos.py` be split into smaller, more focused modules?**
  _Cohesion score 0.12554112554112554 - nodes in this community are weakly interconnected._
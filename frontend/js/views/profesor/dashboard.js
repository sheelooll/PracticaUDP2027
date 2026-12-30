import { h, campo, opciones } from '../../core/dom.js';
import { encabezado, vacio } from '../../core/ui.js';
import { enlace } from '../../core/router.js';
import { decimal, duracion, entero, fecha, nota, plural, reprobada } from '../../core/formato.js';
import { listarOntologia } from '../../services/ejercicioService.js';
import { seccionesDe } from '../../services/perfilService.js';
import { metricasSeccion } from '../../services/estudianteService.js';
import { barras, cifra, columnasNotas, linea } from '../../components/graficos.js';

const TODAS = 'todas';

export async function dashboard({ sesion, params: [pedida] }) {
  const [secciones, ontologia] = await Promise.all([seccionesDe(sesion.id), listarOntologia()]);
  if (!secciones.length) {
    return [encabezado('Métricas'), vacio('No tienes secciones a cargo', 'Agrega una en tu perfil para ver sus estadísticas.', h('a', { class: 'boton', href: enlace('profesor', 'perfil') }, 'Ir a mi perfil'))];
  }
  const elegida = pedida === TODAS || secciones.some((s) => s.id === pedida) ? pedida : secciones[0].id;
  const activas = elegida === TODAS ? secciones : secciones.filter((s) => s.id === elegida);
  const m = await metricasSeccion(activas.map((s) => s.id));
  const pestanas = secciones.length > 1 && h('nav', { class: 'selector-seccion', 'aria-label': 'Sección' },
    [...secciones.map((s) => [s.id, s.nombre]), [TODAS, 'Comparar secciones']].map(([id, nombre]) =>
      h('a', { class: 'boton', href: enlace('profesor', 'metricas', id), 'aria-current': id === elegida ? 'true' : null }, nombre)));
  const titulo = elegida === TODAS ? 'Todas mis secciones' : `Métricas de la ${activas[0].nombre.replace(/^Sección/, 'sección')}`;
  const cabecera = [encabezado(titulo, `${elegida === TODAS ? plural(secciones.length, 'sección', 'secciones') : `${activas[0].horario}. ${activas[0].sala}`}. ${plural(m.estudiantes.length, 'estudiante', 'estudiantes')}.`), pestanas];
  if (!m.estudiantes.length) return [...cabecera, vacio('Todavía no hay estudiantes', 'Aparecerán cuando elijan esta sección en su perfil.')];

  return [...cabecera, elegida === TODAS ? await comparacion(secciones) : null, ...panel(m, ontologia, elegida === TODAS ? secciones : null)];
}

/** Una fila por sección, para compararlas sin mezclar sus datos. */
async function comparacion(secciones) {
  const datos = await Promise.all(secciones.map(async (s) => ({ s, m: await metricasSeccion([s.id]) })));
  const conDatos = datos.filter(({ m }) => m.estudiantes.length);
  return h('div', { class: 'graficos' },
    barras({ titulo: 'Promedio de notas por sección', unidad: 'Nota', formato: nota, datos: conDatos.map(({ s, m }) => ({ nombre: s.nombre, valor: m.promedioNotas, detalle: plural(m.estudiantes.length, 'estudiante', 'estudiantes') })) }),
    barras({ titulo: 'Elo promedio por sección', unidad: 'Elo', formato: entero, datos: conDatos.map(({ s, m }) => ({ nombre: s.nombre, valor: m.eloSeccion, detalle: plural(m.estudiantes.length, 'estudiante', 'estudiantes') })) }));
}

function panel(m, ontologia, secciones) {
  const conDatos = ontologia.filter((t) => m.ejercicios.some((e) => e.tema === t.id));
  const tema = h('select', {}, opciones([['', 'Todos los temas'], ...conDatos.map((t) => [t.id, t.nombre])]));
  const zona = h('div', { class: 'graficos' });
  const LIMITE = 8;

  function pintarEjercicios() {
    const lista = m.ejercicios.filter((e) => !tema.value || e.tema === tema.value);
    const mayores = (clave) => [...lista].sort((a, b) => b[clave] - a[clave]).slice(0, LIMITE);
    const alcance = lista.length > LIMITE ? `Los ${LIMITE} más altos de ${lista.length} ejercicios` : null;
    const detalle = (e) => plural(e.estudiantes, 'estudiante', 'estudiantes');
    zona.replaceChildren(
      barras({ titulo: 'Tiempo promedio de resolución', detalle: alcance, unidad: 'Tiempo', formato: duracion, datos: mayores('segundos').map((e) => ({ nombre: e.nombre, valor: e.segundos, detalle: detalle(e) })) }),
      barras({ titulo: 'Intentos promedio por estudiante', detalle: alcance, unidad: 'Intentos', formato: decimal, datos: mayores('intentos').map((e) => ({ nombre: e.nombre, valor: e.intentos, detalle: detalle(e) })) }));
  }
  tema.addEventListener('input', pintarEjercicios);
  if (m.ejercicios.length) pintarEjercicios();
  else zona.append(vacio('Aún no hay intentos', 'Los gráficos aparecen cuando la sección empieza a resolver ejercicios.'));

  return [
    h('dl', { class: 'cifras' },
      cifra('Promedio de notas', nota(m.promedioNotas), 'Escala de 1,0 a 7,0'),
      cifra(secciones ? 'Elo promedio' : 'Elo de la sección', entero(m.eloSeccion), 'Promedio de todos'),
      cifra('Tiempo por ejercicio', m.segundosPromedio ? duracion(m.segundosPromedio) : '–', 'Promedio'),
      cifra('Intentos por ejercicio', decimal(m.intentosPromedio), 'Promedio')),
    h('div', { class: 'graficos' },
      columnasNotas({ titulo: 'Nota promedio por evaluación', datos: m.evaluaciones.map((e) => ({ nombre: e.nombre, valor: e.promedio })), formato: nota }),
      linea({ titulo: secciones ? 'Elo promedio en el semestre' : 'Elo de la sección en el semestre', unidad: 'Elo', formato: entero, datos: m.historialElo.map((p) => ({ fecha: p.fecha, etiqueta: fecha(p.fecha), valor: p.elo })) })),
    h('div', { class: 'barra-seccion' }, h('h2', {}, 'Trabajo por ejercicio'), campo('Tema', tema)), zona,
    h('h2', {}, 'Estudiantes'), tablaEstudiantes(m, secciones),
  ];
}

function tablaEstudiantes(m, secciones) {
  const columnas = [
    { nombre: 'Nombre', valor: (e) => e.nombre },
    ...(secciones ? [{ nombre: 'Sección', valor: (e) => secciones.find((s) => s.id === e.seccionId).nombre, ver: (v) => v }] : []),
    ...m.evaluaciones.map((ev, i) => ({ nombre: ev.nombre, valor: (e) => e.notas[i], ver: nota, esNota: true })),
    { nombre: 'Promedio', valor: (e) => e.promedio, ver: nota, esNota: true },
    { nombre: 'Elo', valor: (e) => e.elo, ver: entero },
    { nombre: 'Tiempo medio', valor: (e) => e.segundos, ver: (v) => (v === null ? '–' : duracion(v)) },
    { nombre: 'Intentos', valor: (e) => e.intentos, ver: entero },
  ];
  let orden = columnas.findIndex((c) => c.nombre === 'Elo');
  let sentido = -1;
  const tabla = h('table', { class: 'tabla-datos' });
  function pintar(foco) {
    const v = columnas[orden].valor;
    const filas = [...m.estudiantes].sort((a, b) => {
      const [x, y] = [v(a), v(b)];
      if (x === null || y === null) return (x === null) - (y === null);
      return sentido * (typeof x === 'string' ? x.localeCompare(y) : x - y);
    });
    tabla.replaceChildren(
      h('thead', {}, h('tr', {}, columnas.map((c, i) => h('th', { scope: 'col', class: i ? 'der' : '', 'aria-sort': i === orden ? (sentido > 0 ? 'ascending' : 'descending') : null },
        h('button', { type: 'button', onclick: () => { if (orden === i) sentido *= -1; else { orden = i; sentido = i ? -1 : 1; } pintar(true); } }, c.nombre, h('span', { 'aria-hidden': 'true', class: 'orden' }, i === orden ? (sentido > 0 ? '▲' : '▼') : '')))))),
      h('tbody', {}, filas.map((e) => h('tr', {}, columnas.map((c, i) => {
        const x = c.valor(e);
        return i ? h('td', { class: `der ${c.esNota && reprobada(x) ? 'roja' : ''}` }, c.ver(x)) : h('th', { scope: 'row' }, x);
      })))));
    if (foco) tabla.querySelectorAll('th button')[orden].focus();
  }
  pintar();
  return h('div', { class: 'tabla-marco', tabindex: 0, role: 'region', 'aria-label': 'Tabla de estudiantes' }, tabla);
}

import { h } from '../../core/dom.js';
import { encabezado } from '../../core/ui.js';
import { entero, fecha, nota, reprobada } from '../../core/formato.js';
import { resumenEstudiante } from '../../services/estudianteService.js';
import { cifra, columnasNotas, linea } from '../../components/graficos.js';

export async function metricas({ sesion }) {
  const r = await resumenEstudiante(sesion.id);
  return [
    encabezado('Tus métricas'),
    h('dl', { class: 'cifras' },
      cifra('Promedio', nota(r.promedio), reprobada(r.promedio) ? 'Bajo la nota de aprobación' : 'Nota de aprobación alcanzada'),
      cifra('Ranking', `${r.posicion}.º`, `de ${r.total} estudiantes`),
      cifra('Elo', entero(r.elo)),
      cifra('Ejercicios resueltos', entero(r.resueltos))),
    h('div', { class: 'graficos' },
      columnasNotas({ titulo: 'Notas por evaluación', datos: r.notas.map((n) => ({ nombre: n.evaluacion, valor: n.nota })), formato: nota }),
      linea({ titulo: 'Tu Elo en el semestre', unidad: 'Elo', formato: entero, datos: r.historialElo.map((p) => ({ fecha: p.fecha, etiqueta: fecha(p.fecha), valor: p.elo })) })),
    h('h2', {}, 'Tus notas'),
    h('div', { class: 'tabla-marco tabla-corta' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Evaluación'), h('th', { scope: 'col' }, 'Fecha'), h('th', { scope: 'col', class: 'der' }, 'Nota'))),
      h('tbody', {}, r.notas.map((n) => h('tr', {}, h('td', {}, n.evaluacion), h('td', {}, fecha(n.fecha)), h('td', { class: `der ${reprobada(n.nota) ? 'roja' : ''}` }, nota(n.nota))))))),
  ];
}

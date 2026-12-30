import { h } from '../../core/dom.js';
import { encabezado } from '../../core/ui.js';
import { entero } from '../../core/formato.js';
import { topRanking } from '../../services/estudianteService.js';

export async function ranking({ sesion }) {
  const top = await topRanking(10);
  return [
    encabezado('Ranking', 'Los 10 mejores Elo, de mayor a menor.'),
    h('div', { class: 'tabla-marco ranking' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Nombre'), h('th', { scope: 'col', class: 'der' }, 'Elo'))),
      h('tbody', {}, top.map((e) => h('tr', { class: e.nombre === sesion.nombre ? 'propia' : '' }, h('td', {}, e.nombre), h('td', { class: 'der' }, entero(e.elo))))))),
  ];
}

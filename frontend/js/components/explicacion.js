import { h } from '../core/dom.js';
import { resaltar } from './python.js';

/** Código con cada línea ya explicada. `enfocar(i)` destaca una línea del recorrido. */
export function crearExplicacion({ contenido, onElegir }) {
  const filas = contenido.lineas.map((l, i) => h('li', { class: 'explica-fila', onclick: onElegir && (() => onElegir(i)) },
    h('div', { class: 'explica-codigo' }, h('span', { class: 'num', 'aria-hidden': 'true' }, String(i + 1)), h('code', {}, resaltar(l.codigo))),
    h('p', { class: 'explica-texto' }, `${l.explicacion}.`)));
  return {
    el: h('ol', { class: 'explica' }, filas),
    enfocar(i) {
      filas.forEach((f, k) => { f.classList.toggle('actual', k === i); if (k === i) f.setAttribute('aria-current', 'step'); else f.removeAttribute('aria-current'); });
      filas[i].scrollIntoView({ block: 'nearest' });
    },
  };
}

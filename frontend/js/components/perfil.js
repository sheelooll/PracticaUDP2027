import { h } from '../core/dom.js';

export const iniciales = (nombre) => nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
export const avatar = (nombre) => h('span', { class: 'avatar', 'aria-hidden': 'true' }, iniciales(nombre));

/** Lista de datos [[nombre, valor]]; omite los que no existen. */
export const ficha = (datos) => h('dl', { class: 'ficha-datos' },
  datos.filter(([, v]) => v).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));

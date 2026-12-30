import { h } from '../core/dom.js';
import { LOGOS } from './logos.js';

const NS = 'http://www.w3.org/2000/svg';
const CLAVE = 'codequest:fondo-pausado';

function logo(nombre) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const trazo = document.createElementNS(NS, 'path');
  trazo.setAttribute('d', LOGOS[nombre]);
  svg.append(trazo);
  return svg;
}

/*
 * Tres capas a distinta profundidad. Cada ficha es [x %, y %, logo, variante].
 * Una capa contiene sus fichas dos veces y sube justo la mitad de su alto, así
 * el movimiento se repite sin saltos y solo se animan tres elementos.
 */
const CAPAS = [
  ['lejos', [[4, 8, 'c'], [17, 34, 'lua'], [29, 72, 'r'], [41, 16, 'git'], [53, 55, 'gnubash'], [66, 88, 'scala'], [77, 27, 'dart'], [88, 62, 'julia'], [96, 6, 'elixir'], [10, 92, null], [60, 4, null], [35, 48, null]]],
  ['medio', [[8, 58, 'go'], [22, 12, 'rust'], [33, 90, 'kotlin'], [47, 36, 'php'], [58, 74, 'ruby', 'roja'], [71, 48, 'swift'], [83, 82, 'haskell'], [93, 38, 'numpy'], [14, 78, null, 'hueca'], [79, 8, null, 'hueca']]],
  ['cerca', [[2, 28, 'python', 'roja'], [26, 54, 'typescript'], [44, 82, 'openjdk'], [62, 22, 'javascript'], [90, 14, 'cplusplus'], [86, 66, 'html5'], [12, 4, 'jupyter'], [97, 90, 'python', 'roja']]],
];

export function montarFondo() {
  document.body.prepend(h('div', { id: 'fondo', 'aria-hidden': 'true' }, CAPAS.map(([nombre, fichas]) =>
    h('div', { class: `capa capa-${nombre}` }, [0, 50].map((mitad) => fichas.map(([x, y, icono, variante]) =>
      h('span', { class: `ficha ${variante ? `ficha-${variante}` : ''}`, style: { left: `${x}%`, top: `${mitad + y / 2}%` } }, icono && logo(icono))))))));
  document.documentElement.classList.toggle('fondo-pausado', localStorage.getItem(CLAVE) === 'si');
}

/** Todo movimiento continuo debe poder detenerse (WCAG 2.2.2). */
export function botonPausa() {
  const raiz = document.documentElement;
  const texto = () => (raiz.classList.contains('fondo-pausado') ? 'Reanudar el fondo' : 'Pausar el fondo');
  const boton = h('button', {
    type: 'button', class: 'boton-enlace boton-pausa',
    onclick: () => {
      localStorage.setItem(CLAVE, raiz.classList.toggle('fondo-pausado') ? 'si' : 'no');
      boton.textContent = texto();
    },
  }, texto());
  return boton;
}

/** Onda desde el punto de clic en cualquier botón, presente o futuro. */
export function activarOndas() {
  document.addEventListener('pointerdown', (e) => {
    const boton = e.target.closest?.('.boton, .pieza, .tema, .boton-icono');
    if (!boton || boton.disabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = boton.getBoundingClientRect();
    const onda = h('span', { class: 'onda', style: { left: `${e.clientX - r.left}px`, top: `${e.clientY - r.top}px`, '--d': `${Math.max(r.width, r.height) * 2}px` } });
    onda.addEventListener('animationend', () => onda.remove());
    boton.append(onda);
  });
}

import { h } from '../core/dom.js';

let globo;
function conGlobo(el, texto) {
  const mostrar = () => {
    globo?.remove();
    globo = h('div', { class: 'globo', role: 'status' }, texto);
    document.body.append(globo);
    const r = el.getBoundingClientRect();
    const g = globo.getBoundingClientRect();
    globo.style.left = `${Math.min(innerWidth - g.width - 8, Math.max(8, r.left + r.width / 2 - g.width / 2))}px`;
    globo.style.top = `${r.top - g.height - 8 < 8 ? r.bottom + 8 : r.top - g.height - 8}px`;
  };
  const ocultar = () => globo?.remove();
  el.addEventListener('pointerenter', mostrar);
  el.addEventListener('pointerleave', ocultar);
  el.addEventListener('focus', mostrar);
  el.addEventListener('blur', ocultar);
  return el;
}
export const ocultarGlobo = () => globo?.remove();

function figura(titulo, detalle, cuerpo, columnas, filas) {
  return h('figure', { class: 'grafico' },
    h('figcaption', {}, h('h3', {}, titulo), detalle && h('p', {}, detalle)),
    cuerpo,
    h('details', {}, h('summary', {}, 'Ver como tabla'),
      h('div', { class: 'tabla-marco' }, h('table', {}, h('thead', {}, h('tr', {}, columnas.map((c, i) => h('th', { scope: 'col', class: i ? 'der' : '' }, c)))),
        h('tbody', {}, filas.map((f) => h('tr', {}, f.map((c, i) => h('td', { class: i ? 'der' : '' }, c)))))))));
}

/** Barras horizontales. datos: [{ nombre, valor, detalle }] */
export function barras({ titulo, detalle, datos, formato, unidad }) {
  const max = Math.max(...datos.map((d) => d.valor), 0) || 1;
  return figura(titulo, detalle, h('div', { class: 'barras' }, datos.map((d) =>
    conGlobo(h('div', { class: 'barra-fila', tabindex: 0, 'aria-label': `${d.nombre}: ${formato(d.valor)}` },
      h('span', { class: 'barra-nombre' }, d.nombre),
      h('span', { class: 'barra-pista' }, h('span', { class: 'barra', style: { '--v': d.valor / max } }), h('span', { class: 'barra-valor' }, formato(d.valor)))),
    `${d.nombre}: ${formato(d.valor)}${d.detalle ? `. ${d.detalle}` : ''}`))), ['Nombre', unidad], datos.map((d) => [d.nombre, formato(d.valor)]));
}

/** Columnas de notas en la escala 1,0 a 7,0 con la línea de aprobación. */
export function columnasNotas({ titulo, detalle, datos, formato }) {
  const alto = (v) => (v - 1) / 6;
  return figura(titulo, detalle, h('div', { class: 'columnas' },
    h('div', { class: 'columnas-area' },
      h('div', { class: 'referencia', style: { '--v': alto(4) } }, h('span', {}, 'Aprobación 4,0')),
      datos.map((d) => conGlobo(h('div', { class: 'columna', tabindex: 0, 'aria-label': `${d.nombre}: ${formato(d.valor)}` },
        h('span', { class: 'columna-valor' }, formato(d.valor)), h('span', { class: 'columna-barra', style: { '--v': alto(d.valor) } })), `${d.nombre}: ${formato(d.valor)}`))),
    h('div', { class: 'columnas-eje' }, datos.map((d) => h('span', {}, d.nombre)))),
  ['Evaluación', 'Nota'], datos.map((d) => [d.nombre, formato(d.valor)]));
}

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, ...hijos) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...hijos);
  return el;
};

/** Línea en el tiempo. datos: [{ fecha, etiqueta, valor }] */
export function linea({ titulo, detalle, datos, formato, unidad }) {
  const marco = h('div', { class: 'linea', tabindex: 0, role: 'img', 'aria-label': `${titulo}. De ${formato(datos[0].valor)} a ${formato(datos.at(-1).valor)}. Usa las flechas para recorrer los valores.` });
  const lectura = h('div', { class: 'globo globo-linea', hidden: true });
  const ALTO = 210;
  const m = { arriba: 22, der: 46, abajo: 26, izq: 46 };
  const valores = datos.map((d) => d.valor);
  const crudo = (Math.max(...valores) - Math.min(...valores)) / 3 || 10;
  const base = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 5, 10].map((k) => k * base).find((p) => p >= crudo);
  const min = Math.floor(Math.min(...valores) / paso) * paso;
  const max = Math.max(min + paso, Math.ceil(Math.max(...valores) / paso) * paso);
  const t = datos.map((d) => new Date(`${d.fecha}T12:00`).getTime());
  let actual = null;

  function dibujar(ancho) {
    const x = (i) => m.izq + (datos.length === 1 ? 0.5 : (t[i] - t[0]) / (t.at(-1) - t[0])) * (ancho - m.izq - m.der);
    const y = (v) => m.arriba + (1 - (v - min) / (max - min)) * (ALTO - m.arriba - m.abajo);
    const puntos = datos.map((d, i) => `${x(i)},${y(d.valor)}`);
    const svg = s('svg', { width: ancho, height: ALTO, 'aria-hidden': 'true' });
    for (let v = min; v <= max + paso / 2; v += paso) {
      svg.append(s('line', { x1: m.izq, x2: ancho - m.der, y1: y(v), y2: y(v), class: 'guia' }), s('text', { x: m.izq - 8, y: y(v) + 4, 'text-anchor': 'end' }, formato(v)));
    }
    svg.append(s('polygon', { points: `${x(0)},${y(min)} ${puntos.join(' ')} ${x(datos.length - 1)},${y(min)}`, class: 'area' }),
      s('polyline', { points: puntos.join(' '), class: 'trazo' }),
      s('text', { x: x(0), y: ALTO - 6 }, datos[0].etiqueta));
    if (datos.length > 1) svg.append(s('text', { x: x(datos.length - 1), y: ALTO - 6, 'text-anchor': 'end' }, datos.at(-1).etiqueta));
    const ult = datos.length - 1;
    svg.append(s('circle', { cx: x(ult), cy: y(datos[ult].valor), r: 4.5, class: 'punto' }), s('text', { x: x(ult) + 9, y: y(datos[ult].valor) + 4, class: 'final' }, formato(datos[ult].valor)));
    const cruz = s('line', { y1: m.arriba, y2: ALTO - m.abajo, class: 'cruz', visibility: 'hidden' });
    const marca = s('circle', { r: 4.5, class: 'punto', visibility: 'hidden' });
    svg.append(cruz, marca);
    marco.replaceChildren(svg, lectura);

    const ver = (i) => {
      actual = i;
      const visible = i === null ? 'hidden' : 'visible';
      cruz.setAttribute('visibility', visible);
      marca.setAttribute('visibility', visible);
      lectura.hidden = i === null;
      if (i === null) return;
      cruz.setAttribute('x1', x(i)); cruz.setAttribute('x2', x(i));
      marca.setAttribute('cx', x(i)); marca.setAttribute('cy', y(datos[i].valor));
      lectura.textContent = `${datos[i].etiqueta}: ${formato(datos[i].valor)}`;
      lectura.style.left = `${Math.min(ancho - lectura.offsetWidth, Math.max(0, x(i) - lectura.offsetWidth / 2))}px`;
      lectura.style.top = '-14px';
    };
    marco.onpointermove = (e) => {
      const px = e.clientX - marco.getBoundingClientRect().left;
      ver(datos.reduce((mejor, _, i) => (Math.abs(x(i) - px) < Math.abs(x(mejor) - px) ? i : mejor), 0));
    };
    marco.onpointerleave = marco.onblur = () => ver(null);
    marco.onkeydown = (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!d) return;
      e.preventDefault();
      ver(Math.min(ult, Math.max(0, (actual ?? (d > 0 ? -1 : ult + 1)) + d)));
    };
  }
  new ResizeObserver(([e]) => e.contentRect.width > 0 && dibujar(Math.floor(e.contentRect.width))).observe(marco);
  return figura(titulo, detalle, marco, ['Fecha', unidad], datos.map((d) => [d.etiqueta, formato(d.valor)]));
}

export const cifra = (nombre, valor, detalle) =>
  h('div', { class: 'cifra' }, h('dt', {}, nombre), h('dd', {}, valor), detalle && h('dd', { class: 'cifra-detalle' }, detalle));

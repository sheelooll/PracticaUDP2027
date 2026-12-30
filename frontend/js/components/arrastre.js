import { h } from '../core/dom.js';
import { resaltar } from './python.js';
import { respuestasDe } from '../core/verificador.js';

/** Orden estable que no revela la respuesta. */
function mezclar(textos) {
  const peso = (t, i) => [...`${t}${i}`].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
  return textos.map((texto, i) => ({ texto, i, p: peso(texto, i) })).sort((a, b) => a.p - b.p || a.i - b.i).map((x) => x.texto);
}

/**
 * Minijuego de completar código. Funciona arrastrando (mouse o dedo) y también
 * eligiendo un fragmento y luego un espacio (clic o teclado).
 */
export function crearArrastre({ contenido, valores: iniciales, onCambio }) {
  const claves = respuestasDe(contenido.codigo);
  const piezas = mezclar([...claves, ...contenido.distractores]);
  /** Índice de pieza en cada hueco, o null. */
  let puestas = claves.map(() => null);
  for (const [i, texto] of (iniciales ?? []).entries()) {
    const p = piezas.findIndex((t, k) => t === texto && !puestas.includes(k));
    if (i < puestas.length && p >= 0) puestas[i] = p;
  }
  let elegida = null;
  let estados = null;
  let ignorarClic = false;

  const zonaCodigo = h('div', { class: 'codigo arrastre-codigo' });
  const zonaPiezas = h('div', { class: 'piezas', role: 'group', 'aria-label': 'Fragmentos disponibles' });
  const estado = h('p', { class: 'solo-lector', 'aria-live': 'polite' });
  const el = h('div', { class: 'arrastre' }, zonaCodigo,
    h('div', { class: 'bandeja' }, h('p', { class: 'ayuda' }, 'Arrastra cada fragmento a su espacio, o elige uno y luego el espacio. Sobran algunos.'), zonaPiezas), estado);

  const textos = () => puestas.map((p) => (p === null ? null : piezas[p]));
  const cambio = () => { estados = null; pintar(); onCambio?.(textos()); };

  function colocar(pieza, hueco) {
    const origen = puestas.indexOf(pieza);
    if (origen >= 0) puestas[origen] = puestas[hueco];
    puestas[hueco] = pieza;
    elegida = null;
    estado.textContent = `${piezas[pieza]} puesto en el espacio ${hueco + 1}`;
    cambio();
  }
  function devolver(pieza) {
    const i = puestas.indexOf(pieza);
    if (i < 0) return;
    puestas[i] = null;
    estado.textContent = `${piezas[pieza]} devuelto a la bandeja`;
    cambio();
  }

  function clicPieza(p) {
    if (ignorarClic) return;
    elegida = elegida === p ? null : p;
    pintar();
  }
  function clicHueco(i) {
    if (ignorarClic) return;
    if (elegida !== null) colocar(elegida, i);
    else if (puestas[i] !== null) devolver(puestas[i]);
  }

  function arrastrar(e, pieza) {
    if (e.button !== 0) return;
    const { clientX: x0, clientY: y0 } = e;
    const origen = e.currentTarget;
    let fantasma = null;
    let sobre = null;
    const huecoEn = (ev) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.hueco');
    const mover = (ev) => {
      if (!fantasma) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
        fantasma = h('div', { class: 'pieza pieza-fantasma' }, resaltar(piezas[pieza]));
        document.body.append(fantasma);
        origen.classList.add('en-vuelo');
      }
      fantasma.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -60%)`;
      const nuevo = huecoEn(ev);
      if (nuevo !== sobre) { sobre?.classList.remove('hueco-sobre'); nuevo?.classList.add('hueco-sobre'); sobre = nuevo; }
    };
    const fin = (ev) => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', fin);
      window.removeEventListener('pointercancel', fin);
      if (!fantasma) return;
      fantasma.remove();
      origen.classList.remove('en-vuelo');
      sobre?.classList.remove('hueco-sobre');
      ignorarClic = true;
      setTimeout(() => { ignorarClic = false; });
      if (ev.type === 'pointercancel') return;
      const destino = huecoEn(ev);
      if (destino && el.contains(destino)) colocar(pieza, Number(destino.dataset.hueco));
      else devolver(pieza);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', fin);
    window.addEventListener('pointercancel', fin);
  }

  function pintar() {
    const foco = el.contains(document.activeElement) ? document.activeElement.dataset.foco : null;
    let n = 0;
    zonaCodigo.replaceChildren(...contenido.codigo.split('\n').map((linea, i) => {
      const partes = linea.split(/(\{\{.+?\}\})/).map((parte) => {
        if (!/^\{\{.+\}\}$/.test(parte)) return resaltar(parte);
        const k = n++;
        const p = puestas[k];
        const clase = ['hueco', p !== null && 'hueco-lleno', estados && (estados[k] ? 'hueco-bien' : 'hueco-mal')].filter(Boolean).join(' ');
        const boton = h('button', {
          type: 'button', class: clase, 'data-hueco': k, 'data-foco': `h${k}`,
          'aria-label': `Espacio ${k + 1}: ${p === null ? 'vacío' : piezas[p]}${estados ? (estados[k] ? ', correcto' : ', incorrecto') : ''}`,
          onclick: () => clicHueco(k),
        }, p === null ? String(k + 1) : resaltar(piezas[p]));
        if (p !== null) boton.addEventListener('pointerdown', (e) => arrastrar(e, p));
        return boton;
      });
      return h('div', { class: 'codigo-linea' }, h('span', { class: 'num', 'aria-hidden': 'true' }, String(i + 1)), h('code', {}, partes));
    }));
    zonaPiezas.replaceChildren(...piezas.map((texto, p) => h('button', {
      type: 'button', class: 'pieza', disabled: puestas.includes(p), 'aria-pressed': String(elegida === p), 'data-foco': `p${p}`,
      onclick: () => clicPieza(p), onpointerdown: (e) => arrastrar(e, p),
    }, resaltar(texto))));
    if (foco) {
      const mismo = el.querySelector(`[data-foco="${foco}"]:not(:disabled)`);
      (mismo ?? el.querySelector('.pieza:not(:disabled), .hueco'))?.focus();
    }
  }
  pintar();

  return { el, get valor() { return textos(); }, marcar(aciertos) { estados = aciertos; pintar(); } };
}

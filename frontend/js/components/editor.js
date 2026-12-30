import { h } from '../core/dom.js';
import { resaltar } from './python.js';

/**
 * Editor de código: un <textarea> transparente sobre el código resaltado.
 * Tab agrega sangría; Escape y luego Tab sale del editor.
 */
export function crearEditor({ valor = '', etiqueta, onCambio, minLineas = 10 }) {
  const numeros = h('div', { class: 'editor-numeros', 'aria-hidden': 'true' });
  const vista = h('pre', { class: 'editor-vista', 'aria-hidden': 'true' });
  const area = h('textarea', {
    class: 'editor-area', 'aria-label': etiqueta, spellcheck: 'false', autocapitalize: 'off',
    autocomplete: 'off', wrap: 'off', value: valor,
  });
  const el = h('div', { class: 'editor' }, numeros, h('div', { class: 'editor-capas' }, vista, area));
  let marcada = null;
  let salir = false;

  function pintar() {
    const lineas = Math.max(minLineas, area.value.split('\n').length);
    numeros.replaceChildren(...Array.from({ length: lineas }, (_, i) =>
      h('span', { class: i + 1 === marcada ? 'num num-error' : 'num' }, String(i + 1))));
    vista.replaceChildren(resaltar(area.value), '\n'.repeat(Math.max(1, lineas - area.value.split('\n').length + 1)));
  }
  function insertar(texto) {
    area.setRangeText(texto, area.selectionStart, area.selectionEnd, 'end');
    cambio();
  }
  function cambio() {
    marcada = null;
    pintar();
    onCambio?.(area.value);
  }

  area.addEventListener('input', cambio);
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { salir = true; return; }
    const inicio = area.value.lastIndexOf('\n', area.selectionStart - 1) + 1;
    if (e.key === 'Tab' && !salir) {
      e.preventDefault();
      const primera = inicio;
      const { selectionStart: a, selectionEnd: b } = area;
      if (!e.shiftKey && a === b) insertar('    ');
      else {
        const bloque = area.value.slice(primera, b);
        const nuevo = e.shiftKey ? bloque.replace(/^ {1,4}/gm, '') : bloque.replace(/^/gm, '    ');
        area.setRangeText(nuevo, primera, b, 'preserve');
        if (a !== b) area.setSelectionRange(primera, primera + nuevo.length);
        cambio();
      }
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const linea = area.value.slice(inicio, area.selectionStart);
      insertar(`\n${linea.match(/^ */)[0]}${linea.trimEnd().endsWith(':') ? '    ' : ''}`);
    }
    if (e.key !== 'Shift') salir = false;
  });
  pintar();

  return {
    el,
    get valor() { return area.value; },
    set valor(v) { area.value = v; cambio(); },
    marcar(linea) { marcada = linea; pintar(); },
    enfocar: () => area.focus(),
  };
}

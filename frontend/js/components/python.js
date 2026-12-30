import { h } from '../core/dom.js';

const TOKENS = /(?<com>#[^\n]*)|(?<str>[fFrRbB]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|(?<num>\b\d+(?:\.\d+)?\b)|(?<kw>\b(?:and|as|break|class|continue|def|elif|else|except|finally|for|from|if|import|in|is|lambda|not|or|pass|raise|return|try|while|with|yield)\b)|(?<lit>\b(?:True|False|None|self)\b)|(?<fn>\b[A-Za-z_]\w*(?=\s*\())/g;

/** Fragmento con Python resaltado. Usa nodos de texto, nunca HTML. */
export function resaltar(codigo) {
  const salida = document.createDocumentFragment();
  let fin = 0;
  for (const m of codigo.matchAll(TOKENS)) {
    salida.append(codigo.slice(fin, m.index));
    const tipo = Object.keys(m.groups).find((k) => m.groups[k] !== undefined);
    salida.append(h('span', { class: `py-${tipo}` }, m[0]));
    fin = m.index + m[0].length;
  }
  salida.append(codigo.slice(fin));
  return salida;
}

/** Bloque de solo lectura con números de línea. */
export function bloqueCodigo(codigo) {
  return h('div', { class: 'codigo', tabindex: 0, role: 'group', 'aria-label': 'Código Python' },
    codigo.split('\n').map((l, i) => h('div', { class: 'codigo-linea' },
      h('span', { class: 'num', 'aria-hidden': 'true' }, String(i + 1)), h('code', {}, resaltar(l)))));
}

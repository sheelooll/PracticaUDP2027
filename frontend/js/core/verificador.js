/**
 * Consola simulada. NO ejecuta Python: revisa sintaxis básica y estructura.
 * En la Fase 2 el backend ejecuta el código y los casos de prueba.
 */
export const CONSTRUCCIONES = {
  print: { nombre: 'print()', patron: /\bprint\s*\(/ },
  if: { nombre: 'if', patron: /\bif\b/ },
  for: { nombre: 'for', patron: /\bfor\b/ },
  while: { nombre: 'while', patron: /^\s*while\b/m },
  def: { nombre: 'def', patron: /^\s*def\s+\w+\s*\(/m },
  return: { nombre: 'return', patron: /^\s*(.*:\s*)?return\b/m },
  class: { nombre: 'class', patron: /^\s*class\s+\w+/m },
  herencia: { nombre: 'herencia: class Hija(Madre)', patron: /^\s*class\s+\w+\s*\(\s*\w+/m },
  try: { nombre: 'try / except', patron: /^\s*try\s*:[\s\S]*^\s*except\b/m },
  conversion: { nombre: 'int() o float()', patron: /\b(int|float)\s*\(/ },
  lista: { nombre: 'una lista', patron: /(=|\(|return|in)\s*\[|\blist\s*\(/ },
  diccionario: { nombre: 'un diccionario', patron: /(=|\(|return)\s*\{|\bdict\s*\(/ },
};

/** Vacía cadenas y quita comentarios, conservando el número de líneas. */
function limpiar(codigo) {
  return codigo.replace(/("""|''')[\s\S]*?\1|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g,
    (t) => (t[0] === '#' ? '' : `""${t.replace(/[^\n]/g, '')}`));
}

export function revisarSintaxis(codigo) {
  const errores = [];
  const lineas = limpiar(codigo).split('\n');
  const pila = [];
  const pares = { ')': '(', ']': '[', '}': '{' };
  let esperaBloque = null;
  const sangrias = [0];

  lineas.forEach((linea, i) => {
    const n = i + 1;
    const dentro = pila.length > 0;
    const texto = linea.trim();
    if (!texto) return;

    if (!dentro) {
      const sangria = linea.match(/^\s*/)[0].replace(/\t/g, '    ').length;
      const actual = sangrias.at(-1);
      if (esperaBloque !== null && sangria <= actual) {
        errores.push({ linea: n, mensaje: `IndentationError: se esperaba un bloque con sangría después de la línea ${esperaBloque}` });
      } else if (esperaBloque !== null) sangrias.push(sangria);
      else if (sangria > actual) errores.push({ linea: n, mensaje: 'IndentationError: sangría inesperada' });
      else {
        while (sangrias.at(-1) > sangria) sangrias.pop();
        if (sangrias.at(-1) !== sangria) errores.push({ linea: n, mensaje: 'IndentationError: la sangría no coincide con ningún bloque anterior' });
      }
      esperaBloque = null;
    }

    if (/["']/.test(texto.replace(/""/g, ''))) {
      errores.push({ linea: n, mensaje: 'SyntaxError: falta cerrar las comillas' });
    }
    for (const c of texto) {
      if ('([{'.includes(c)) pila.push({ c, n });
      else if (pares[c]) {
        if (pila.at(-1)?.c === pares[c]) pila.pop();
        else errores.push({ linea: n, mensaje: `SyntaxError: «${c}» no tiene apertura` });
      }
    }
    if (!pila.length) {
      const bloque = /^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(texto);
      if (bloque && !/:/.test(texto)) errores.push({ linea: n, mensaje: 'SyntaxError: falta «:» al final de la línea' });
      else if (texto.endsWith(':')) esperaBloque = n;
      if (/^(if|elif|while)\b[^=!<>:(]*[^=!<>:(]=[^=]/.test(texto)) errores.push({ linea: n, mensaje: 'SyntaxError: para comparar usa «==» en lugar de «=»' });
    }
  });

  if (pila.length) errores.push({ linea: pila.at(-1).n, mensaje: `SyntaxError: falta cerrar «${pila.at(-1).c}»` });
  if (esperaBloque !== null) errores.push({ linea: esperaBloque, mensaje: 'IndentationError: el bloque está vacío' });
  return errores.sort((a, b) => a.linea - b.linea);
}

/* Cada verificador devuelve { correcto, logro (0 a 1), ... } */

export function verificarCodigo(codigo, contenido) {
  const limpio = limpiar(codigo);
  if (!limpio.trim()) return { correcto: false, logro: 0, errores: [], faltan: [], vacio: true };
  const errores = revisarSintaxis(codigo);
  const faltan = contenido.requiere.filter((c) => !CONSTRUCCIONES[c].patron.test(limpio));
  const logro = errores.length ? 0 : 1 - faltan.length / Math.max(1, contenido.requiere.length);
  return { correcto: !errores.length && !faltan.length, logro, errores, faltan };
}

export const HUECO = /\{\{(.+?)\}\}/g;
export const respuestasDe = (codigo) => [...codigo.matchAll(HUECO)].map((m) => m[1]);

export function verificarArrastre(valores, contenido) {
  const claves = respuestasDe(contenido.codigo);
  const aciertos = claves.map((c, i) => valores[i] === c);
  const logro = aciertos.filter(Boolean).length / claves.length;
  return { correcto: logro === 1, logro, aciertos };
}

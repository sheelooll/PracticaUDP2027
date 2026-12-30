// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { revisarSintaxis, verificarCodigo, verificarArrastre, respuestasDe } from '../frontend/js/core/verificador.js';
import { calcularNota, variacionElo } from '../frontend/js/core/elo.js';

const ejercicios = JSON.parse(readFileSync(new URL('../frontend/data/ejercicios.json', import.meta.url)));

test('las soluciones de referencia pasan y los códigos iniciales no', () => {
  for (const e of ejercicios.filter((x) => x.tipo === 'desde-cero')) {
    const r = verificarCodigo(e.contenido.solucion, e.contenido);
    assert.ok(r.correcto, `${e.nombre}: ${JSON.stringify(r)}`);
    assert.ok(!verificarCodigo(e.contenido.inicial, e.contenido).correcto, `${e.nombre}: el código inicial no debería pasar`);
  }
});

test('todo el código de ejemplo pasa la revisión de sintaxis', () => {
  for (const e of ejercicios) {
    const codigo = e.contenido.solucion ?? e.contenido.lineas?.map((l) => l.codigo).join('\n') ?? e.contenido.codigo.replace(/\{\{(.+?)\}\}/g, '$1');
    assert.deepEqual(revisarSintaxis(codigo), [], e.nombre);
  }
});

test('detecta errores de sintaxis comunes en la línea correcta', () => {
  const casos = [
    ['x = 1\nif x > 0\n    print(x)', 2, /falta «:»/],
    ['for i in range(3):\nprint(i)', 2, /IndentationError/],
    ['print("hola"', 1, /falta cerrar «\(»/],
    ['print("hola)', 1, /comillas/],
    ['if x = 3:\n    pass', 1, /==/],
    ['x = 1\n  y = 2', 2, /sangría inesperada/],
    ['x = 1)', 1, /apertura/],
    ['def f():', 1, /vacío/],
  ];
  for (const [codigo, linea, patron] of casos) {
    const [e] = revisarSintaxis(codigo);
    assert.ok(e, `sin error: ${codigo}`);
    assert.equal(e.linea, linea, codigo);
    assert.match(e.mensaje, patron);
  }
});

test('no marca errores en Python válido', () => {
  for (const c of [
    "print(\"it's\")", 'x = {\n  "a": 1,\n  "b": [1, 2],\n}', 'if x == 3 and y != 2: print(x)',
    'f(a=1)\nwhile x <= 3:\n    x += 1', 'if f(a=1):\n    pass', "s = ''\nt = \"\"", '"""doc\n:( ["""\nx = 1',
    'def f(a=1, *b):\n    """Doc."""\n\n    # nota :\n    return a\n\nprint(f())', 'x = lambda a: a',
  ]) assert.deepEqual(revisarSintaxis(c), [], c);
});

test('una palabra clave dentro de un texto o comentario no cuenta', () => {
  const r = verificarCodigo('# for\nx = "return"\nprint(x)', { requiere: ['for', 'return', 'print'] });
  assert.deepEqual(r.faltan, ['for', 'return']);
});

test('arrastre: exige todos los huecos', () => {
  for (const e of ejercicios.filter((x) => x.tipo === 'arrastre')) {
    const claves = respuestasDe(e.contenido.codigo);
    assert.ok(verificarArrastre(claves, e.contenido).correcto);
    assert.ok(!verificarArrastre([null, ...claves.slice(1)], e.contenido).correcto);
  }
});

test('cada línea del código explicado tiene su explicación y nunca se usa en tests', () => {
  for (const e of ejercicios.filter((x) => x.tipo === 'explicacion')) {
    assert.ok(e.contenido.lineas.every((l) => l.explicacion.length > 10), e.nombre);
    assert.equal(e.uso, 'clase', e.nombre);
  }
});

test('nota chilena con 60 % de exigencia', () => {
  assert.deepEqual([0, 0.6, 1].map(calcularNota), [1, 4, 7]);
});

test('el Elo premia lo difícil y penaliza los intentos', () => {
  assert.ok(variacionElo(1000, 1500, 1) > variacionElo(1500, 1000, 1));
  assert.ok(variacionElo(1200, 1200, 1) > variacionElo(1200, 1200, 5));
});

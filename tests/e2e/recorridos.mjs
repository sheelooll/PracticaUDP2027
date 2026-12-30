// Recorridos en navegador real. Requiere la app en http://localhost:8080 y Chrome instalado.
//   cd tests/e2e && npm install && npm test
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const URL_APP = process.env.URL_APP ?? 'http://localhost:8080/';
const CAPTURAS = new URL('./capturas/', import.meta.url).pathname;
mkdirSync(CAPTURAS, { recursive: true });
const navegador = await chromium.launch({ channel: 'chrome' });
let fallos = 0;
const ok = (condicion, mensaje) => { if (!condicion) fallos++; console.log(`${condicion ? 'ok   ' : 'FALLA'} ${mensaje}`); };

async function nueva(n, opciones = { viewport: { width: 1440, height: 900 } }) {
  const p = await (await navegador.newContext(opciones)).newPage();
  p.setDefaultTimeout(7000);
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && ok(false, `${n} consola: ${m.text()}`));
  p.on('pageerror', (e) => ok(false, `${n} excepción: ${e.message}`));
  p.foto = (x, fullPage = true) => p.screenshot({ path: `${CAPTURAS}${n}-${x}.png`, fullPage });
  p.ancho = async (x) => { const d = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(d <= 0, `${n} ${x}: sin desborde horizontal`); };
  return p;
}
async function entrar(p, rol) {
  await p.goto(URL_APP);
  if (rol === 'profesor') await p.getByRole('radio', { name: 'Profesor' }).check();
  await p.getByRole('button', { name: 'Usar la cuenta de prueba' }).click();
  await p.getByRole('button', { name: /^Entrar como/ }).click();
  await p.locator('.usuario').waitFor();
}
async function seccion(p, t) {
  await p.locator('.pestanas a', { hasText: t }).click();
  await p.waitForFunction((x) => document.querySelector('.pestanas [aria-current]')?.textContent === x, t);
  await p.waitForTimeout(200);
}
const abrir = async (p, ruta, espera) => { await p.goto(`${URL_APP}#/${ruta}`); await p.locator(espera).first().waitFor(); };
const aviso = (p, t) => p.locator('.aviso', { hasText: t }).first().waitFor();
const boton = (p, name) => p.getByRole('button', { name });
const aceptar = (p) => p.locator('dialog .acciones-fin .boton').last().click();

async function accesos() {
  const p = await nueva('acceso');
  await p.goto(`${URL_APP}#/profesor/banco`);
  await p.locator('.login').waitFor();
  ok(true, 'sin sesión se vuelve al login');
  await p.waitForTimeout(300); await p.foto('login');
  await p.getByLabel('Correo').fill('alumno@codequest.cl');
  await p.getByLabel('Contraseña').fill('mala'); await p.keyboard.press('Enter');
  await p.getByText('no coinciden').waitFor(); ok(true, 'rechaza una contraseña incorrecta');
  await p.getByRole('radio', { name: 'Profesor' }).check(); await p.waitForTimeout(300); await p.foto('login-profesor');
  await p.getByLabel('Contraseña').fill('alum123'); await p.keyboard.press('Enter');
  await p.getByText('Esta cuenta es de estudiante').waitFor(); ok(true, 'rechaza el rol equivocado');
  await boton(p, 'Olvidé').click(); await p.locator('dialog').waitFor(); await p.foto('olvide', false);
  await boton(p, 'Enviar enlace').click(); await aviso(p, 'Demostración');
  await entrar(p, 'estudiante');
  await p.goto(`${URL_APP}#/profesor/metricas`); await aviso(p, 'solo para profesores');
  ok(p.url().includes('/estudiante/'), 'un estudiante no entra a vistas de profesor');
  await p.reload(); await p.locator('.usuario').waitFor(); ok(true, 'la sesión persiste al recargar');
  await boton(p, 'Cerrar sesión').click(); await p.locator('.login').waitFor();
  await entrar(p, 'profesor');
  await p.goto(`${URL_APP}#/estudiante/ranking`); await aviso(p, 'solo para estudiantes');
  ok(p.url().includes('/profesor/'), 'un profesor no entra a vistas de estudiante');
}

async function estudiante() {
  const p = await nueva('estudiante'); await entrar(p, 'estudiante');
  await p.foto('biblioteca'); await p.ancho('biblioteca');
  await boton(p, 'Ver Código de ejemplo').click(); await p.locator('dialog .codigo').waitFor(); await p.keyboard.press('Escape');
  await boton(p, 'Ver Guía 1').click(); await p.locator('dialog iframe').waitFor(); await p.keyboard.press('Escape');
  const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Descargar Guía 2').click()]);
  ok(d.suggestedFilename().endsWith('.docx'), 'descarga documentos');
  await seccion(p, 'Ejercicios');
  ok(await p.locator('.ejercicios-lista li').count() === 21, 'el catálogo oculta controles y solemnes');
  await p.locator('.tema', { hasText: 'Bucles' }).click();
  ok(await p.locator('.ejercicios-lista li').count() === 3, 'filtra por tema'); await p.foto('ejercicios');

  await p.getByRole('link', { name: 'Resolver Suma de pares' }).click(); await p.locator('.arrastre').waitFor();
  const pieza = (t) => p.locator('.pieza:not(:disabled)').filter({ hasText: new RegExp(`^${t.replace(/[()+.]/g, '\\$&')}$`) }).first();
  const arrastrar = async (t, h) => {
    const a = await pieza(t).boundingBox(); const b = await p.locator(`[data-hueco="${h}"]`).boundingBox();
    await p.mouse.move(a.x + 8, a.y + 8); await p.mouse.down(); await p.mouse.move(b.x + 20, b.y + 10, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(50);
  };
  for (const [t, h] of [['1', 0], ['range(1, 11)', 1], ['==', 2], ['+=', 3]]) await arrastrar(t, h);
  await boton(p, 'Revisar').click(); await p.getByText('3 de 4 espacios').waitFor(); ok(true, 'arrastre: detecta el error'); await p.foto('arrastre-mal');
  await p.reload(); await p.locator('.hueco-lleno').first().waitFor();
  ok(await p.locator('.hueco-lleno').count() === 4, 'el borrador sobrevive a la recarga');
  await arrastrar('0', 0); await boton(p, 'Revisar').click(); await p.getByText('4 de 4 espacios').waitFor(); ok(true, 'arrastre: acepta la solución');
  await abrir(p, 'estudiante/ejercicios/ej-04', '.arrastre');
  await p.getByRole('heading', { name: 'Aprobado o reprobado' }).waitFor();
  for (const [t, h] of [['if', 0], ['>=', 1], ['else', 2]]) { await pieza(t).focus(); await p.keyboard.press('Enter'); await p.locator(`[data-hueco="${h}"]`).focus(); await p.keyboard.press('Enter'); }
  await boton(p, 'Revisar').click(); const elo = p.getByText('Ejercicio resuelto. Elo +'); await elo.waitFor(); ok(true, `arrastre con teclado (${await elo.innerText()})`);

  await abrir(p, 'estudiante/ejercicios/ej-07', '.arrastre');
  await seccion(p, 'Ejercicios'); await p.locator('.tema', { hasText: 'Todos los temas' }).click();
  const buscador = p.getByRole('searchbox', { name: 'Buscar en los temas' });
  await buscador.fill('recursion'); ok(await p.locator('.tema', { hasText: 'Recursión' }).count() === 1 && await p.locator('.ejercicios-lista li').count() === 1, 'el buscador de temas ignora tildes y filtra ejercicios'); await p.foto('buscar-tema');
  await buscador.fill('zzz'); await p.getByText('Ningún tema coincide').waitFor(); await buscador.fill('');
  await abrir(p, 'estudiante/ejercicios/ej-02', '.explica');
  ok(await p.locator('.explica-texto').count() === 4 && await p.locator('.explica textarea').count() === 0, 'el código ya viene explicado'); 
  await boton(p, 'Siguiente').click(); await p.getByText('Línea 2 de 4').waitFor(); ok(await p.locator('.explica-fila.actual').count() === 1, 'recorre línea por línea');
  await p.foto('explicado'); if (await boton(p, 'Marcar como estudiado').count()) { await boton(p, 'Marcar como estudiado').click(); await aviso(p, 'Marcado como estudiado'); }
  await boton(p, 'Estudiado').waitFor(); ok(true, 'se marca como estudiado');

  await abrir(p, 'estudiante/ejercicios/ej-12', '.editor-area'); const ed = p.locator('.editor-area');
  await ed.fill(''); await ed.pressSequentially('def promedio(notas)\nreturn 1'); await boton(p, 'Revisar').click(); await p.getByText('falta «:»').waitFor(); ok(true, 'el editor marca errores'); await p.foto('codigo-mal');
  await ed.fill(''); await ed.pressSequentially('def promedio(notas):\nreturn round(sum(notas) / len(notas), 1)\n');
  ok((await ed.inputValue()).includes(':\n    return'), 'sangría automática');
  await p.keyboard.press('Shift+Tab'); await ed.pressSequentially('print(promedio([5.5, 6.2, 4.8]))');
  await p.keyboard.press('Control+Enter'); await p.getByText('Sintaxis y estructura correctas').waitFor(); await p.foto('codigo-bien');

  await seccion(p, 'Mis métricas'); await p.foto('metricas'); await p.ancho('métricas');
  await seccion(p, 'Ranking'); await p.foto('ranking');
  ok(await p.locator('.ranking tbody tr').count() === 10 && await p.locator('.ranking th').count() === 2, 'ranking: 10 filas, solo nombre y Elo');
  const d1 = await p.locator('.ranking').evaluate((e) => { const c = e.getBoundingClientRect(); return Math.abs(c.left + c.width / 2 - document.documentElement.clientWidth / 2); }); ok(d1 < 2, 'ranking centrado');
  await p.locator('.usuario-perfil').click(); await p.locator('.perfil').waitFor(); await p.foto('perfil'); await p.ancho('perfil');
  await p.getByLabel('Profesor a cargo').selectOption({ label: 'Rodrigo Salas' }); await boton(p, 'Guardar sección').click(); await aviso(p, 'Sección guardada'); await p.reload(); await p.locator('.perfil').waitFor(); ok((await p.locator('.ficha-datos').innerText()).includes('Sección 3'), 'elige profesor y sección');
  await seccion(p, 'Unirse a test'); const campos = p.locator('#contenido input');
  await campos.nth(0).fill('py-control-3'); await campos.nth(1).fill('mala'); await boton(p, 'Unirse').click(); await p.getByText('no coinciden').waitFor(); ok(true, 'rechaza la clave de test incorrecta');
  await campos.nth(1).fill('bucles27'); await boton(p, 'Unirse').click(); await p.getByRole('heading', { name: 'Control 3: bucles' }).waitFor();
  await p.getByRole('link', { name: 'Resolver Control: contar vocales' }).click(); await ed.waitFor();
  await ed.fill('def contar_vocales(t):\n    n = 0\n    for x in t:\n        n += x in "aeiou"\n    return n\nprint(contar_vocales("programacion"))');
  await boton(p, 'Guardar respuesta').click(); await p.getByText('Respuesta guardada').waitFor();
  await p.locator('.volver').click(); await p.getByText('Respondiste 1 de 2').waitFor();
  await boton(p, 'Entregar test').click(); await aceptar(p); await p.locator('.resultado').waitFor();
  ok((await p.locator('.resultado .nota-grande').innerText()) === '3,5', 'test: 50 % de logro es un 3,5'); await p.foto('test-entregado');
  await seccion(p, 'Mis métricas'); ok((await p.locator('#contenido table').last().innerText()).includes('Control 3'), 'la nota del test llega a las métricas');
}

async function profesor() {
  const p = await nueva('profesor'); await entrar(p, 'profesor'); await p.ancho('crear');
  ok(await p.locator('.pestanas').evaluate((e) => e.scrollWidth <= e.clientWidth), 'las cinco pestañas caben a 1440 px');
  const nombre = p.getByLabel('Nombre', { exact: true });
  for (const [t, esperado] of [['explicado', 'Boleta'], ['Programar', 'Conversor'], ['Completar', 'Ficha']]) {
    await p.locator('.tipo', { hasText: t }).click(); await boton(p, 'Cargar borrador').click();
    await p.waitForFunction((x) => [...document.querySelectorAll('.formulario input')].some((i) => i.value.includes(x)), esperado);
    await p.waitForTimeout(100); await p.foto(`crear-${esperado}`);
    await boton(p, 'Vista previa').click(); await p.locator('dialog .previa').waitFor(); await p.keyboard.press('Escape'); await p.locator('dialog').waitFor({ state: 'detached' });
  }
  ok(true, 'borrador y vista previa de los tres tipos');
  await nombre.fill('<img src=x onerror=alert(1)> Mi ejercicio'); await boton(p, 'Guardar ejercicio').click(); await p.locator('.tabla-apilable').waitFor();
  ok((await p.locator('tbody tr').first().innerText()).includes('Mi ejercicio') && await p.locator('#contenido img').count() === 0, 'guarda en el banco y no interpreta HTML'); await p.foto('banco');
  await p.getByRole('link', { name: /Editar.*Mi ejercicio/ }).click(); await p.getByRole('heading', { name: 'Editar ejercicio' }).waitFor();
  await nombre.fill('Zeta editado'); await boton(p, 'Guardar cambios').click(); await p.locator('.tabla-apilable').waitFor();
  const buscar = p.getByRole('searchbox', { name: 'Buscar' }); await buscar.fill('zeta'); ok(await p.locator('tbody tr').count() === 1, 'edita y busca');
  await buscar.fill('contar vocales'); await boton(p, /^Eliminar/).click(); await aceptar(p); await aviso(p, 'Elimina primero'); ok(true, 'protege ejercicios usados en un test');
  await buscar.fill('zeta'); await boton(p, /^Eliminar/).click(); await aceptar(p); await aviso(p, 'Ejercicio eliminado'); ok(true, 'elimina ejercicios');

  await seccion(p, 'Crear test'); await nombre.fill('Prueba'); await boton(p, 'Publicar test').click(); await p.getByText('Elige al menos un ejercicio para').waitFor();
  await p.getByLabel('ID de sesión').fill('mi test'); await p.locator('.selector-fila').nth(0).click(); await p.locator('.selector-fila').nth(5).click(); await p.foto('test');
  await boton(p, 'Publicar test').click(); await aviso(p, 'MI-TEST'); ok(await p.locator('.sesion').count() === 3, 'publica un test');
  await seccion(p, 'Métricas'); await p.ancho('métricas'); ok(await p.locator('.tabla-datos tbody tr').count() === 8, 'métricas: solo la Sección 1');
  await p.getByRole('link', { name: 'Sección 2' }).click(); await p.getByRole('heading', { name: 'Métricas de la sección 2' }).waitFor(); ok(await p.locator('.tabla-datos tbody tr').count() === 7, 'métricas: solo la Sección 2');
  await p.getByRole('link', { name: 'Comparar secciones' }).click(); await p.getByRole('heading', { name: 'Todas mis secciones' }).waitFor(); await p.foto('comparar'); ok(await p.locator('.tabla-datos tbody tr').count() === 15, 'compara ambas secciones');
  await p.locator('.barra-fila').first().hover(); await p.locator('body > .globo').waitFor(); await p.foto('metricas');
  await boton(p, 'Nombre').click(); ok((await p.locator('.tabla-datos tbody th').first().innerText()).startsWith('Agustín'), 'ordena la tabla');
  await p.locator('.usuario-perfil').click(); await p.locator('.perfil').waitFor(); ok(await p.locator('.sesion').count() === 2, 'perfil: secciones a cargo');
  await nombre.fill('Sección 9'); await p.getByLabel('Horario').fill('Viernes, 10:00'); await p.getByLabel('Sala').fill('Sala 1'); await boton(p, 'Agregar sección').click(); await aviso(p, 'Sección agregada'); await p.getByRole('heading', { name: 'Sección 9' }).waitFor(); await p.foto('perfil');
  await boton(p, 'Eliminar Sección 9').click(); await aceptar(p); await aviso(p, 'Sección eliminada'); ok(true, 'agrega y elimina secciones');
  await seccion(p, 'Subir contenidos');
  await p.locator('#subir').setInputFiles([{ name: 'mi_apunte.txt', mimeType: 'text/plain', buffer: Buffer.from('hola ñandú') }, { name: 'programa.exe', mimeType: 'x/y', buffer: Buffer.from('x') }]);
  await p.getByText('no es compatible').waitFor(); await p.foto('contenidos'); await boton(p, 'Subir documento').click(); await aviso(p, 'Documento subido');
  await boton(p, 'Cerrar sesión').click(); await entrar(p, 'estudiante'); await boton(p, 'Ver mi apunte').click(); await p.getByText('hola ñandú').waitFor(); ok(true, 'el documento subido llega al estudiante'); await p.keyboard.press('Escape');
  await boton(p, 'Restablecer datos').click(); await aceptar(p); await aviso(p, 'restablecidos'); await p.waitForTimeout(300); ok(await p.locator('.documento').count() === 6, 'restablece los datos');
}

async function animaciones() {
  const p = await nueva('animacion'); await p.goto(URL_APP); await p.locator('.login').waitFor();
  const y = () => p.locator('.capa-cerca').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m42);
  const a = await y(); await p.waitForTimeout(500); ok(await y() < a, 'los logos del fondo se mueven');
  await boton(p, 'Pausar el fondo').click(); await p.locator('.capa-cerca').evaluate((e) => e.getAnimations()[0].ready); const q = await y(); await p.waitForTimeout(400); ok(await y() === q, 'el fondo se puede pausar');
  await boton(p, 'Para profesores').click(); ok(await p.getByRole('radio', { name: 'Profesor' }).isChecked(), 'la barra del login elige el rol');
  for (const [rol, rutas] of [['estudiante', ['biblioteca', 'ejercicios', 'ejercicios/ej-07', 'ejercicios/ej-12', 'metricas', 'test', 'ranking', 'perfil']], ['profesor', ['crear', 'banco', 'test', 'metricas', 'contenidos', 'perfil']]]) {
    await entrar(p, rol); const quietos = new Set();
    for (const r of rutas) {
      await abrir(p, `${rol}/${r}`, 'main'); await p.waitForTimeout(250);
      for (const c of await p.evaluate(() => [...document.querySelectorAll('button, a.boton, .pestanas a')].filter((b) => getComputedStyle(b).transitionDuration.split(', ').every((d) => d === '0s')).map((b) => `${b.className || b.parentElement.tagName}`))) quietos.add(c);
    }
    ok(!quietos.size, `${rol}: todos los botones tienen animación ${[...quietos]}`);
    await boton(p, 'Cerrar sesión').click(); await p.locator('.login').waitFor();
  }
  await p.emulateMedia({ reducedMotion: 'reduce' }); ok(await p.locator('.capa-cerca').evaluate((e) => getComputedStyle(e).animationName) === 'none', 'respeta «reducir movimiento»');
}

async function oscuro() {
  const p = await nueva('oscuro'); await p.goto(URL_APP); await p.locator('.login').waitFor();
  await boton(p, 'Modo oscuro').click(); await p.reload(); await p.locator('.login').waitFor();
  ok(await p.evaluate(() => document.documentElement.dataset.tema) === 'oscuro', 'el modo oscuro se recuerda'); await p.waitForTimeout(300); await p.foto('login');
  // Contraste WCAG de cada texto con el primer fondo opaco que tiene detrás
  const revisar = (modo, r) => p.evaluate(async () => {
    await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
    await Promise.allSettled(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished));
    const n = (c) => c.match(/[\d.]+/g).map(Number); const l = (c) => { const [a, b, d] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a + 0.7152 * b + 0.0722 * d; };
    const malos = new Set(); const w = document.createTreeWalker(document.querySelector('#app'), NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const e = w.currentNode.parentElement; if (!w.currentNode.data.trim() || !e.getClientRects().length || e.closest('.boton, .solo-lector, .editor-area, .inactiva, :disabled, option, [aria-hidden]')) continue;
      let f = e; while (f && (n(getComputedStyle(f).backgroundColor)[3] ?? 1) < 1) f = f.parentElement;
      const a = l(n(getComputedStyle(e).color)); const b = l(n(getComputedStyle(f ?? document.body).backgroundColor)); const c = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (c < 4.5) malos.add(`${e.className || e.tagName} ${c.toFixed(1)}`);
    }
    return [...malos];
  }).then((m) => ok(!m.length, `${modo} ${r}: contraste de texto ${m}`));
  for (const [rol, rutas] of [['estudiante', ['ejercicios', 'ejercicios/ej-02', 'ejercicios/ej-07', 'metricas', 'ranking', 'perfil']], ['profesor', ['crear', 'banco', 'metricas', 'perfil']]]) {
    await entrar(p, rol);
    for (const r of rutas) {
      await p.evaluate(() => { document.documentElement.dataset.tema = 'oscuro'; }); await abrir(p, `${rol}/${r}`, 'main'); await p.waitForTimeout(400); await p.foto(`${rol}-${r.replace('/', '-')}`); await revisar('oscuro', r);
      await p.evaluate(() => { document.documentElement.dataset.tema = 'claro'; }); await p.waitForTimeout(400); await revisar('claro', r);
    }
    await boton(p, 'Cerrar sesión').click(); await p.locator('.login').waitFor();
  }
}

async function movil() {
  const p = await nueva('movil', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await p.goto(URL_APP); await p.locator('.login').waitFor(); await p.foto('login'); await p.ancho('login');
  for (const [rol, tabs] of [['estudiante', ['Biblioteca', 'Ejercicios', 'Mis métricas', 'Unirse a test', 'Ranking']], ['profesor', ['Crear ejercicios', 'Banco de ejercicios', 'Crear test', 'Métricas', 'Subir contenidos']]]) {
    await entrar(p, rol); ok(await p.locator('.cabecera').evaluate((e) => e.offsetHeight < 115), `movil ${rol}: cabecera en dos filas`);
    for (const t of tabs) { await seccion(p, t); await p.ancho(t); await p.foto(t.replaceAll(' ', '-'), false); }
    await p.locator('.usuario-perfil').click(); await p.locator('.perfil').waitFor(); await p.ancho(`perfil ${rol}`); await p.foto(`perfil-${rol}`);
    if (rol === 'estudiante') for (const i of ['07', '08', '09']) { await abrir(p, `estudiante/ejercicios/ej-${i}`, '.trabajo'); await p.waitForTimeout(250); await p.ancho(`ejercicio ${i}`); await p.foto(`ej-${i}`); }
    await boton(p, 'Cerrar sesión').click(); await p.locator('.login').waitFor();
  }
}

await Promise.all([accesos, estudiante, profesor, animaciones, oscuro, movil].map((f) => f().catch((e) => ok(false, `${f.name}: ${e.message.slice(0, 400)}`))));
await navegador.close();
console.log(fallos ? `\n${fallos} fallas` : '\nTodo correcto');
process.exit(fallos ? 1 : 0);

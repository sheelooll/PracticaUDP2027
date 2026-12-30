import { h } from '../../core/dom.js';
import { aviso, confirmar } from '../../core/ui.js';
import { plural } from '../../core/formato.js';
import { CONSTRUCCIONES, verificarArrastre, verificarCodigo } from '../../core/verificador.js';
import { TIPOS, DIFICULTADES } from '../../services/ejercicioService.js';
import { registrarIntento } from '../../services/estudianteService.js';
import { retroalimentar } from '../../services/iaService.js';
import { crearEditor } from '../../components/editor.js';
import { crearArrastre } from '../../components/arrastre.js';

const ARCHIVO = { arrastre: 'completar.py', 'desde-cero': 'solucion.py' };

/**
 * Área de trabajo: enunciado, IDE con consola simulada y panel del Modelo de IA #2.
 * En un test, `alGuardar(logro)` registra la respuesta y se ocultan pistas y referencias.
 */
export function espacioDeTrabajo({ ejercicio: e, sesion, volver, alGuardar }) {
  const enTest = Boolean(alGuardar);
  const claveBorrador = `codequest:borrador:${sesion.id}:${enTest ? `${location.hash}:` : ''}${e.id}`;
  let borrador = null;
  try { borrador = JSON.parse(sessionStorage.getItem(claveBorrador)); } catch { /* borrador dañado: se ignora */ }
  const guardarBorrador = (v) => sessionStorage.setItem(claveBorrador, JSON.stringify(v));
  let inicio = Date.now();

  const c = e.contenido;
  const area = h('div', { class: 'ide-area' });
  let entrada;
  function montar(valor) {
    entrada = {
      arrastre: () => crearArrastre({ contenido: c, valores: valor, onCambio: guardarBorrador }),
      'desde-cero': () => crearEditor({ valor: valor ?? `${c.inicial}\n`, etiqueta: 'Editor de código Python', minLineas: 14, onCambio: guardarBorrador }),
    }[e.tipo]();
    area.replaceChildren(entrada.el);
  }
  montar(borrador);

  const consola = h('div', { class: 'consola-texto', role: 'log', 'aria-label': 'Consola', tabindex: 0 });
  const escribir = (texto, clase = '') => { consola.append(h('p', { class: clase }, texto)); consola.scrollTop = consola.scrollHeight; };
  const limpiar = () => { consola.replaceChildren(); };
  escribir('Consola simulada: revisa tu respuesta, pero todavía no ejecuta Python.', 'tenue');

  const textoIA = h('div', { class: 'ia-mensajes', 'aria-live': 'polite' }, h('p', {}, enTest ? 'Durante un test no hay pistas.' : 'Cuando revises tu respuesta, aquí verás comentarios para mejorarla.'));
  const boton = h('button', { type: 'button', class: 'boton boton-principal', onclick: revisar }, enTest ? 'Guardar respuesta' : 'Revisar');
  area.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); if (!boton.disabled) revisar(); } });

  function evaluar(respuesta) {
    if (e.tipo === 'arrastre') return verificarArrastre(respuesta, c);
    return verificarCodigo(respuesta, c);
  }
  function incompleta(respuesta) {
    if (e.tipo === 'arrastre' && respuesta.includes(null)) return `Faltan ${plural(respuesta.filter((x) => x === null).length, 'espacio', 'espacios')} por completar.`;
    if (e.tipo === 'desde-cero' && !respuesta.trim()) return 'Escribe tu solución antes de revisar.';
    return null;
  }

  async function revisar() {
    const respuesta = entrada.valor;
    limpiar();
    escribir(`>>> revisar ${ARCHIVO[e.tipo]}`, 'tenue');
    const falta = incompleta(respuesta);
    if (falta && !enTest) { escribir(falta, 'alerta'); return; }
    boton.disabled = true;
    try {
      const r = evaluar(respuesta);
      if (enTest) {
        await alGuardar(r.logro);
        if (falta) escribir(falta, 'alerta');
        for (const x of r.errores ?? []) escribir(`Línea ${x.linea}: ${x.mensaje}`, 'fallo');
        escribir('Respuesta guardada. Puedes cambiarla hasta que entregues el test.', 'exito');
        return;
      }
      informar(r);
      const segundos = Math.max(1, Math.round((Date.now() - inicio) / 1000));
      inicio = Date.now();
      const registro = await registrarIntento({ estudianteId: sesion.id, ejercicio: e, segundos, correcto: r.correcto });
      if (r.correcto) escribir(registro.yaResuelto ? 'Ya lo habías resuelto: tu Elo no cambia.' : `Ejercicio resuelto. Elo ${registro.variacion >= 0 ? '+' : ''}${registro.variacion}, ahora tienes ${registro.elo}.`, 'exito');
      const ia = await retroalimentar({ ejercicio: e, respuesta, resultado: r });
      textoIA.replaceChildren(...ia.mensajes.map((m) => h('p', {}, m)));
    } catch (err) { escribir(err.message, 'fallo'); } finally { boton.disabled = false; }
  }

  function informar(r) {
    if (e.tipo === 'desde-cero') {
      for (const x of r.errores) escribir(`Línea ${x.linea}: ${x.mensaje}`, 'fallo');
      if (r.errores.length) entrada.marcar(r.errores[0].linea);
      for (const f of r.faltan) escribir(`Falta usar ${CONSTRUCCIONES[f].nombre}`, 'alerta');
      if (!r.correcto) return;
      escribir('Sintaxis y estructura correctas. Salida que debería mostrar tu programa:', 'exito');
    } else {
      entrada.marcar(r.aciertos);
      const bien = r.aciertos.filter(Boolean).length;
      escribir(`${bien} de ${plural(r.aciertos.length, 'espacio correcto', 'espacios correctos')}`, r.correcto ? 'exito' : 'alerta');
      if (!r.correcto) return;
      if (c.salidaEsperada) escribir('Salida del programa:', 'tenue');
    }
    if (c.salidaEsperada) escribir(c.salidaEsperada, 'salida');
  }

  async function reiniciar() {
    if (!(await confirmar('Empezar de nuevo', 'Se borrará lo que has escrito en este ejercicio.', 'Empezar de nuevo'))) return;
    sessionStorage.removeItem(claveBorrador);
    montar(null);
    limpiar();
    aviso('Ejercicio reiniciado', 'info');
  }

  return h('div', { class: 'trabajo' },
    h('a', { class: 'volver', href: volver.href }, volver.texto),
    h('header', { class: 'trabajo-cabecera' }, h('h1', {}, e.nombre), h('p', { class: 'datos' }, h('span', { class: `tipo-marca tipo-${e.tipo}` }, TIPOS[e.tipo].nombre), h('span', {}, `Dificultad ${DIFICULTADES[e.dificultad].toLowerCase()}`))),
    h('p', { class: 'enunciado' }, e.enunciado),
    h('div', { class: 'trabajo-paneles' },
      h('section', { class: 'ide', 'aria-label': 'Entorno de desarrollo' },
        h('div', { class: 'ide-barra' }, h('span', { class: 'ide-archivo' }, ARCHIVO[e.tipo]), h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton-enlace', onclick: reiniciar }, 'Empezar de nuevo'), boton)),
        area,
        h('div', { class: 'consola' }, h('div', { class: 'consola-barra' }, h('h2', {}, 'Consola'), h('button', { type: 'button', class: 'boton-enlace', onclick: limpiar }, 'Limpiar')), consola)),
      h('aside', { class: 'ia' }, h('h2', {}, 'Modelo de IA #2'), h('p', { class: 'ia-estado' }, 'Sin conectar'),
        !enTest && h('p', { class: 'ayuda' }, 'Por ahora las pistas salen de reglas fijas. Aquí llegará la retroalimentación personalizada.'), textoIA,
        !enTest && c.casos?.length > 0 && h('div', {}, h('h3', {}, 'Casos de prueba'), h('ul', { class: 'casos' }, c.casos.map((x) => h('li', {}, h('code', {}, x.entrada), ' devuelve ', h('code', {}, x.salida))))))));
}

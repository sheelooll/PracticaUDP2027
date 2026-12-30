import { h, campo } from '../../core/dom.js';
import { aviso, confirmar, encabezado, vacio } from '../../core/ui.js';
import { enlace, ir } from '../../core/router.js';
import { fecha, nota, plural } from '../../core/formato.js';
import { TIPOS } from '../../services/ejercicioService.js';
import { entregarTest, guardarRespuesta, misSesiones, sesionDeTest, unirse as entrarATest } from '../../services/testService.js';
import { espacioDeTrabajo } from './trabajo.js';

export async function unirse({ sesion, params: [testId, ejercicioId], recargar }) {
  if (testId) {
    const datos = await sesionDeTest(testId, sesion.id);
    if (!datos) { aviso('Primero únete al test con su ID y su clave.', 'error'); ir('estudiante', 'test'); return h('div'); }
    const ejercicio = datos.ejercicios.find((e) => e.id === ejercicioId);
    if (ejercicio && !datos.entrega.nota) {
      return espacioDeTrabajo({
        ejercicio, sesion, volver: { texto: `Volver a ${datos.test.nombre}`, href: enlace('estudiante', 'test', testId) },
        alGuardar: (logro) => guardarRespuesta(testId, sesion.id, ejercicio.id, logro),
      });
    }
    return detalle(datos, sesion, recargar);
  }

  const id = h('input', { required: true, class: 'mono', autocomplete: 'off', autocapitalize: 'characters', placeholder: 'PY-CONTROL-3' });
  const clave = h('input', { required: true, class: 'mono', autocomplete: 'off', autocapitalize: 'off' });
  const error = h('p', { class: 'error', role: 'alert' });
  const sesiones = await misSesiones(sesion.id);
  return [
    encabezado('Unirse a test', 'Tu profesor o profesora te entrega el ID y la clave.'),
    h('div', { class: 'dos-columnas' },
      h('form', {
        class: 'formulario formulario-corto',
        onsubmit: async (e) => {
          e.preventDefault();
          error.textContent = '';
          try { const t = await entrarATest(id.value, clave.value, sesion.id); ir('estudiante', 'test', t.id); } catch (err) { error.textContent = err.message; }
        },
      }, campo('ID', id), campo('Clave', clave), error, h('button', { class: 'boton boton-principal' }, 'Unirse')),
      h('section', { class: 'sesiones' }, h('h2', {}, 'Tus tests'), sesiones.length
        ? sesiones.map((s) => h('article', { class: 'sesion sesion-fila' },
          h('div', {}, h('h3', {}, s.nombreTest), h('p', { class: 'ayuda' }, s.nota ? `Entregado el ${fecha(s.entregado)}` : `Te uniste el ${fecha(s.unido)}`)),
          s.nota ? h('p', { class: 'nota-grande' }, nota(s.nota)) : h('a', { class: 'boton', href: enlace('estudiante', 'test', s.testId) }, 'Continuar')))
        : vacio('Aún no te unes a ningún test', 'Cuando entres a uno, quedará aquí para retomarlo.'))),
  ];
}

function detalle({ test, entrega, ejercicios }, sesion, recargar) {
  const respondidos = ejercicios.filter((e) => e.id in entrega.resultados).length;
  const pendientes = ejercicios.length - respondidos;
  async function entregar() {
    const texto = pendientes ? `Te ${pendientes === 1 ? 'queda' : 'quedan'} ${plural(pendientes, 'ejercicio', 'ejercicios')} sin responder y ${pendientes === 1 ? 'contará' : 'contarán'} con puntaje cero.` : 'Respondiste todos los ejercicios.';
    if (!(await confirmar('Entregar test', `${texto} Después de entregar no podrás hacer cambios.`, 'Entregar test'))) return;
    try { const r = await entregarTest(test.id, sesion.id); aviso(`Test entregado. Tu nota es ${nota(r.nota)}`); recargar(); } catch (e) { aviso(e.message, 'error'); }
  }
  return [
    h('a', { class: 'volver', href: enlace('estudiante', 'test') }, 'Volver a tus tests'),
    encabezado(test.nombre, entrega.nota ? `Entregado el ${fecha(entrega.entregado)}.` : `Respondiste ${respondidos} de ${plural(ejercicios.length, 'ejercicio', 'ejercicios')}.`),
    entrega.nota && h('div', { class: 'resultado' }, h('p', { class: 'nota-grande' }, nota(entrega.nota)), h('p', {}, 'Nota provisional con 60 % de exigencia. Se calcula con la revisión simulada; en la versión final la confirmarán el backend y el Modelo de IA #2.')),
    h('ul', { class: 'ejercicios-lista' }, ejercicios.map((e) => h('li', {},
      h('div', {}, h('h3', {}, e.nombre), h('p', {}, e.enunciado), h('p', { class: 'datos' }, h('span', { class: `tipo-marca tipo-${e.tipo}` }, TIPOS[e.tipo].nombre),
        entrega.nota ? h('span', {}, `Logro ${Math.round((entrega.resultados[e.id] ?? 0) * 100)} %`) : e.id in entrega.resultados && h('span', { class: 'resuelto' }, '✓ Respondido'))),
      !entrega.nota && h('a', { class: 'boton', href: enlace('estudiante', 'test', test.id, e.id), 'aria-label': `Resolver ${e.nombre}` }, 'Resolver')))),
    !entrega.nota && h('button', { type: 'button', class: 'boton boton-principal', onclick: entregar }, 'Entregar test'),
  ];
}

import { h } from '../../core/dom.js';
import { aviso, encabezado, vacio } from '../../core/ui.js';
import { enlace, ir } from '../../core/router.js';
import { plural, sinTildes } from '../../core/formato.js';
import { TIPOS, DIFICULTADES, listarCatalogo, listarOntologia, obtenerEjercicio } from '../../services/ejercicioService.js';
import { resueltosPor } from '../../services/estudianteService.js';
import { crearArbol } from '../../components/ontologia.js';
import { espacioDeTrabajo } from './trabajo.js';
import { leccion } from './leccion.js';

const accion = (e) => (e.tipo === 'explicacion' ? 'Estudiar' : 'Resolver');
const filtro = { tema: null, subtema: null, tipo: '' };

export async function ejercicios({ sesion, params: [id] }) {
  if (id) {
    const ejercicio = await obtenerEjercicio(id);
    if (!ejercicio || ejercicio.uso !== 'clase') { aviso('Ese ejercicio no está en el catálogo.', 'error'); ir('estudiante', 'ejercicios'); return h('div'); }
    const abrir = ejercicio.tipo === 'explicacion' ? leccion : espacioDeTrabajo;
    return abrir({ ejercicio, sesion, volver: { texto: 'Volver a ejercicios', href: enlace('estudiante', 'ejercicios') } });
  }
  const [catalogo, ontologia, resueltos] = await Promise.all([listarCatalogo(), listarOntologia(), resueltosPor(sesion.id)]);
  const zona = h('div', { 'aria-live': 'polite' });
  let texto = '';
  const nombreTema = (id) => ontologia.find((t) => t.id === id)?.nombre ?? '';
  const visibles = () => catalogo.filter((e) => (!filtro.tipo || e.tipo === filtro.tipo)
    && (!texto || sinTildes(`${e.nombre} ${e.enunciado} ${nombreTema(e.tema)} ${e.subtema}`).includes(texto)));
  const temas = crearArbol({
    ontologia, conTodos: true,
    conteo: (t, s) => visibles().filter((e) => deTema(e, t, s)).length,
    onBuscar: (t) => { texto = t; Object.assign(filtro, { tema: null, subtema: null }); pintar(); },
    onElegir: (t, s) => { filtro.tema = t; filtro.subtema = s; pintar(); },
  });
  const lateral = h('div', { class: 'lateral' }, h('h2', {}, 'Temas'), temas.el);
  const deTema = (e, t, s) => (!t || e.tema === t) && (!s || e.subtema === s);

  const tipos = h('fieldset', { class: 'pestanas-tipo' }, h('legend', { class: 'solo-lector' }, 'Tipo de ejercicio'),
    [['', 'Todos'], ...Object.entries(TIPOS).map(([k, t]) => [k, t.nombre])].map(([valor, texto]) => h('label', {},
      h('input', { type: 'radio', name: 'filtro-tipo', value: valor, checked: filtro.tipo === valor, onchange: () => { filtro.tipo = valor; pintar(); } }), h('span', {}, texto))));

  function pintar() {
    temas.pintar({ tema: filtro.tema, subtema: filtro.subtema });
    const lista = visibles().filter((e) => deTema(e, filtro.tema, filtro.subtema));
    const grupos = ontologia.map((t) => [t, lista.filter((e) => e.tema === t.id)]).filter(([, xs]) => xs.length);
    zona.replaceChildren(...(grupos.length ? grupos.map(([t, xs]) => h('section', { class: 'grupo' },
      h('h2', {}, t.nombre), h('p', { class: 'ayuda' }, t.descripcion),
      h('ul', { class: 'ejercicios-lista' }, xs.map((e) => h('li', {},
        h('div', {}, h('h3', {}, e.nombre), h('p', {}, e.enunciado),
          h('p', { class: 'datos' }, h('span', { class: `tipo-marca tipo-${e.tipo}` }, TIPOS[e.tipo].nombre), h('span', {}, `Dificultad ${DIFICULTADES[e.dificultad].toLowerCase()}`), resueltos.has(e.id) && h('span', { class: 'resuelto' }, e.tipo === 'explicacion' ? '✓ Estudiado' : '✓ Resuelto'))),
        h('a', { class: resueltos.has(e.id) ? 'boton' : 'boton boton-principal', href: enlace('estudiante', 'ejercicios', e.id), 'aria-label': `${accion(e)} ${e.nombre}` }, accion(e)))))))
      : [vacio('Todavía no hay ejercicios aquí', 'Prueba con otra búsqueda, otro tema u otro tipo.', h('button', { type: 'button', class: 'boton', onclick: () => { Object.assign(filtro, { tema: null, subtema: null, tipo: '' }); tipos.querySelector('input').checked = true; const b = lateral.querySelector('input'); b.value = ''; b.dispatchEvent(new Event('input')); } }, 'Ver todos'))]));
  }
  pintar();
  const hechos = catalogo.filter((e) => resueltos.has(e.id)).length;
  return [encabezado('Ejercicios', `Has resuelto ${hechos} de ${plural(catalogo.length, 'ejercicio', 'ejercicios')}.`), h('div', { class: 'con-lateral' }, lateral, h('div', {}, tipos, zona))];
}

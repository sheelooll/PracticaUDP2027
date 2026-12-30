import { h, campo, opciones } from '../../core/dom.js';
import { aviso, confirmar, encabezado, vacio } from '../../core/ui.js';
import { enlace } from '../../core/router.js';
import { fecha, plural, sinTildes } from '../../core/formato.js';
import { TIPOS, USOS, listarEjercicios, listarOntologia, eliminarEjercicio } from '../../services/ejercicioService.js';
import { vistaPrevia } from './crear.js';

const ORDENES = {
  reciente: (a, b) => b.fecha.localeCompare(a.fecha),
  antiguo: (a, b) => a.fecha.localeCompare(b.fecha),
  nombre: (a, b) => a.nombre.localeCompare(b.nombre),
  tema: (a, b) => a.tema.localeCompare(b.tema) || a.nombre.localeCompare(b.nombre),
};

export async function banco() {
  let ejercicios = await listarEjercicios();
  const ontologia = await listarOntologia();
  const temaDe = (id) => ontologia.find((t) => t.id === id)?.nombre ?? id;

  const buscar = h('input', { type: 'search', placeholder: 'Nombre del ejercicio' });
  const tema = h('select', {}, opciones([['', 'Todos'], ...ontologia.map((t) => [t.id, t.nombre])]));
  const uso = h('select', {}, opciones([['', 'Todos'], ...Object.entries(USOS)]));
  const desde = h('input', { type: 'date' });
  const orden = h('select', {}, opciones([['reciente', 'Más recientes'], ['antiguo', 'Más antiguos'], ['nombre', 'Nombre'], ['tema', 'Tema']]));
  const zona = h('div', { 'aria-live': 'polite' });
  const filtros = [buscar, tema, uso, desde, orden];
  filtros.forEach((f) => f.addEventListener('input', pintar));

  async function borrar(e) {
    if (!(await confirmar('Eliminar ejercicio', `«${e.nombre}» se quitará del banco y del catálogo. No se puede deshacer.`, 'Eliminar ejercicio'))) return;
    try {
      await eliminarEjercicio(e.id);
      ejercicios = ejercicios.filter((x) => x.id !== e.id);
      aviso('Ejercicio eliminado');
      pintar();
    } catch (err) { aviso(err.message, 'error'); }
  }
  function pintar() {
    const q = sinTildes(buscar.value.trim());
    const lista = ejercicios.filter((e) => sinTildes(e.nombre).includes(q) && (!tema.value || e.tema === tema.value) && (!uso.value || e.uso === uso.value) && (!desde.value || e.fecha >= desde.value)).sort(ORDENES[orden.value]);
    zona.replaceChildren(h('p', { class: 'recuento' }, plural(lista.length, 'ejercicio', 'ejercicios')), lista.length
      ? h('div', { class: 'tabla-marco' }, h('table', { class: 'tabla-apilable' },
        h('thead', {}, h('tr', {}, ['Nombre', 'Tema', 'Tipo', 'Uso', 'Creado', ''].map((c) => h('th', { scope: 'col' }, c || h('span', { class: 'solo-lector' }, 'Acciones'))))),
        h('tbody', {}, lista.map((e) => h('tr', {},
          h('td', { 'data-col': 'Nombre' }, h('strong', {}, e.nombre)),
          h('td', { 'data-col': 'Tema' }, temaDe(e.tema)),
          h('td', { 'data-col': 'Tipo' }, TIPOS[e.tipo].nombre),
          h('td', { 'data-col': 'Uso' }, h('span', { class: `uso uso-${e.uso}` }, USOS[e.uso])),
          h('td', { 'data-col': 'Creado', class: 'nowrap' }, fecha(e.fecha)),
          h('td', { class: 'der' }, h('div', { class: 'acciones-fila' },
            h('button', { type: 'button', class: 'boton-enlace', 'aria-label': `Ver ${e.nombre}`, onclick: () => vistaPrevia(e) }, 'Ver'),
            h('a', { class: 'boton-enlace', href: enlace('profesor', 'crear', e.id), 'aria-label': `Editar ${e.nombre}` }, 'Editar'),
            h('button', { type: 'button', class: 'boton-enlace peligro', 'aria-label': `Eliminar ${e.nombre}`, onclick: () => borrar(e) }, 'Eliminar'))))))))
      : vacio('Ningún ejercicio coincide', 'Prueba con otro nombre o quita los filtros.', h('button', { type: 'button', class: 'boton', onclick: () => { filtros.forEach((f) => { f.value = f === orden ? 'reciente' : ''; }); pintar(); } }, 'Quitar filtros')));
  }
  pintar();
  return [
    encabezado('Banco de ejercicios', 'Todo lo que has creado, listo para reutilizar en clases y tests.', h('a', { class: 'boton boton-principal', href: enlace('profesor', 'crear') }, 'Crear ejercicio')),
    h('div', { class: 'filtros' }, campo('Buscar', buscar), campo('Tema', tema), campo('Uso', uso), campo('Creado desde', desde), campo('Ordenar por', orden)), zona];
}

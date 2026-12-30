import { h } from '../core/dom.js';
import { sinTildes } from '../core/formato.js';

/**
 * Árbol de temas de Python con buscador y guías de sangría.
 * - `conteo(temaId, subtema)`: cantidad de ejercicios junto a cada tema.
 * - `onBuscar(texto)`: avisa el texto normalizado; con `conteo`, un tema con
 *   ejercicios que coinciden también se muestra aunque su nombre no coincida.
 */
export function crearArbol({ ontologia, onElegir, onBuscar, conteo, conTodos = false }) {
  let actual = { tema: null, subtema: null };
  let texto = '';
  const buscar = h('input', { type: 'search', class: 'arbol-buscar', placeholder: 'Buscar tema', 'aria-label': 'Buscar en los temas de Python' });
  const lista = h('ul', {});
  const contiene = (t) => sinTildes(t).includes(texto);

  const boton = (nombre, activo, n, accion) => h('button', {
    type: 'button', class: 'tema', 'aria-current': activo ? 'true' : null, onclick: accion,
  }, h('span', {}, nombre), n !== undefined && h('span', { class: 'conteo' }, String(n)));

  function pintar(seleccion = actual) {
    actual = seleccion;
    const { tema, subtema } = actual;
    const nodos = ontologia.map((t) => {
      const propio = contiene(t.nombre) || contiene(t.descripcion);
      const subtemas = t.subtemas.filter((s) => propio || contiene(s) || conteo?.(t.id, s) > 0);
      if (texto && !propio && !subtemas.length) return null;
      const abierto = tema === t.id || texto;
      return h('li', {}, boton(t.nombre, tema === t.id && !subtema, conteo?.(t.id), () => onElegir(t.id, null)),
        abierto && h('ul', {}, subtemas.map((s) => h('li', {}, boton(s, tema === t.id && subtema === s, conteo?.(t.id, s), () => onElegir(t.id, s))))));
    }).filter(Boolean);
    lista.replaceChildren(
      ...(conTodos ? [h('li', {}, boton('Todos los temas', !tema, conteo?.(), () => onElegir(null, null)))] : []),
      ...(nodos.length ? nodos : [h('li', { class: 'ayuda arbol-vacio' }, 'Ningún tema coincide. Prueba con «listas» o «while».')]));
  }
  buscar.addEventListener('input', () => { texto = sinTildes(buscar.value.trim()); onBuscar?.(texto); pintar(); });

  return { el: h('nav', { class: 'arbol', 'aria-label': 'Temas de Python' }, buscar, lista), pintar };
}

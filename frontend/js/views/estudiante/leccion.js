import { h } from '../../core/dom.js';
import { aviso } from '../../core/ui.js';
import { TIPOS, DIFICULTADES } from '../../services/ejercicioService.js';
import { registrarIntento, resueltosPor } from '../../services/estudianteService.js';
import { crearExplicacion } from '../../components/explicacion.js';

/** Código explicado: el estudiante lo lee completo o lo recorre línea a línea. */
export async function leccion({ ejercicio: e, sesion, volver }) {
  const inicio = Date.now();
  const total = e.contenido.lineas.length;
  let actual = 0;
  let estudiado = (await resueltosPor(sesion.id)).has(e.id);

  const codigo = crearExplicacion({ contenido: e.contenido, onElegir: ir });
  const posicion = h('span', { class: 'tenue', 'aria-live': 'polite' });
  const anterior = h('button', { type: 'button', class: 'boton', onclick: () => ir(actual - 1) }, 'Anterior');
  const siguiente = h('button', { type: 'button', class: 'boton', onclick: () => ir(actual + 1) }, 'Siguiente');
  const marcar = h('button', { type: 'button', class: 'boton boton-principal', onclick: completar });

  function ir(i) {
    actual = Math.min(total - 1, Math.max(0, i));
    codigo.enfocar(actual);
    posicion.textContent = `Línea ${actual + 1} de ${total}`;
    // aria-disabled conserva el foco del teclado al llegar a un extremo
    anterior.setAttribute('aria-disabled', String(actual === 0));
    siguiente.setAttribute('aria-disabled', String(actual === total - 1));
  }
  const pintar = () => { marcar.textContent = estudiado ? 'Estudiado' : 'Marcar como estudiado'; marcar.hidden = false; marcar.setAttribute('aria-disabled', String(estudiado)); };
  async function completar() {
    if (estudiado) return;
    estudiado = true;
    pintar();
    try {
      await registrarIntento({ estudianteId: sesion.id, ejercicio: e, segundos: Math.max(1, Math.round((Date.now() - inicio) / 1000)), correcto: true });
      aviso('Marcado como estudiado');
    } catch (err) { estudiado = false; pintar(); aviso(err.message, 'error'); }
  }
  ir(0);
  pintar();

  return h('div', { class: 'trabajo' },
    h('a', { class: 'volver', href: volver.href }, volver.texto),
    h('header', { class: 'trabajo-cabecera' }, h('h1', {}, e.nombre), h('p', { class: 'datos' }, h('span', { class: `tipo-marca tipo-${e.tipo}` }, TIPOS[e.tipo].nombre), h('span', {}, `Dificultad ${DIFICULTADES[e.dificultad].toLowerCase()}`))),
    h('p', { class: 'enunciado' }, e.enunciado),
    h('div', { class: 'trabajo-paneles' },
      h('section', { class: 'ide', 'aria-label': 'Código explicado' },
        h('div', { class: 'ide-barra' }, h('span', { class: 'ide-archivo' }, 'explicado.py'), h('div', { class: 'acciones' }, posicion, anterior, siguiente)),
        codigo.el,
        e.contenido.salidaEsperada && h('div', { class: 'consola' }, h('div', { class: 'consola-barra' }, h('h2', {}, 'Salida del programa')), h('pre', { class: 'consola-texto consola-fija' }, e.contenido.salidaEsperada))),
      h('aside', { class: 'ia' }, h('h2', {}, 'Modelo de IA #2'), h('p', { class: 'ia-estado' }, 'Sin conectar'), h('p', {}, 'Aquí podrás preguntar por una línea y recibir otra explicación.'), marcar)));
}

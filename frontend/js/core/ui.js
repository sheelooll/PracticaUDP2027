import { h, idUnico } from './dom.js';

export function aviso(texto, tipo = 'ok') {
  const zona = document.getElementById('avisos');
  const el = h('div', { class: `aviso aviso-${tipo}` }, texto);
  zona.append(el);
  while (zona.children.length > 2) zona.firstElementChild.remove();
  setTimeout(() => el.remove(), 4500);
}

/** Abre un <dialog>. `contenido` recibe la función para cerrarlo. */
export function modal(titulo, contenido, { ancho } = {}) {
  const idTitulo = idUnico('modal');
  const dialogo = h('dialog', { class: `modal ${ancho ? 'modal-ancho' : ''}`, 'aria-labelledby': idTitulo });
  const cerrar = () => dialogo.close();
  dialogo.append(
    h('header', { class: 'modal-cabecera' },
      h('h2', { id: idTitulo }, titulo),
      h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Cerrar', onclick: cerrar }, '✕')),
    h('div', { class: 'modal-cuerpo' }, contenido(cerrar)),
  );
  dialogo.addEventListener('click', (e) => { if (e.target === dialogo) cerrar(); });
  dialogo.addEventListener('close', () => dialogo.remove());
  document.body.append(dialogo);
  dialogo.showModal();
  return dialogo;
}

export function confirmar(titulo, texto, accion) {
  return new Promise((resolver) => {
    let respuesta = false;
    const dialogo = modal(titulo, (cerrar) => [
      h('p', {}, texto),
      h('div', { class: 'acciones acciones-fin' },
        h('button', { type: 'button', class: 'boton', onclick: cerrar }, 'Cancelar'),
        h('button', { type: 'button', class: 'boton boton-peligro', onclick: () => { respuesta = true; cerrar(); } }, accion)),
    ]);
    dialogo.addEventListener('close', () => resolver(respuesta));
  });
}

export const vacio = (titulo, texto, ...acciones) =>
  h('div', { class: 'vacio' }, h('h3', {}, titulo), h('p', {}, texto), ...acciones);

export const encabezado = (titulo, texto, ...acciones) =>
  h('header', { class: 'encabezado' },
    h('div', {}, h('h1', {}, titulo), texto && h('p', {}, texto)),
    acciones.length > 0 && h('div', { class: 'acciones' }, acciones));

import { h } from './dom.js';

const CLAVE = 'codequest:tema';
const raiz = document.documentElement;
const oscuro = () => raiz.dataset.tema === 'oscuro';

/** index.html aplica el tema guardado antes de pintar, para evitar un destello. */
export function botonTema() {
  const icono = h('span', { class: 'tema-icono', 'aria-hidden': 'true' });
  const texto = h('span', { class: 'tema-texto' });
  const boton = h('button', {
    type: 'button', class: 'boton boton-tema',
    onclick: () => {
      raiz.dataset.tema = oscuro() ? 'claro' : 'oscuro';
      localStorage.setItem(CLAVE, raiz.dataset.tema);
      pintar();
    },
  }, icono, texto);
  function pintar() {
    texto.textContent = oscuro() ? 'Modo claro' : 'Modo oscuro';
    boton.setAttribute('aria-label', texto.textContent);
  }
  pintar();
  return boton;
}

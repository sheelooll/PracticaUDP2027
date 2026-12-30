import { h } from '../core/dom.js';
import { modal, aviso } from '../core/ui.js';
import { abrirDocumento, descargarDocumento } from '../services/documentoService.js';
import { bloqueCodigo } from './python.js';

export const descargar = (doc) => descargarDocumento(doc).catch((e) => aviso(e.message, 'error'));

export async function verDocumento(doc) {
  try {
    const { tipo, texto, blob } = await abrirDocumento(doc);
    let url;
    const dialogo = modal(doc.titulo, () => [
      tipo === 'pdf'
        ? h('iframe', { class: 'visor-pdf', title: doc.titulo, src: (url = URL.createObjectURL(blob)) })
        : doc.extension === 'py' ? bloqueCodigo(texto) : h('pre', { class: 'visor-texto', tabindex: 0 }, texto),
      h('div', { class: 'acciones acciones-fin' }, h('button', { type: 'button', class: 'boton', onclick: () => descargar(doc) }, 'Descargar')),
    ], { ancho: true });
    dialogo.addEventListener('close', () => url && URL.revokeObjectURL(url));
  } catch (e) { aviso(e.message, 'error'); }
}

export const insignia = (doc) => h('span', { class: `insignia insignia-${doc.extension}` }, doc.extension.toUpperCase());

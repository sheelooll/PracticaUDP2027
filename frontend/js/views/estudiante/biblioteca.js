import { h, campo, opciones } from '../../core/dom.js';
import { encabezado, vacio } from '../../core/ui.js';
import { fecha, sinTildes, tamano } from '../../core/formato.js';
import { listarOntologia } from '../../services/ejercicioService.js';
import { listarDocumentos, sePuedeVer } from '../../services/documentoService.js';
import { descargar, insignia, verDocumento } from '../../components/documentos.js';

export async function biblioteca() {
  const [docs, ontologia] = await Promise.all([listarDocumentos(), listarOntologia()]);
  const buscar = h('input', { type: 'search', placeholder: 'Título del documento' });
  const tema = h('select', {}, opciones([['', 'Todos'], ...ontologia.map((t) => [t.id, t.nombre])]));
  const zona = h('div', { 'aria-live': 'polite' });
  function pintar() {
    const q = sinTildes(buscar.value.trim());
    const lista = docs.filter((d) => sinTildes(d.titulo).includes(q) && (!tema.value || d.tema === tema.value));
    zona.replaceChildren(lista.length ? h('ul', { class: 'estante' }, lista.map((d) => h('li', { class: 'documento' }, insignia(d),
      h('h2', {}, d.titulo), h('p', {}, ontologia.find((t) => t.id === d.tema)?.nombre), h('p', { class: 'ayuda' }, `${tamano(d.bytes)}, ${fecha(d.fecha)}`),
      h('div', { class: 'acciones' },
        sePuedeVer(d) && h('button', { type: 'button', class: 'boton', 'aria-label': `Ver ${d.titulo}`, onclick: () => verDocumento(d) }, 'Ver'),
        h('button', { type: 'button', class: 'boton', 'aria-label': `Descargar ${d.titulo}`, onclick: () => descargar(d) }, 'Descargar')))))
      : vacio('No hay documentos aquí', docs.length ? 'Prueba con otro título o tema.' : 'Aparecerán cuando tu profesor o profesora suba material.'));
  }
  buscar.addEventListener('input', pintar);
  tema.addEventListener('input', pintar);
  pintar();
  return [encabezado('Biblioteca de recursos', 'Guías, apuntes y código del curso.'), h('div', { class: 'filtros' }, campo('Buscar', buscar), campo('Tema', tema)), zona];
}

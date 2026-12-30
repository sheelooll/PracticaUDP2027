import { h, campo, opciones } from '../../core/dom.js';
import { aviso, confirmar, encabezado, vacio } from '../../core/ui.js';
import { fecha, tamano } from '../../core/formato.js';
import { CONFIG } from '../../config.js';
import { listarOntologia } from '../../services/ejercicioService.js';
import { EXTENSIONES, eliminarDocumento, listarDocumentos, sePuedeVer, subirDocumento, validarArchivo } from '../../services/documentoService.js';
import { descargar, insignia, verDocumento } from '../../components/documentos.js';

export async function contenidos() {
  const ontologia = await listarOntologia();
  let pendientes = [];
  const lista = h('div', {});
  const cola = h('form', { class: 'cola', hidden: true });
  const error = h('p', { class: 'error', role: 'alert' });
  const entrada = h('input', { type: 'file', multiple: true, class: 'solo-lector', id: 'subir', accept: EXTENSIONES.map((e) => `.${e}`).join(','), onchange: () => { recibir(entrada.files); entrada.value = ''; } });
  const zona = h('label', { class: 'soltar', for: 'subir' }, h('strong', {}, 'Suelta archivos aquí o haz clic para elegirlos'), h('span', {}, `${EXTENSIONES.join(', ').toUpperCase()}, hasta ${CONFIG.MAX_ARCHIVO_MB} MB cada uno`));
  zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('activa'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('activa'));
  zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('activa'); recibir(e.dataTransfer.files); });

  function recibir(archivos) {
    const errores = [];
    for (const a of archivos) {
      const problema = validarArchivo(a);
      if (problema) errores.push(problema);
      else pendientes.push({ archivo: a, titulo: h('input', { required: true, value: a.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') }), tema: h('select', {}, opciones(ontologia.map((t) => [t.id, t.nombre]))) });
    }
    error.textContent = errores.join(' ');
    pintarCola();
  }
  function pintarCola() {
    cola.hidden = !pendientes.length;
    cola.replaceChildren(...pendientes.map((p) => h('div', { class: 'cola-fila' },
      h('p', { class: 'cola-archivo' }, p.archivo.name, h('small', {}, tamano(p.archivo.size))), campo('Título', p.titulo), campo('Tema', p.tema),
      h('button', { type: 'button', class: 'boton-enlace peligro', 'aria-label': `Quitar ${p.archivo.name}`, onclick: () => { pendientes = pendientes.filter((x) => x !== p); pintarCola(); } }, 'Quitar'))),
    h('button', { class: 'boton boton-principal' }, pendientes.length === 1 ? 'Subir documento' : `Subir ${pendientes.length} documentos`));
  }
  cola.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      let n = 0;
      while (pendientes.length) {
        const p = pendientes[0];
        await subirDocumento(p.archivo, { titulo: p.titulo.value.trim() || p.archivo.name, tema: p.tema.value });
        pendientes.shift();
        n++;
      }
      aviso(n === 1 ? 'Documento subido a la biblioteca' : `${n} documentos subidos a la biblioteca`);
    } catch (err) { error.textContent = `No se pudo guardar: ${err.message}`; }
    pintarCola();
    pintar();
  });

  async function pintar() {
    const docs = await listarDocumentos();
    lista.replaceChildren(docs.length ? h('ul', { class: 'documentos-lista' }, docs.map((d) => h('li', {}, insignia(d),
      h('div', {}, h('strong', {}, d.titulo), h('small', {}, `${ontologia.find((t) => t.id === d.tema)?.nombre}. ${tamano(d.bytes)}, subido el ${fecha(d.fecha)}`)),
      h('div', { class: 'acciones-fila' },
        sePuedeVer(d) && h('button', { type: 'button', class: 'boton-enlace', 'aria-label': `Ver ${d.titulo}`, onclick: () => verDocumento(d) }, 'Ver'),
        h('button', { type: 'button', class: 'boton-enlace', 'aria-label': `Descargar ${d.titulo}`, onclick: () => descargar(d) }, 'Descargar'),
        h('button', { type: 'button', class: 'boton-enlace peligro', 'aria-label': `Eliminar ${d.titulo}`, onclick: async () => {
          if (!(await confirmar('Eliminar documento', `«${d.titulo}» dejará de estar en la biblioteca de los estudiantes.`, 'Eliminar documento'))) return;
          await eliminarDocumento(d);
          aviso('Documento eliminado');
          pintar();
        } }, 'Eliminar'))))) : vacio('No hay documentos', 'Sube el primero para que aparezca en la biblioteca de tus estudiantes.'));
  }
  await pintar();
  return [encabezado('Subir contenidos', 'El material queda en la biblioteca de los estudiantes y sirve como documento base al crear ejercicios.'),
    entrada, zona, error, cola, h('h2', {}, 'En la biblioteca'), lista];
}

import { repo, nuevoId, esMock } from '../core/repositorio.js';
import { CONFIG } from '../config.js';
import { hoy } from '../core/formato.js';
import { guardarArchivo, leerArchivo, borrarArchivo } from '../core/archivos.js';

export const EXTENSIONES = ['pdf', 'docx', 'pptx', 'txt', 'md', 'py'];
const TEXTO = ['txt', 'md', 'py'];
export const extensionDe = (nombre) => nombre.split('.').pop().toLowerCase();
export const sePuedeVer = (doc) => doc.extension === 'pdf' || TEXTO.includes(doc.extension);

export const listarDocumentos = async () =>
  (await repo.listar('documentos')).sort((a, b) => b.fecha.localeCompare(a.fecha));

export function validarArchivo(archivo) {
  if (!EXTENSIONES.includes(extensionDe(archivo.name))) return `«${archivo.name}» no es compatible. Usa ${EXTENSIONES.join(', ').toUpperCase()}.`;
  if (archivo.size > CONFIG.MAX_ARCHIVO_MB * 1024 ** 2) return `«${archivo.name}» supera los ${CONFIG.MAX_ARCHIVO_MB} MB.`;
  if (archivo.size === 0) return `«${archivo.name}» está vacío.`;
  return null;
}

export async function subirDocumento(archivo, { titulo, tema }) {
  const id = nuevoId('doc');
  if (esMock) await guardarArchivo(id, archivo);
  else {
    const form = new FormData();
    form.append('archivo', archivo);
    const r = await fetch(`${CONFIG.API_BASE}/documentos/${id}/archivo`, { method: 'POST', body: form, credentials: 'include' });
    if (!r.ok) throw new Error('No se pudo subir el archivo.');
  }
  return repo.guardar('documentos', {
    id, titulo, tema, archivo: archivo.name, extension: extensionDe(archivo.name),
    bytes: archivo.size, fecha: hoy(), url: esMock ? null : `${CONFIG.API_BASE}/documentos/${id}/archivo`,
  });
}

export async function eliminarDocumento(doc) {
  if (esMock && !doc.url) await borrarArchivo(doc.id);
  await repo.eliminar('documentos', doc.id);
}

/** Contenido con un tipo seguro: nunca se abre como HTML. */
export async function abrirDocumento(doc) {
  const blob = doc.url ? await fetch(doc.url).then((r) => { if (!r.ok) throw new Error('No se encontró el archivo.'); return r.blob(); }) : await leerArchivo(doc.id);
  if (!blob) throw new Error('El archivo ya no está en este navegador.');
  if (TEXTO.includes(doc.extension)) return { tipo: 'texto', texto: await blob.text(), blob };
  if (doc.extension === 'pdf') return { tipo: 'pdf', blob: new Blob([blob], { type: 'application/pdf' }) };
  return { tipo: 'otro', blob: new Blob([blob], { type: 'application/octet-stream' }) };
}

export async function descargarDocumento(doc) {
  const { blob } = await abrirDocumento(doc);
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: doc.archivo });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

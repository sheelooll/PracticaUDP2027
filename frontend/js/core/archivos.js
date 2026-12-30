// Guarda los archivos subidos en IndexedDB (localStorage no admite archivos grandes).
const abrir = () => new Promise((ok, error) => {
  const p = indexedDB.open('codequest', 1);
  p.onupgradeneeded = () => p.result.createObjectStore('archivos');
  p.onsuccess = () => ok(p.result);
  p.onerror = () => error(p.error);
});

async function operar(modo, accion) {
  const db = await abrir();
  try {
    return await new Promise((ok, error) => {
      const tx = db.transaction('archivos', modo);
      const pedido = accion(tx.objectStore('archivos'));
      tx.oncomplete = () => ok(pedido.result);
      tx.onerror = tx.onabort = () => error(tx.error);
    });
  } finally {
    db.close();
  }
}

export const guardarArchivo = (id, blob) => operar('readwrite', (s) => s.put(blob, id));
export const leerArchivo = (id) => operar('readonly', (s) => s.get(id));
export const borrarArchivo = (id) => operar('readwrite', (s) => s.delete(id));
export const borrarTodosLosArchivos = () => operar('readwrite', (s) => s.clear());

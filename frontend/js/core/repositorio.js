/**
 * Acceso a datos. Las vistas nunca lo usan: pasan por /services.
 * Las dos implementaciones tienen la misma interfaz, así que conectar Java
 * consiste en cambiar CONFIG.MODO a "api".
 */
import { CONFIG } from '../config.js';

const PREFIJO = 'codequest:datos:';

const mock = {
  cache: new Map(),
  async listar(coleccion) {
    if (!this.cache.has(coleccion)) {
      const guardado = localStorage.getItem(PREFIJO + coleccion);
      const r = await fetch(`data/${coleccion}.json`);
      if (!r.ok) throw new Error(`No se pudo leer data/${coleccion}.json (${r.status})`);
      const semilla = await r.json();
      // Lo guardado manda; la semilla solo completa campos que antes no existían.
      const porId = new Map(semilla.map((x) => [x.id, x]));
      let datos = semilla;
      if (guardado) {
        datos = JSON.parse(guardado).map((x) => ({ ...porId.get(x.id), ...x }));
        // En estas colecciones nada se borra: lo que falta es nuevo en la semilla.
        if (['estudiantes', 'intentos'].includes(coleccion)) {
          const ids = new Set(datos.map((x) => x.id));
          datos.push(...semilla.filter((x) => !ids.has(x.id)));
        }
      }
      this.cache.set(coleccion, datos);
    }
    return structuredClone(this.cache.get(coleccion));
  },
  async obtener(coleccion, id) {
    return (await this.listar(coleccion)).find((x) => x.id === id) ?? null;
  },
  async guardar(coleccion, item) {
    const items = await this.listar(coleccion);
    const i = items.findIndex((x) => x.id === item.id);
    if (i >= 0) items[i] = item; else items.push(item);
    this.escribir(coleccion, items);
    return item;
  },
  async eliminar(coleccion, id) {
    this.escribir(coleccion, (await this.listar(coleccion)).filter((x) => x.id !== id));
  },
  escribir(coleccion, items) {
    localStorage.setItem(PREFIJO + coleccion, JSON.stringify(items));
    this.cache.set(coleccion, structuredClone(items));
  },
};

export async function pedir(metodo, ruta, cuerpo) {
  const r = await fetch(CONFIG.API_BASE + ruta, {
    method: metodo,
    credentials: 'include',
    headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  if (r.status === 404 && metodo === 'GET') return null;
  // Sesión vencida en el servidor: se olvida la del navegador y se vuelve al inicio de sesión.
  if (r.status === 401 && ruta !== '/auth/login') {
    localStorage.removeItem('codequest:sesion');
    location.reload();
  }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.mensaje ?? `El servidor respondió ${r.status}`);
  return r.status === 204 ? null : r.json();
}

const api = {
  listar: (c) => pedir('GET', `/${c}`),
  obtener: (c, id) => pedir('GET', `/${c}/${encodeURIComponent(id)}`),
  guardar: (c, item) => pedir('PUT', `/${c}/${encodeURIComponent(item.id)}`, item),
  eliminar: (c, id) => pedir('DELETE', `/${c}/${encodeURIComponent(id)}`),
};

export const esMock = CONFIG.MODO === 'mock';
export const repo = esMock ? mock : api;

export function restablecerDatos() {
  Object.keys(localStorage).filter((k) => k.startsWith(PREFIJO)).forEach((k) => localStorage.removeItem(k));
  mock.cache.clear();
}

export const nuevoId = (prefijo) => `${prefijo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

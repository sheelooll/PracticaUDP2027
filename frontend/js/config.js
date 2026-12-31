// Único lugar que cambia al pasar de los datos simulados al backend.

/** Rutas relativas, para que todo funcione también bajo una subruta. */
const API_BASE = 'api';

/**
 * "api" si el sitio tiene backend (backend/api responde `{modo: "api"}` en api/estado);
 * "mock" si no, como en GitHub Pages: JSON de data/ y localStorage.
 */
async function detectarModo() {
  try {
    const r = await fetch(`${API_BASE}/estado`, { cache: 'no-store' });
    return r.ok && (await r.json()).modo === 'api' ? 'api' : 'mock';
  } catch { return 'mock'; }
}

export const CONFIG = {
  MODO: await detectarModo(),
  API_BASE,
  /**
   * Modelo de IA #1. Con datos simulados se usa el puente backend/ia_local si responde;
   * si no, se cargan ejemplos. null lo desactiva.
   */
  IA_BASE: `${API_BASE}/ia`,
  /** Muestra las cuentas de prueba en el inicio de sesión. */
  MOSTRAR_CUENTAS_DE_PRUEBA: true,
  MAX_ARCHIVO_MB: 20,
};

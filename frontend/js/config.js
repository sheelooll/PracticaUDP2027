// Único lugar que cambia al pasar de la Fase 1 (datos simulados) al backend Java.
export const CONFIG = {
  /** "mock": JSON + localStorage. "api": backend Java en API_BASE. */
  MODO: 'mock',
  API_BASE: '/api',
  /** Muestra las cuentas de prueba en el inicio de sesión. */
  MOSTRAR_CUENTAS_DE_PRUEBA: true,
  MAX_ARCHIVO_MB: 20,
};

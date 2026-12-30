/**
 * Reglas provisionales de puntaje. En la Fase 2 las calcula el backend.
 */
const K = 32;

/** Elo al resolver por primera vez: cada intento extra baja la ganancia, que nunca es menor que 1. */
export function variacionElo(eloEstudiante, eloEjercicio, intentos) {
  const esperado = 1 / (1 + 10 ** ((eloEjercicio - eloEstudiante) / 400));
  const resultado = Math.max(0.4, 1 - 0.15 * (intentos - 1));
  return Math.max(1, Math.round(K * (resultado - esperado)));
}

/** Escala chilena 1,0 a 7,0 con 60 % de exigencia. `logro` va de 0 a 1. */
export function calcularNota(logro) {
  const n = logro < 0.6 ? 1 + (3 * logro) / 0.6 : 4 + (3 * (logro - 0.6)) / 0.4;
  return Math.round(n * 10) / 10;
}

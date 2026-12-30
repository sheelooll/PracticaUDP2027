const fechaCorta = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
const numero = new Intl.NumberFormat('es-CL');

/** "2026-10-16" se interpreta en hora local para no retroceder un día. */
export const fecha = (iso) => fechaCorta.format(new Date(`${iso.slice(0, 10)}T12:00:00`));
export const entero = (n) => numero.format(Math.round(n));
export const nota = (n) => (n === null || n === undefined ? '–' : n.toFixed(1).replace('.', ','));
export const decimal = nota;
/** Se compara la nota ya redondeada, igual que se muestra: 3,95 es un 4,0. */
export const reprobada = (n) => n !== null && Math.round(n * 10) / 10 < 4;
export const plural = (n, uno, varios) => `${entero(n)} ${n === 1 ? uno : varios}`;

export function duracion(segundos) {
  const s = Math.round(segundos);
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  return s % 60 ? `${min} min ${s % 60} s` : `${min} min`;
}

export function tamano(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1).replace('.', ',')} MB`;
}

/** Fecha local de hoy en ISO (toISOString usaría UTC). */
export function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const promedio = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

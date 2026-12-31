/**
 * Puntos de conexión de los dos modelos de IA.
 * #1 usa el puente local (backend/ia_local) si responde; si no, carga un ejemplo
 * con `simulado: true`. #2 todavía responde con reglas fijas.
 */
import { CONFIG } from '../config.js';
import { esMock, pedir } from '../core/repositorio.js';
import { CONSTRUCCIONES } from '../core/verificador.js';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// Respuestas de un sitio sin el puente: no existe la ruta o no acepta POST.
const SIN_PUENTE = [404, 405, 501];

/** Estado del modelo #1: `{conectado, modelo}` o null si no hay puente. */
export async function estadoIA() {
  if (!esMock) return pedir('GET', '/ia/estado').catch(() => null);
  if (!CONFIG.IA_BASE) return null;
  try {
    const r = await fetch(`${CONFIG.IA_BASE}/estado`, { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Modelo de IA #1: genera enunciado, código y casos de prueba para docentes. */
export async function generarEjercicio({ tema, tipo, uso, dificultad, documentoId, instrucciones }) {
  const cuerpo = { tema, tipo, uso, dificultad, documentoId, instrucciones };
  if (!esMock) return pedir('POST', '/ia/ejercicios', cuerpo);
  if (CONFIG.IA_BASE) {
    const r = await fetch(`${CONFIG.IA_BASE}/ejercicios`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    }).catch(() => null);
    if (r?.ok) return r.json();
    if (r && !SIN_PUENTE.includes(r.status)) throw new Error((await r.json().catch(() => null))?.mensaje ?? `El modelo de IA respondió ${r.status}`);
  }
  const respuesta = await fetch('data/ejercicios.json').then((r) => r.json());
  await espera(500);
  const ejemplo = respuesta.find((e) => e.tema === tema && e.tipo === tipo);
  return { simulado: true, nombre: `Borrador: ${ejemplo.nombre}`, subtema: ejemplo.subtema, enunciado: ejemplo.enunciado, contenido: ejemplo.contenido };
}

/**
 * Modelo de IA #2: retroalimenta la respuesta de un estudiante. Todavía no tiene
 * modelo detrás, ni siquiera con backend: responde con reglas fijas.
 */
export async function retroalimentar({ ejercicio, resultado }) {
  return { simulado: true, mensajes: pistas(ejercicio, resultado) };
}

function pistas(ejercicio, r) {
  if (r.correcto) return ['Buen trabajo. Antes de seguir, intenta explicar en voz alta por qué funciona cada línea.'];
  if (ejercicio.tipo === 'arrastre') {
    const malos = r.aciertos.flatMap((ok, i) => (ok ? [] : [i + 1]));
    return [`Revisa ${malos.length === 1 ? 'el espacio' : 'los espacios'} ${malos.join(', ')}. Lee la línea completa en voz alta con el fragmento puesto.`];
  }
  if (r.vacio) return ['Empieza por escribir en un comentario los pasos que darías a mano.'];
  if (r.errores.length) return [`Corrige primero la línea ${r.errores[0].linea}: un error de sintaxis impide revisar el resto.`];
  return r.faltan.map((c) => `Tu solución todavía no usa ${CONSTRUCCIONES[c].nombre}. Vuelve a leer el enunciado y piensa dónde lo necesitas.`);
}

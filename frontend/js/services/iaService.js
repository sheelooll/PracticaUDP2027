/**
 * Puntos de conexión de los dos modelos de IA. En la Fase 1 ninguno está
 * conectado: ambas funciones responden con ejemplos fijos y `simulado: true`.
 */
import { esMock, pedir } from '../core/repositorio.js';
import { CONSTRUCCIONES } from '../core/verificador.js';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Modelo de IA #1: genera enunciado, código y casos de prueba para docentes. */
export async function generarEjercicio({ tema, tipo, uso, dificultad, documentoId, instrucciones }) {
  if (!esMock) return pedir('POST', '/ia/ejercicios', { tema, tipo, uso, dificultad, documentoId, instrucciones });
  const respuesta = await fetch('data/ejercicios.json').then((r) => r.json());
  await espera(500);
  const ejemplo = respuesta.find((e) => e.tema === tema && e.tipo === tipo);
  return { simulado: true, nombre: `Borrador: ${ejemplo.nombre}`, subtema: ejemplo.subtema, enunciado: ejemplo.enunciado, contenido: ejemplo.contenido };
}

/** Modelo de IA #2: retroalimenta la respuesta de un estudiante. */
export async function retroalimentar({ ejercicio, respuesta, resultado }) {
  if (!esMock) return pedir('POST', '/ia/retroalimentacion', { ejercicioId: ejercicio.id, respuesta, resultado });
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

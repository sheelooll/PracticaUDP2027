import { repo, nuevoId, esMock, pedir } from '../core/repositorio.js';
import { hoy, promedio } from '../core/formato.js';
import { sePuedeCalificar } from './ejercicioService.js';
import { calcularNota } from '../core/elo.js';

export const normalizarId = (id) => id.trim().toUpperCase().replace(/\s+/g, '-');

export async function listarTests() {
  const [tests, entregas] = await Promise.all([repo.listar('tests'), repo.listar('entregas')]);
  return tests
    .map((t) => ({ ...t, unidos: entregas.filter((e) => e.testId === t.id).length, entregados: entregas.filter((e) => e.testId === t.id && e.nota).length }))
    .sort((a, b) => b.creado.localeCompare(a.creado));
}

export async function crearTest({ id, clave, nombre, ejercicios }) {
  const limpio = normalizarId(id);
  if (await repo.obtener('tests', limpio)) throw new Error(`Ya existe una sesión con el ID ${limpio}. Elige otro.`);
  return repo.guardar('tests', { id: limpio, clave: clave.trim(), nombre: nombre.trim(), ejercicios, creado: hoy() });
}

export async function eliminarTest(id) {
  await repo.eliminar('tests', id);
}

const entregaDe = async (testId, estudianteId) =>
  (await repo.listar('entregas')).find((e) => e.testId === testId && e.estudianteId === estudianteId) ?? null;

export async function unirse(id, clave, estudianteId) {
  if (!esMock) return pedir('POST', '/tests/unirse', { id: normalizarId(id), clave, estudianteId });
  const test = await repo.obtener('tests', normalizarId(id));
  if (!test || test.clave !== clave.trim()) throw new Error('El ID o la clave no coinciden. Pídele los datos a tu profesor o profesora.');
  if (!(await entregaDe(test.id, estudianteId))) {
    await repo.guardar('entregas', { id: nuevoId('ent'), testId: test.id, estudianteId, nombreTest: test.nombre, unido: hoy(), resultados: {}, nota: null });
  }
  return test;
}

/** Test con sus ejercicios, solo si el estudiante ya se unió. */
export async function sesionDeTest(testId, estudianteId) {
  const [test, entrega, ejercicios] = await Promise.all([repo.obtener('tests', testId), entregaDe(testId, estudianteId), repo.listar('ejercicios')]);
  if (!test || !entrega) return null;
  return { test, entrega, ejercicios: test.ejercicios.map((id) => ejercicios.find((e) => e.id === id)).filter((e) => e && sePuedeCalificar(e)) };
}

export async function misSesiones(estudianteId) {
  return (await repo.listar('entregas')).filter((e) => e.estudianteId === estudianteId).reverse();
}

/** Guarda la última respuesta de un ejercicio del test. */
export async function guardarRespuesta(testId, estudianteId, ejercicioId, logro) {
  const entrega = await entregaDe(testId, estudianteId);
  if (!entrega || entrega.nota) throw new Error('Este test ya fue entregado.');
  entrega.resultados[ejercicioId] = logro;
  await repo.guardar('entregas', entrega);
}

export async function entregarTest(testId, estudianteId) {
  if (!esMock) return pedir('POST', `/tests/${encodeURIComponent(testId)}/entregar`, { estudianteId });
  const { test, entrega, ejercicios } = await sesionDeTest(testId, estudianteId);
  if (entrega.nota) return entrega;
  entrega.nota = calcularNota(promedio(ejercicios.map((e) => entrega.resultados[e.id] ?? 0)) ?? 0);
  entrega.entregado = hoy();
  await repo.guardar('entregas', entrega);
  const estudiante = await repo.obtener('estudiantes', estudianteId);
  estudiante.notas.push({ evaluacion: test.nombre, fecha: hoy(), nota: entrega.nota });
  await repo.guardar('estudiantes', estudiante);
  return entrega;
}

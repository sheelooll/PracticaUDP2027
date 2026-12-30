import { repo, nuevoId, esMock, pedir } from '../core/repositorio.js';
import { hoy, promedio } from '../core/formato.js';
import { sePuedeCalificar } from './ejercicioService.js';
import { variacionElo } from '../core/elo.js';

const porElo = (a, b) => b.elo - a.elo || a.nombre.localeCompare(b.nombre);

/** Solo nombre y Elo: el resto de los datos no sale de este servicio. */
export async function topRanking(limite = 10) {
  if (!esMock) return pedir('GET', `/ranking?limite=${limite}`);
  return (await repo.listar('estudiantes')).sort(porElo).slice(0, limite).map(({ nombre, elo }) => ({ nombre, elo }));
}

export async function resumenEstudiante(id) {
  if (!esMock) return pedir('GET', `/estudiantes/${encodeURIComponent(id)}/resumen`);
  const todos = (await repo.listar('estudiantes')).sort(porElo);
  const posicion = todos.findIndex((e) => e.id === id) + 1;
  const estudiante = todos[posicion - 1];
  const intentos = (await repo.listar('intentos')).filter((i) => i.estudianteId === id);
  return {
    ...estudiante, posicion, total: todos.length,
    promedio: promedio(estudiante.notas.map((n) => n.nota)),
    resueltos: intentos.filter((i) => i.resuelto).length,
  };
}

export async function resueltosPor(id) {
  return new Set((await repo.listar('intentos')).filter((i) => i.estudianteId === id && i.resuelto).map((i) => i.ejercicioId));
}

/**
 * Registra un intento. Devuelve la variación de Elo la primera vez que se
 * resuelve; practicar un ejercicio ya resuelto no cambia las métricas.
 */
export async function registrarIntento({ estudianteId, ejercicio, segundos, correcto }) {
  if (!esMock) return pedir('POST', '/intentos', { estudianteId, ejercicioId: ejercicio.id, segundos, correcto });
  const previo = (await repo.listar('intentos')).find((i) => i.estudianteId === estudianteId && i.ejercicioId === ejercicio.id);
  if (previo?.resuelto) return { yaResuelto: true, variacion: 0 };
  const registro = previo ?? { id: nuevoId('int'), estudianteId, ejercicioId: ejercicio.id, intentos: 0, segundos: 0 };
  registro.intentos += 1;
  registro.segundos += segundos;
  registro.resuelto = correcto;
  registro.fecha = hoy();
  await repo.guardar('intentos', registro);
  if (!correcto || !sePuedeCalificar(ejercicio)) return { variacion: 0 };

  const estudiante = await repo.obtener('estudiantes', estudianteId);
  const variacion = variacionElo(estudiante.elo, ejercicio.elo, registro.intentos);
  estudiante.elo += variacion;
  const ultimo = estudiante.historialElo.at(-1);
  if (ultimo?.fecha === hoy()) ultimo.elo = estudiante.elo;
  else estudiante.historialElo.push({ fecha: hoy(), elo: estudiante.elo });
  await repo.guardar('estudiantes', estudiante);
  return { variacion, elo: estudiante.elo };
}

/** Datos del dashboard docente para una o varias secciones. */
export async function metricasSeccion(seccionIds) {
  if (!esMock) return pedir('GET', `/metricas?secciones=${seccionIds.map(encodeURIComponent).join(',')}`);
  const [todos, todosLosIntentos, ejercicios] = await Promise.all(['estudiantes', 'intentos', 'ejercicios'].map((c) => repo.listar(c)));
  const estudiantes = todos.filter((e) => seccionIds.includes(e.seccionId));
  const ids = new Set(estudiantes.map((e) => e.id));
  const intentos = todosLosIntentos.filter((i) => ids.has(i.estudianteId));
  const evaluaciones = [];
  for (const e of estudiantes) {
    for (const n of e.notas) if (!evaluaciones.some((x) => x.nombre === n.evaluacion)) evaluaciones.push({ nombre: n.evaluacion, fecha: n.fecha });
  }
  evaluaciones.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const notaDe = (e, ev) => e.notas.find((n) => n.evaluacion === ev)?.nota ?? null;

  // El Elo de la sección en una fecha usa el último valor conocido de cada estudiante.
  const fechas = [...new Set(estudiantes.flatMap((e) => e.historialElo.map((p) => p.fecha)))].sort();
  return {
    evaluaciones: evaluaciones.map((ev) => ({ ...ev, promedio: promedio(estudiantes.map((e) => notaDe(e, ev.nombre)).filter((n) => n !== null)) })),
    promedioNotas: promedio(estudiantes.map((e) => promedio(e.notas.map((n) => n.nota))).filter((n) => n !== null)),
    eloSeccion: promedio(estudiantes.map((e) => e.elo)),
    historialElo: fechas.map((fecha) => ({ fecha, elo: promedio(estudiantes.map((e) => e.historialElo.findLast((p) => p.fecha <= fecha)?.elo).filter(Boolean)) })),
    segundosPromedio: promedio(intentos.map((i) => i.segundos)),
    intentosPromedio: promedio(intentos.map((i) => i.intentos)),
    ejercicios: ejercicios.map((ej) => {
      const propios = intentos.filter((i) => i.ejercicioId === ej.id);
      return { id: ej.id, nombre: ej.nombre, tema: ej.tema, estudiantes: propios.length, segundos: promedio(propios.map((i) => i.segundos)), intentos: promedio(propios.map((i) => i.intentos)) };
    }).filter((ej) => ej.estudiantes),
    estudiantes: estudiantes.map((e) => {
      const propios = intentos.filter((i) => i.estudianteId === e.id);
      return { id: e.id, nombre: e.nombre, seccionId: e.seccionId, elo: e.elo, notas: evaluaciones.map((ev) => notaDe(e, ev.nombre)), promedio: promedio(e.notas.map((n) => n.nota)), segundos: promedio(propios.map((i) => i.segundos)), intentos: propios.reduce((s, i) => s + i.intentos, 0) };
    }),
  };
}

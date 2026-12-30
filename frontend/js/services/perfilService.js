import { repo, nuevoId } from '../core/repositorio.js';
import { promedio } from '../core/formato.js';

const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true });

export const listarProfesores = async () => (await repo.listar('profesores')).sort(porNombre);
export const listarSecciones = async () => (await repo.listar('secciones')).sort(porNombre);
export const seccionesDe = async (profesorId) => (await listarSecciones()).filter((s) => s.profesorId === profesorId);

export async function perfilEstudiante(id) {
  const [estudiante, secciones, profesores] = await Promise.all([repo.obtener('estudiantes', id), listarSecciones(), listarProfesores()]);
  return { estudiante, secciones, profesores };
}

export async function cambiarSeccion(estudianteId, seccionId) {
  const estudiante = await repo.obtener('estudiantes', estudianteId);
  estudiante.seccionId = seccionId;
  return repo.guardar('estudiantes', estudiante);
}

export async function perfilProfesor(id) {
  const [profesor, secciones, estudiantes] = await Promise.all([repo.obtener('profesores', id), seccionesDe(id), repo.listar('estudiantes')]);
  return {
    profesor,
    secciones: secciones.map((s) => {
      const propios = estudiantes.filter((e) => e.seccionId === s.id);
      return { ...s, estudiantes: propios.length, promedio: promedio(propios.flatMap((e) => e.notas.map((n) => n.nota))) };
    }),
  };
}

export async function agregarSeccion(profesorId, { nombre, horario, sala }) {
  const limpio = nombre.trim();
  if ((await listarSecciones()).some((s) => s.nombre.toLowerCase() === limpio.toLowerCase())) throw new Error(`Ya existe «${limpio}». Usa otro nombre.`);
  return repo.guardar('secciones', { id: nuevoId('sec'), nombre: limpio, horario: horario.trim(), sala: sala.trim(), profesorId });
}

export async function eliminarSeccion(id) {
  if ((await repo.listar('estudiantes')).some((e) => e.seccionId === id)) throw new Error('La sección todavía tiene estudiantes.');
  await repo.eliminar('secciones', id);
}

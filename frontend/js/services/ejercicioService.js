import { repo, nuevoId } from '../core/repositorio.js';
import { hoy } from '../core/formato.js';

export const TIPOS = {
  arrastre: { nombre: 'Completar código', detalle: 'Arrastra fragmentos hasta su lugar' },
  explicacion: { nombre: 'Código explicado', detalle: 'Material de estudio, línea por línea' },
  'desde-cero': { nombre: 'Programar desde cero', detalle: 'Escribe la solución completa' },
};
export const USOS = { clase: 'Ejercitar en clase', control: 'Control', solemne: 'Solemne' };
/** El código explicado se estudia; no tiene respuesta que calificar. */
export const sePuedeCalificar = (e) => e.tipo !== 'explicacion';
export const DIFICULTADES = { 1: 'Básica', 2: 'Media', 3: 'Avanzada' };
const ELO = { 1: 1000, 2: 1250, 3: 1500 };

export const listarOntologia = () => repo.listar('ontologia');
export const listarEjercicios = () => repo.listar('ejercicios');
export const obtenerEjercicio = (id) => repo.obtener('ejercicios', id);

/** Los de Control y Solemne no aparecen aquí: solo se ven dentro de un test. */
export const listarCatalogo = async () => (await listarEjercicios()).filter((e) => e.uso === 'clase');

export function guardarEjercicio(datos, autorId) {
  return repo.guardar('ejercicios', {
    ...datos,
    uso: sePuedeCalificar(datos) ? datos.uso : 'clase',
    id: datos.id ?? nuevoId('ej'),
    fecha: datos.fecha ?? hoy(),
    autorId: datos.autorId ?? autorId,
    elo: ELO[datos.dificultad],
  });
}

export async function eliminarEjercicio(id) {
  const usados = (await repo.listar('tests')).filter((t) => t.ejercicios.includes(id));
  if (usados.length) throw new Error(`Está en el test «${usados[0].nombre}». Elimina primero ese test.`);
  await repo.eliminar('ejercicios', id);
}

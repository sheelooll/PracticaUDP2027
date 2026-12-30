import { repo, esMock, pedir } from '../core/repositorio.js';

const CLAVE = 'codequest:sesion';

/** { id, nombre, correo, rol } o null. */
export function sesionActual() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    return s && ['profesor', 'estudiante'].includes(s.rol) ? s : null;
  } catch { return null; }
}

export async function iniciarSesion(correo, clave, rol) {
  let usuario;
  if (esMock) {
    usuario = (await repo.listar('usuarios')).find((u) => u.correo === correo.trim().toLowerCase() && u.clave === clave);
    if (!usuario) throw new Error('El correo o la contraseña no coinciden. Revísalos e inténtalo otra vez.');
    if (usuario.rol !== rol) throw new Error(`Esta cuenta es de ${usuario.rol}. Cambia el selector a «${usuario.rol === 'profesor' ? 'Profesor' : 'Estudiante'}» para entrar.`);
  } else {
    usuario = await pedir('POST', '/auth/login', { correo, clave, rol });
  }
  const sesion = { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol };
  localStorage.setItem(CLAVE, JSON.stringify(sesion));
  return sesion;
}

export async function recuperarClave(correo) {
  if (!esMock) await pedir('POST', '/auth/recuperar', { correo });
}

export async function cerrarSesion() {
  localStorage.removeItem(CLAVE);
  if (!esMock) await pedir('POST', '/auth/logout').catch(() => {});
}

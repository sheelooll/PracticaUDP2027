import { h } from './core/dom.js';
import { aviso, confirmar } from './core/ui.js';
import { enlace, ir, leerRuta } from './core/router.js';
import { esMock, restablecerDatos } from './core/repositorio.js';
import { borrarTodosLosArchivos } from './core/archivos.js';
import { cerrarSesion, sesionActual } from './services/authService.js';
import { avatar } from './components/perfil.js';
import { botonTema } from './core/tema.js';
import { ocultarGlobo } from './components/graficos.js';
import { activarOndas, botonPausa, montarFondo } from './components/fondo.js';
import { login } from './views/login.js';
import { crear } from './views/profesor/crear.js';
import { banco } from './views/profesor/banco.js';
import { test } from './views/profesor/test.js';
import { dashboard } from './views/profesor/dashboard.js';
import { contenidos } from './views/profesor/contenidos.js';
import { perfil as perfilProfesor } from './views/profesor/perfil.js';
import { perfil as perfilEstudiante } from './views/estudiante/perfil.js';
import { biblioteca } from './views/estudiante/biblioteca.js';
import { ejercicios } from './views/estudiante/ejercicios.js';
import { metricas } from './views/estudiante/metricas.js';
import { unirse } from './views/estudiante/unirse.js';
import { ranking } from './views/estudiante/ranking.js';

/** Cada rol solo conoce sus propias secciones. */
const SECCIONES = {
  profesor: {
    crear: ['Crear ejercicios', crear], banco: ['Banco de ejercicios', banco], test: ['Crear test', test],
    metricas: ['Métricas', dashboard], contenidos: ['Subir contenidos', contenidos], perfil: ['Mi perfil', perfilProfesor],
  },
  estudiante: {
    biblioteca: ['Biblioteca', biblioteca], ejercicios: ['Ejercicios', ejercicios], metricas: ['Mis métricas', metricas],
    test: ['Unirse a test', unirse], ranking: ['Ranking', ranking], perfil: ['Mi perfil', perfilEstudiante],
  },
};

const app = document.getElementById('app');
let turno = 0;

async function mostrar() {
  const esteTurno = ++turno;
  ocultarGlobo();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  const { rol, seccion, params } = leerRuta();
  const sesion = sesionActual();

  if (!sesion) {
    if (rol !== 'login') { ir('login'); return; }
    document.title = 'CodeQuest';
    app.replaceChildren(login());
    return;
  }
  if (rol !== sesion.rol) {
    if (SECCIONES[rol]) aviso(`Esa sección es solo para ${rol === 'profesor' ? 'profesores' : 'estudiantes'}.`, 'error');
    ir(sesion.rol, Object.keys(SECCIONES[sesion.rol])[0]);
    return;
  }
  const secciones = SECCIONES[sesion.rol];
  if (!Object.hasOwn(secciones, seccion)) { ir(sesion.rol, Object.keys(secciones)[0]); return; }

  const [titulo, vista] = secciones[seccion];
  document.title = `${titulo} | CodeQuest`;
  let contenido;
  try {
    contenido = await vista({ sesion, params, recargar: mostrar });
  } catch (e) {
    console.error(e);
    contenido = h('div', { class: 'vacio' }, h('h1', {}, 'No se pudo cargar esta sección'), h('p', {}, `${e.message}. Comprueba que el servidor local siga en marcha.`), h('button', { type: 'button', class: 'boton', onclick: mostrar }, 'Reintentar'));
  }
  if (esteTurno !== turno) return; // el usuario ya cambió de sección

  const principal = h('main', { id: 'contenido', tabindex: -1 }, contenido);
  app.replaceChildren(
    h('a', { class: 'saltar', href: '#contenido', onclick: (e) => { e.preventDefault(); principal.focus(); } }, 'Saltar al contenido'),
    h('header', { class: 'cabecera' },
      h('a', { class: 'marca', href: enlace(sesion.rol) }, 'CodeQuest'),
      h('nav', { class: 'pestanas', 'aria-label': 'Secciones' }, Object.entries(secciones).filter(([id]) => id !== 'perfil').map(([id, [nombre]]) =>
        h('a', { href: enlace(sesion.rol, id), 'aria-current': id === seccion ? 'page' : null }, nombre))),
      h('div', { class: 'usuario' }, botonTema(),
        h('a', { class: 'usuario-perfil', href: enlace(sesion.rol, 'perfil'), 'aria-label': `Mi perfil, ${sesion.nombre}`, 'aria-current': seccion === 'perfil' ? 'page' : null },
          avatar(sesion.nombre), h('span', { class: 'usuario-nombre' }, sesion.nombre, h('small', {}, 'Mi perfil'))),
        h('button', { type: 'button', class: 'boton', onclick: salir }, 'Cerrar sesión'))),
    principal,
    esMock && h('footer', { class: 'pie' }, h('span', {}, 'Datos de demostración guardados en este navegador.'), h('button', { type: 'button', class: 'boton-enlace', onclick: restablecer }, 'Restablecer datos'), botonPausa()) || h('footer', { class: 'pie' }, botonPausa()));
  scrollTo(0, 0);
  app.querySelector('.pestanas [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

async function salir() {
  await cerrarSesion();
  sessionStorage.clear();
  ir('login');
}

async function restablecer() {
  if (!(await confirmar('Restablecer datos', 'Se borrarán los ejercicios, tests, documentos y avances creados en este navegador, y volverán los datos de ejemplo.', 'Restablecer datos'))) return;
  restablecerDatos();
  await borrarTodosLosArchivos();
  sessionStorage.clear();
  aviso('Datos de ejemplo restablecidos');
  mostrar();
}

montarFondo();
activarOndas();
addEventListener('hashchange', mostrar);
// Si se cierra o cambia la sesión en otra pestaña, esta también se actualiza.
addEventListener('storage', (e) => { if (e.key === 'codequest:sesion') mostrar(); });
mostrar();

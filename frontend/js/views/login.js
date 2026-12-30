import { h, campo } from '../core/dom.js';
import { aviso, modal } from '../core/ui.js';
import { botonTema } from '../core/tema.js';
import { ir } from '../core/router.js';
import { CONFIG } from '../config.js';
import { iniciarSesion, recuperarClave } from '../services/authService.js';
import { botonPausa } from '../components/fondo.js';
import { resaltar } from '../components/python.js';

const CUENTAS = {
  estudiante: { correo: 'alumno@codequest.cl', clave: 'alum123' },
  profesor: { correo: 'profesor@codequest.cl', clave: 'prof123' },
};

/** El programa de la izquierda reacciona al formulario: muestra qué rama se ejecutará. */
function programa(rol, correo) {
  return [
    ['from codequest import panel, ejercicios', 1],
    ['', 1],
    [`rol = "${rol}"`, 1],
    [`correo = "${correo.replace(/["\\]/g, '')}"`, 1],
    ['', 1],
    ['if rol == "profesor":', 1],
    ['    panel.crear_ejercicio(tema="bucles")', rol === 'profesor'],
    ['    panel.publicar_test("PY-CONTROL-3")', rol === 'profesor'],
    ['    panel.ver_metricas()', rol === 'profesor'],
    ['else:', rol === 'estudiante'],
    ['    ejercicios.resolver("Suma de pares")', rol === 'estudiante'],
    ['    ejercicios.estudiar("Cuenta regresiva")', rol === 'estudiante'],
    ['    panel.subir_en_el_ranking()', rol === 'estudiante'],
  ];
}

export function login() {
  let rol = 'estudiante';
  const codigo = h('div', { class: 'codigo' });
  const salida = h('p', { class: 'login-salida' });
  const error = h('p', { class: 'error', role: 'alert' });
  const correo = h('input', { type: 'email', name: 'correo', autocomplete: 'username', required: true, placeholder: 'nombre@codequest.cl' });
  const clave = h('input', { type: 'password', name: 'clave', autocomplete: 'current-password', required: true });
  const entrar = h('button', { class: 'boton boton-principal boton-ancho' });

  function pintar() {
    codigo.replaceChildren(...programa(rol, correo.value).map(([texto, activa], i) =>
      h('div', { class: `codigo-linea ${activa ? '' : 'inactiva'} ${activa === true && texto.startsWith('    ') ? 'ejecutando' : ''}` },
        h('span', { class: 'num' }, String(i + 1)), h('code', {}, resaltar(texto)))));
    salida.textContent = rol === 'profesor'
      ? 'Crea ejercicios de Python, publica tests y revisa cómo avanza tu sección.'
      : 'Resuelve ejercicios de Python, únete a tests y mira cómo sube tu Elo.';
    entrar.textContent = `Entrar como ${rol}`;
  }
  const opcion = (valor, texto) => h('label', { class: 'rol' },
    h('input', { type: 'radio', name: 'rol', value: valor, checked: valor === rol, onchange: () => { rol = valor; error.textContent = ''; pintar(); } }), h('span', {}, texto));

  correo.addEventListener('input', pintar);
  const formulario = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      error.textContent = '';
      entrar.disabled = true;
      try {
        const sesion = await iniciarSesion(correo.value, clave.value, rol);
        ir(sesion.rol);
      } catch (err) { error.textContent = err.message; clave.select(); }
      entrar.disabled = false;
    },
  },
  h('fieldset', { class: 'roles' }, h('legend', {}, 'Entrar como'), opcion('estudiante', 'Estudiante'), opcion('profesor', 'Profesor')),
  campo('Correo', correo), campo('Contraseña', clave), error, entrar,
  h('button', { type: 'button', class: 'boton-enlace', onclick: () => olvide(correo.value) }, 'Olvidé mi contraseña'),
  CONFIG.MOSTRAR_CUENTAS_DE_PRUEBA && h('p', { class: 'login-prueba' }, '¿Solo quieres mirar? ',
    h('button', { type: 'button', class: 'boton-enlace', onclick: () => { correo.value = CUENTAS[rol].correo; clave.value = CUENTAS[rol].clave; error.textContent = ''; pintar(); entrar.focus(); } }, 'Usar la cuenta de prueba')));

  const elegir = (valor) => {
    const radio = formulario.querySelector(`[name="rol"][value="${valor}"]`);
    if (!radio.checked) radio.click();
    correo.focus();
  };
  pintar();
  return h('div', { class: 'portada' },
    h('header', { class: 'cabecera' }, h('a', { class: 'marca', href: '#/login' }, 'CodeQuest'),
      h('nav', { class: 'pestanas', 'aria-label': 'Acceso' },
        h('button', { type: 'button', onclick: () => elegir('estudiante') }, 'Para estudiantes'),
        h('button', { type: 'button', onclick: () => elegir('profesor') }, 'Para profesores')),
      h('div', { class: 'cabecera-acciones' }, botonTema(), h('button', { type: 'button', class: 'boton', onclick: () => correo.focus() }, 'Iniciar sesión'))),
    h('main', { class: 'login' },
      h('section', { class: 'login-presentacion' },
        h('h1', { class: 'titular' }, h('span', {}, 'Aprende Python'), 'desafío a desafío'),
        salida, h('div', { class: 'login-programa', 'aria-hidden': 'true' }, codigo)),
      h('section', { class: 'login-formulario' }, h('h2', {}, 'Entra a CodeQuest'), formulario)),
    h('footer', { class: 'pie' }, h('span', {}, 'Proyecto universitario, versión de demostración.'), botonPausa()));
}

function olvide(correoInicial) {
  modal('Recupera tu contraseña', (cerrar) => {
    const correo = h('input', { type: 'email', required: true, autocomplete: 'username', value: correoInicial });
    return h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        await recuperarClave(correo.value);
        cerrar();
        aviso('Demostración: aquí se enviaría el enlace. El envío de correos llega con el backend.', 'info');
      },
    }, h('p', {}, 'Escribe el correo de tu cuenta. Te enviaremos un enlace para crear una contraseña nueva.'),
    campo('Correo', correo),
    h('div', { class: 'acciones acciones-fin' }, h('button', { type: 'button', class: 'boton', onclick: cerrar }, 'Cancelar'), h('button', { class: 'boton boton-principal' }, 'Enviar enlace')));
  });
}

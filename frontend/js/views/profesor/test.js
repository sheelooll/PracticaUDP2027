import { h, campo, opciones } from '../../core/dom.js';
import { aviso, confirmar, encabezado, vacio } from '../../core/ui.js';
import { fecha, plural, sinTildes } from '../../core/formato.js';
import { TIPOS, USOS, sePuedeCalificar, listarEjercicios, listarOntologia } from '../../services/ejercicioService.js';
import { crearTest, eliminarTest, listarTests } from '../../services/testService.js';

const aleatorio = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');

export async function test() {
  const [todos, ontologia] = await Promise.all([listarEjercicios(), listarOntologia()]);
  const ejercicios = todos.filter(sePuedeCalificar);
  const elegidos = new Set();
  const nombre = h('input', { required: true, maxlength: 60, placeholder: 'Control 4: funciones' });
  const id = h('input', { required: true, maxlength: 24, pattern: '[A-Za-z0-9\\- ]+', class: 'mono', title: 'Letras, números y guiones', value: `PY-${aleatorio(4)}` });
  const clave = h('input', { required: true, minlength: 4, maxlength: 24, class: 'mono', value: aleatorio(6).toLowerCase() });
  const buscar = h('input', { type: 'search', placeholder: 'Nombre del ejercicio' });
  const uso = h('select', {}, opciones([['', 'Todos'], ...Object.entries(USOS)]));
  const lista = h('div', { class: 'selector', role: 'group', 'aria-label': 'Ejercicios del test' });
  const total = h('p', { class: 'recuento', 'aria-live': 'polite' });
  const error = h('p', { class: 'error', role: 'alert' });
  const sesiones = h('div', {});

  function pintarLista() {
    const q = sinTildes(buscar.value.trim());
    const visibles = ejercicios.filter((e) => sinTildes(e.nombre).includes(q) && (!uso.value || e.uso === uso.value));
    lista.replaceChildren(...(visibles.length ? visibles.map((e) => h('label', { class: 'selector-fila' },
      h('input', { type: 'checkbox', checked: elegidos.has(e.id), onchange: (ev) => { if (ev.target.checked) elegidos.add(e.id); else elegidos.delete(e.id); pintarTotal(); } }),
      h('span', {}, h('strong', {}, e.nombre), h('small', {}, `${ontologia.find((t) => t.id === e.tema)?.nombre}, ${TIPOS[e.tipo].nombre.toLowerCase()}`)),
      h('span', { class: `uso uso-${e.uso}` }, USOS[e.uso]))) : [h('p', { class: 'ayuda' }, 'Ningún ejercicio coincide con la búsqueda.')]));
  }
  const pintarTotal = () => { total.textContent = elegidos.size ? `${plural(elegidos.size, 'ejercicio elegido', 'ejercicios elegidos')}` : 'Elige al menos un ejercicio'; };
  buscar.addEventListener('input', pintarLista);
  uso.addEventListener('input', pintarLista);

  async function pintarSesiones() {
    const tests = await listarTests();
    sesiones.replaceChildren(...(tests.length ? tests.map((t) => h('article', { class: 'sesion' },
      h('h3', {}, t.nombre),
      h('dl', { class: 'credenciales' }, h('div', {}, h('dt', {}, 'ID'), h('dd', {}, t.id)), h('div', {}, h('dt', {}, 'Clave'), h('dd', {}, t.clave))),
      h('p', { class: 'ayuda' }, `${plural(t.ejercicios.length, 'ejercicio', 'ejercicios')}. Creado el ${fecha(t.creado)}. ${plural(t.unidos, 'estudiante unido', 'estudiantes unidos')}, ${plural(t.entregados, 'entrega', 'entregas')}.`),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', class: 'boton-enlace', onclick: async () => {
          try { await navigator.clipboard.writeText(`ID: ${t.id}\nClave: ${t.clave}`); aviso('ID y clave copiados'); } catch { aviso('No se pudo copiar. Selecciona el texto manualmente.', 'error'); }
        } }, 'Copiar ID y clave'),
        h('button', { type: 'button', class: 'boton-enlace peligro', onclick: async () => {
          if (!(await confirmar('Eliminar test', `Nadie más podrá entrar a «${t.nombre}». Las notas ya entregadas se conservan.`, 'Eliminar test'))) return;
          await eliminarTest(t.id);
          aviso('Test eliminado');
          pintarSesiones();
        } }, 'Eliminar')))) : [vacio('Todavía no hay tests', 'El primero que publiques aparecerá aquí con su ID y su clave.')]));
  }

  const formulario = h('form', {
    class: 'formulario',
    onsubmit: async (e) => {
      e.preventDefault();
      error.textContent = '';
      try {
        if (!elegidos.size) throw new Error('Elige al menos un ejercicio para el test.');
        if (!nombre.value.trim() || !id.value.trim() || clave.value.trim().length < 4) throw new Error('Completa el nombre, el ID y una clave de al menos 4 caracteres.');
        const t = await crearTest({ id: id.value, clave: clave.value, nombre: nombre.value, ejercicios: [...elegidos] });
        aviso(`Test publicado con el ID ${t.id}`);
        nombre.value = '';
        id.value = `PY-${aleatorio(4)}`;
        clave.value = aleatorio(6).toLowerCase();
        elegidos.clear();
        pintarLista(); pintarTotal(); pintarSesiones();
      } catch (err) { error.textContent = err.message; }
    },
  },
  campo('Nombre', nombre),
  h('div', { class: 'fila' }, campo('ID de sesión', id), campo('Clave de acceso', clave)),
  h('h2', {}, 'Ejercicios'),
  h('div', { class: 'fila' }, campo('Buscar', buscar), campo('Uso', uso)), lista, total, error,
  h('button', { class: 'boton boton-principal' }, 'Publicar test'));

  pintarLista(); pintarTotal(); await pintarSesiones();
  return [encabezado('Crear test', 'Los estudiantes entran con el ID y la clave que definas aquí.'),
    h('div', { class: 'dos-columnas' }, formulario, h('section', { class: 'sesiones' }, h('h2', {}, 'Tests publicados'), sesiones))];
}

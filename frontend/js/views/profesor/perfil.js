import { h, campo } from '../../core/dom.js';
import { aviso, confirmar, encabezado, vacio } from '../../core/ui.js';
import { enlace } from '../../core/router.js';
import { nota, plural } from '../../core/formato.js';
import { avatar, ficha } from '../../components/perfil.js';
import { agregarSeccion, eliminarSeccion, perfilProfesor } from '../../services/perfilService.js';

export async function perfil({ sesion, recargar }) {
  const { profesor, secciones } = await perfilProfesor(sesion.id);
  const total = secciones.reduce((s, x) => s + x.estudiantes, 0);
  const nombre = h('input', { required: true, maxlength: 40, placeholder: 'Sección 5' });
  const horario = h('input', { required: true, maxlength: 60, placeholder: 'Viernes, 10:00' });
  const sala = h('input', { required: true, maxlength: 40, placeholder: 'Laboratorio 2' });
  const error = h('p', { class: 'error', role: 'alert' });

  async function quitar(s) {
    if (!(await confirmar('Eliminar sección', `«${s.nombre}» dejará de estar disponible para los estudiantes.`, 'Eliminar sección'))) return;
    try { await eliminarSeccion(s.id); aviso('Sección eliminada'); recargar(); } catch (e) { aviso(e.message, 'error'); }
  }

  return [
    encabezado('Mi perfil'),
    h('div', { class: 'perfil' },
      h('section', { class: 'panel' }, avatar(sesion.nombre), h('h2', {}, sesion.nombre),
        ficha([['Correo', sesion.correo], ['Rol', 'Profesor'], ['Departamento', profesor?.departamento], ['Oficina', profesor?.oficina], ['A cargo de', `${plural(secciones.length, 'sección', 'secciones')}, ${plural(total, 'estudiante', 'estudiantes')}`]])),
      h('div', { class: 'perfil-secciones' },
        h('section', { class: 'sesiones' }, h('h2', {}, 'Secciones a cargo'), secciones.length
          ? secciones.map((s) => h('article', { class: 'sesion' }, h('h3', {}, s.nombre),
            h('p', { class: 'ayuda' }, `${s.horario}. ${s.sala}.`),
            h('p', {}, s.estudiantes ? `${plural(s.estudiantes, 'estudiante', 'estudiantes')}, promedio ${nota(s.promedio)}` : 'Todavía sin estudiantes'),
            h('div', { class: 'acciones' }, h('a', { class: 'boton-enlace', href: enlace('profesor', 'metricas', s.id), 'aria-label': `Ver métricas de ${s.nombre}` }, 'Ver métricas'),
              !s.estudiantes && h('button', { type: 'button', class: 'boton-enlace peligro', 'aria-label': `Eliminar ${s.nombre}`, onclick: () => quitar(s) }, 'Eliminar'))))
          : vacio('No tienes secciones', 'Agrega la primera para que tus estudiantes puedan elegirla.')),
        h('form', {
          class: 'formulario',
          onsubmit: async (e) => {
            e.preventDefault();
            error.textContent = '';
            try {
              if (![nombre, horario, sala].every((x) => x.value.trim())) throw new Error('Completa el nombre, el horario y la sala.');
              await agregarSeccion(sesion.id, { nombre: nombre.value, horario: horario.value, sala: sala.value });
              aviso('Sección agregada');
              recargar();
            } catch (err) { error.textContent = err.message; }
          },
        }, h('h2', {}, 'Agregar sección'), campo('Nombre', nombre), h('div', { class: 'fila' }, campo('Horario', horario), campo('Sala', sala)), error,
        h('button', { class: 'boton boton-principal' }, 'Agregar sección')))),
  ];
}

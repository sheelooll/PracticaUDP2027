import { h, campo, opciones } from '../../core/dom.js';
import { aviso, encabezado } from '../../core/ui.js';
import { avatar, ficha } from '../../components/perfil.js';
import { cambiarSeccion, perfilEstudiante } from '../../services/perfilService.js';

export async function perfil({ sesion, recargar }) {
  const { estudiante, secciones, profesores } = await perfilEstudiante(sesion.id);
  const seccion = secciones.find((s) => s.id === estudiante.seccionId);
  const profesor = profesores.find((p) => p.id === seccion?.profesorId);

  const selProfesor = h('select', { required: true }, opciones([['', 'Elige a tu profesor'], ...profesores.map((p) => [p.id, p.nombre])]));
  const selSeccion = h('select', { required: true });
  selProfesor.value = profesor?.id ?? '';
  function pintarSecciones(valor = '') {
    const suyas = secciones.filter((s) => s.profesorId === selProfesor.value);
    selSeccion.replaceChildren(...opciones([['', selProfesor.value ? 'Elige tu sección' : 'Primero elige a tu profesor'], ...suyas.map((s) => [s.id, `${s.nombre} (${s.horario})`])]));
    selSeccion.disabled = !selProfesor.value;
    // Con una sola sección no hay nada que elegir
    selSeccion.value = suyas.some((s) => s.id === valor) ? valor : suyas.length === 1 ? suyas[0].id : '';
  }
  selProfesor.addEventListener('input', () => pintarSecciones());
  pintarSecciones(seccion?.id);

  return [
    encabezado('Mi perfil'),
    h('div', { class: 'perfil' },
      h('section', { class: 'panel' }, avatar(sesion.nombre), h('h2', {}, sesion.nombre),
        ficha([['Correo', sesion.correo], ['Rol', 'Estudiante'], ['Sección', seccion?.nombre ?? 'Sin asignar'], ['Horario', seccion?.horario], ['Sala', seccion?.sala],
          ['Profesor a cargo', profesor?.nombre ?? 'Sin asignar'], ['Correo del profesor', profesor?.correo]])),
      h('form', {
        class: 'formulario',
        onsubmit: async (e) => {
          e.preventDefault();
          try { await cambiarSeccion(sesion.id, selSeccion.value); aviso('Sección guardada'); recargar(); } catch (err) { aviso(err.message, 'error'); }
        },
      }, h('h2', {}, 'Tu sección'), campo('Profesor a cargo', selProfesor), campo('Sección', selSeccion, { ayuda: 'Tus notas y tu Elo se conservan al cambiar de sección.' }),
      h('button', { class: 'boton boton-principal' }, 'Guardar sección'))),
  ];
}

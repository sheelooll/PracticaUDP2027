import { h, campo, opciones } from '../../core/dom.js';
import { aviso, encabezado, modal } from '../../core/ui.js';
import { ir } from '../../core/router.js';
import { respuestasDe, revisarSintaxis, CONSTRUCCIONES } from '../../core/verificador.js';
import { TIPOS, USOS, DIFICULTADES, listarOntologia, obtenerEjercicio, guardarEjercicio } from '../../services/ejercicioService.js';
import { listarDocumentos } from '../../services/documentoService.js';
import { estadoIA, generarEjercicio } from '../../services/iaService.js';
import { crearArbol } from '../../components/ontologia.js';
import { crearEditor } from '../../components/editor.js';
import { crearArrastre } from '../../components/arrastre.js';
import { crearExplicacion } from '../../components/explicacion.js';
import { bloqueCodigo } from '../../components/python.js';

export async function crear({ sesion, params: [id] }) {
  const [ontologia, documentos, existente] = await Promise.all([listarOntologia(), listarDocumentos(), id ? obtenerEjercicio(id) : null]);
  if (id && !existente) { aviso('Ese ejercicio ya no existe.', 'error'); ir('profesor', 'banco'); return h('div'); }

  const d = existente ?? { nombre: '', tema: 'variables', subtema: ontologia[0].subtemas[0], tipo: 'arrastre', uso: 'clase', dificultad: 1, enunciado: '', contenido: null };
  const temas = crearArbol({
    ontologia,
    onElegir: (t, s) => { d.tema = t; d.subtema = s ?? ontologia.find((x) => x.id === t).subtemas[0]; pintarArbol(); },
  });
  const arbol = h('div', { class: 'lateral' }, h('h2', {}, 'Tema'), temas.el);
  const pintarArbol = () => temas.pintar({ tema: d.tema, subtema: d.subtema });

  const nombre = h('input', { required: true, maxlength: 80, value: d.nombre, placeholder: 'Por ejemplo: Suma de pares' });
  const enunciado = h('textarea', { required: true, rows: 3, value: d.enunciado, placeholder: 'Qué debe lograr el estudiante' });
  const uso = h('select', { value: d.uso }, opciones(Object.entries(USOS)));
  const dificultad = h('select', { value: d.dificultad }, opciones(Object.entries(DIFICULTADES)));
  const zona = h('div', { class: 'zona-tipo' });
  const error = h('p', { class: 'error', role: 'alert' });
  let editorTipo;

  function pintarTipo(contenido) {
    editorTipo = EDITORES[d.tipo](contenido);
    zona.replaceChildren(...editorTipo.nodos);
    // El código explicado es material de estudio: no se usa en tests.
    uso.disabled = d.tipo === 'explicacion';
    if (uso.disabled) uso.value = 'clase';
  }
  const tipos = h('fieldset', { class: 'tipos' }, h('legend', {}, 'Tipo de ejercicio'));
  const pintarTipos = () => tipos.replaceChildren(tipos.firstElementChild, ...Object.entries(TIPOS).map(([valor, t]) =>
    h('label', { class: 'tipo' }, h('input', { type: 'radio', name: 'tipo', value: valor, checked: d.tipo === valor, onchange: () => { d.tipo = valor; pintarTipo(null); } }),
      h('span', {}, h('strong', {}, t.nombre), h('small', {}, t.detalle)))));

  function leer() {
    const contenido = editorTipo.leer();
    return { ...d, nombre: nombre.value.trim(), enunciado: enunciado.value.trim(), uso: uso.value, dificultad: Number(dificultad.value), contenido };
  }
  const intentar = (accion) => async () => {
    error.textContent = '';
    try { await accion(); } catch (e) { error.textContent = e.message; error.scrollIntoView({ block: 'nearest' }); }
  };

  const formulario = h('form', {
    class: 'formulario',
    onsubmit: (e) => {
      e.preventDefault();
      intentar(async () => {
        if (!nombre.value.trim() || !enunciado.value.trim()) throw new Error('Completa el nombre y el enunciado.');
        await guardarEjercicio(leer(), sesion.id);
        aviso(existente ? 'Cambios guardados' : 'Ejercicio guardado en el banco');
        ir('profesor', 'banco');
      })();
    },
  },
  campo('Nombre', nombre),
  h('div', { class: 'fila' }, campo('Se usará en', uso, { ayuda: 'Los de Control y Solemne solo se ven dentro de un test. El código explicado es siempre para clase.' }), campo('Dificultad', dificultad)),
  tipos, campo('Enunciado', enunciado), zona, error,
  h('div', { class: 'acciones' },
    h('button', { class: 'boton boton-principal' }, existente ? 'Guardar cambios' : 'Guardar ejercicio'),
    h('button', { type: 'button', class: 'boton', onclick: intentar(() => vistaPrevia(leer())) }, 'Vista previa')));

  pintarArbol();
  pintarTipos();
  pintarTipo(d.contenido);

  return [
    encabezado(existente ? 'Editar ejercicio' : 'Crear ejercicio', existente ? existente.nombre : 'Elige un tema de Python, define el tipo y escribe el contenido.'),
    h('div', { class: 'crear' }, arbol, formulario, panelIA()),
  ];

  function panelIA() {
    const instrucciones = h('textarea', { rows: 4, placeholder: 'Por ejemplo: usa un contexto de deportes y evita las listas' });
    const base = h('select', {}, opciones([['', 'Sin documento'], ...documentos.map((x) => [x.id, x.titulo])]));
    const boton = h('button', { type: 'button', class: 'boton boton-ancho' }, 'Cargar borrador de ejemplo');
    const estado = h('p', { class: 'ia-estado' }, 'Buscando el modelo…');
    const detalle = h('p', {}, 'Aquí generará el enunciado, el código y los casos de prueba. Por ahora carga un ejemplo del tema elegido y no usa tus indicaciones.');
    let textoBoton = boton.textContent;
    estadoIA().then((ia) => {
      if (!ia?.conectado) { estado.textContent = 'Sin conectar'; return; }
      estado.textContent = ia.modelo ? `Conectado: ${ia.modelo}` : 'Conectado';
      estado.classList.add('conectado');
      detalle.textContent = 'Genera el enunciado, el código y los casos de prueba con tus indicaciones. El código se ejecuta antes de mostrártelo. Tarda cerca de un minuto.';
      boton.textContent = textoBoton = 'Generar con IA';
    });
    boton.addEventListener('click', async () => {
      boton.disabled = true;
      boton.textContent = 'Generando…';
      error.textContent = '';
      try {
        const b = await generarEjercicio({ tema: d.tema, tipo: d.tipo, uso: uso.value, dificultad: Number(dificultad.value), documentoId: base.value || null, instrucciones: instrucciones.value });
        nombre.value = b.nombre;
        enunciado.value = b.enunciado;
        d.subtema = b.subtema;
        pintarArbol();
        pintarTipo(b.contenido);
        aviso(b.simulado ? 'Borrador de ejemplo cargado. Revísalo antes de guardar.' : 'Borrador generado por la IA. Revísalo antes de guardar.');
      } catch (e) { aviso(e.message, 'error'); }
      boton.disabled = false;
      boton.textContent = textoBoton;
    });
    return h('aside', { class: 'ia' }, h('h2', {}, 'Modelo de IA #1'), estado, detalle,
      campo('Documento base', base), campo('Indicaciones', instrucciones), boton);
  }
}

const EDITORES = {
  arrastre(c) {
    const editor = crearEditor({ valor: c?.codigo ?? 'total = {{0}}\nfor n in {{range(1, 6)}}:\n    total += n\nprint(total)', etiqueta: 'Código con espacios', minLineas: 8 });
    const distractores = h('input', { value: c?.distractores.join(' | ') ?? '', placeholder: 'range(5) | 1' });
    const salida = h('textarea', { rows: 2, class: 'mono', value: c?.salidaEsperada ?? '' });
    return {
      nodos: [
        h('div', { class: 'campo' }, h('h3', { class: 'etiqueta' }, 'Código'), h('p', { class: 'ayuda' }, 'Encierra entre llaves dobles lo que el estudiante debe arrastrar: ', h('code', {}, '{{range(1, 6)}}')), editor.el),
        campo('Fragmentos incorrectos', distractores, { ayuda: 'Sepáralos con una barra vertical |' }), campo('Salida del programa', salida)],
      leer() {
        if (!respuestasDe(editor.valor).length) throw new Error('Marca al menos un fragmento con llaves dobles, por ejemplo {{x}}.');
        return { codigo: editor.valor.trimEnd(), distractores: distractores.value.split('|').map((x) => x.trim()).filter(Boolean), salidaEsperada: salida.value.trimEnd() };
      },
    };
  },
  explicacion(c) {
    const guardadas = new Map(c?.lineas.map((l) => [l.codigo, l.explicacion]));
    const lista = h('div', { class: 'referencias' });
    const salida = h('textarea', { rows: 2, class: 'mono', value: c?.salidaEsperada ?? '' });
    const lineas = () => editor.valor.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
    const pintar = () => lista.replaceChildren(...lineas().map((l) => h('label', { class: 'referencia-linea' }, h('code', {}, l),
      h('input', { value: guardadas.get(l) ?? '', placeholder: 'Qué hace esta línea', oninput: (e) => guardadas.set(l, e.target.value) }))));
    const editor = crearEditor({ valor: c?.lineas.map((l) => l.codigo).join('\n') ?? 'x = 5\nprint(x)', etiqueta: 'Código explicado', minLineas: 6, onCambio: pintar });
    pintar();
    return {
      nodos: [h('div', { class: 'campo' }, h('h3', { class: 'etiqueta' }, 'Código'), editor.el),
        h('div', { class: 'campo' }, h('h3', { class: 'etiqueta' }, 'Explicación de cada línea'), h('p', { class: 'ayuda' }, 'El estudiante la verá junto al código.'), lista), campo('Salida del programa', salida)],
      leer() {
        const datos = lineas().map((codigo) => ({ codigo, explicacion: (guardadas.get(codigo) ?? '').trim().replace(/\.$/, '') }));
        if (!datos.length) throw new Error('Escribe el código que vas a explicar.');
        const falta = datos.findIndex((l) => !l.explicacion);
        if (falta >= 0) throw new Error(`Falta la explicación de la línea ${falta + 1}.`);
        return { lineas: datos, salidaEsperada: salida.value.trimEnd() };
      },
    };
  },
  'desde-cero'(c) {
    const inicial = crearEditor({ valor: c?.inicial ?? '# Escribe tu solución\n', etiqueta: 'Código inicial', minLineas: 5 });
    const solucion = crearEditor({ valor: c?.solucion ?? '', etiqueta: 'Solución de referencia', minLineas: 8 });
    const salida = h('textarea', { rows: 2, class: 'mono', value: c?.salidaEsperada ?? '' });
    const casos = h('textarea', { rows: 3, class: 'mono', value: c?.casos.map((x) => `${x.entrada} => ${x.salida}`).join('\n') ?? '', placeholder: 'promedio([7.0]) => 7.0' });
    const marcas = Object.entries(CONSTRUCCIONES).map(([k, v]) => h('label', { class: 'marca-opcion' }, h('input', { type: 'checkbox', value: k, checked: (c?.requiere ?? ['print']).includes(k) }), v.nombre));
    return {
      nodos: [h('div', { class: 'campo' }, h('h3', { class: 'etiqueta' }, 'Código inicial'), inicial.el),
        h('div', { class: 'campo' }, h('h3', { class: 'etiqueta' }, 'Solución de referencia'), solucion.el),
        h('fieldset', { class: 'marcas' }, h('legend', {}, 'La solución debe usar'), marcas),
        campo('Salida esperada', salida), campo('Casos de prueba', casos, { ayuda: 'Uno por línea: llamada => resultado. Se ejecutarán cuando exista el backend.' })],
      leer() {
        const requiere = marcas.map((m) => m.firstElementChild).filter((x) => x.checked).map((x) => x.value);
        if (!solucion.valor.trim()) throw new Error('Escribe la solución de referencia.');
        const [e] = revisarSintaxis(solucion.valor);
        if (e) throw new Error(`Solución de referencia, línea ${e.linea}: ${e.mensaje}.`);
        if (!requiere.length) throw new Error('Marca al menos una construcción que la solución deba usar.');
        const filas = casos.value.split('\n').filter((l) => l.trim());
        if (filas.some((l) => !l.includes('=>'))) throw new Error('Cada caso de prueba necesita «=>» entre la llamada y el resultado.');
        return {
          inicial: inicial.valor.trimEnd(), solucion: solucion.valor.trimEnd(), requiere, salidaEsperada: salida.value.trimEnd(),
          casos: filas.map((l) => { const i = l.lastIndexOf('=>'); return { entrada: l.slice(0, i).trim(), salida: l.slice(i + 2).trim() }; }),
        };
      },
    };
  },
};

export function vistaPrevia(e) {
  const c = e.contenido;
  const cuerpo = {
    arrastre: () => crearArrastre({ contenido: c }).el,
    explicacion: () => crearExplicacion({ contenido: c }).el,
    'desde-cero': () => [h('h3', {}, 'Código inicial'), bloqueCodigo(c.inicial), h('h3', {}, 'Solución de referencia'), bloqueCodigo(c.solucion),
      c.casos.length > 0 && [h('h3', {}, 'Casos de prueba'), h('ul', { class: 'casos' }, c.casos.map((x) => h('li', {}, h('code', {}, x.entrada), ' devuelve ', h('code', {}, x.salida))))]],
  }[e.tipo]();
  modal(e.nombre || 'Vista previa', () => h('div', { class: 'previa' }, h('p', {}, e.enunciado), cuerpo,
    c.salidaEsperada && [h('h3', {}, 'Salida'), h('pre', { class: 'visor-texto' }, c.salidaEsperada)]), { ancho: true });
}

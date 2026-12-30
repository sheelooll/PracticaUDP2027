/**
 * Crea elementos sin innerHTML: el texto de usuarios siempre entra como texto,
 * nunca como HTML.
 */
export function h(etiqueta, props = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(props ?? {})) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (clave.startsWith('on')) el.addEventListener(clave.slice(2).toLowerCase(), valor);
    else if (clave === 'class') el.className = valor;
    else if (clave === 'style') for (const [p, v] of Object.entries(valor)) el.style.setProperty(p, v);
    else if (clave === 'value') el.value = valor;
    else if (valor === true) el.setAttribute(clave, '');
    else el.setAttribute(clave, valor);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  // value de <select> solo tiene efecto cuando ya existen sus opciones
  if (etiqueta === 'select' && props?.value !== undefined) el.value = props.value;
  return el;
}

let contador = 0;
export const idUnico = (prefijo) => `${prefijo}-${++contador}`;

/** Campo de formulario: etiqueta, control, ayuda y error asociados. */
export function campo(etiqueta, control, { ayuda } = {}) {
  control.id ||= idUnico('campo');
  const nodoAyuda = ayuda ? h('p', { class: 'ayuda', id: `${control.id}-ayuda` }, ayuda) : null;
  if (nodoAyuda) control.setAttribute('aria-describedby', nodoAyuda.id);
  return h('div', { class: 'campo' }, h('label', { for: control.id }, etiqueta), control, nodoAyuda);
}

export const opciones = (pares) => pares.map(([valor, texto]) => h('option', { value: valor }, texto));

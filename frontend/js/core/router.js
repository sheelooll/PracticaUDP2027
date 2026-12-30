/** Rutas con hash: #/rol/seccion/param1/param2. No recarga la página. */
export const ir = (...partes) => { location.hash = `#/${partes.map(encodeURIComponent).join('/')}`; };
export const enlace = (...partes) => `#/${partes.map(encodeURIComponent).join('/')}`;

export function leerRuta() {
  const [rol = '', seccion = '', ...params] = location.hash.replace(/^#\/?/, '').split('/').map((p) => {
    try { return decodeURIComponent(p); } catch { return ''; }
  });
  return { rol, seccion, params };
}

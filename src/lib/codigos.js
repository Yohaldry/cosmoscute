// Códigos de producto por categoría: prefijo de la categoría + 4 dígitos consecutivos.
// Ej.: la categoría PAPELERÍA tiene el prefijo "CCU-PAP-", así que sus productos son
// CCU-PAP-0001, CCU-PAP-0002, ...
// Este archivo no depende de Firebase para poder usarlo también en scripts.

const normalizar = (t = '') => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

/** Prefijo de la categoría (campo idpersonalizado). Si no tiene, se arma uno con sus 3 primeras letras. */
export function prefijoCategoria(categorias = [], nombreCategoria = '') {
  const objetivo = normalizar(nombreCategoria);
  const cat = categorias.find((c) => normalizar(c.nombre) === objetivo);
  let prefijo = normalizar(cat?.idpersonalizado || '');
  if (!prefijo) {
    const letras = objetivo.replace(/[^A-Z]/g, '').slice(0, 3) || 'GEN';
    prefijo = `CCU-${letras.padEnd(3, 'X')}-`;
  }
  return prefijo.endsWith('-') ? prefijo : `${prefijo}-`;
}

/** Número consecutivo de un código (CCU-PAP-0012 → 12) si pertenece al prefijo; si no, 0. */
export function numeroDeCodigo(codigo, prefijo) {
  const c = normalizar(codigo);
  if (!c.startsWith(prefijo)) return 0;
  const n = parseInt(c.slice(prefijo.length), 10);
  return Number.isFinite(n) ? n : 0;
}

export const formatearCodigo = (prefijo, numero) => `${prefijo}${String(numero).padStart(4, '0')}`;

/** Mayor consecutivo usado hoy en el inventario para un prefijo. */
export function maximoUsado(inventario = [], prefijo) {
  return inventario.reduce((max, p) => Math.max(max, numeroDeCodigo(p.codigo, prefijo)), 0);
}

// Fecha de creación aproximada para ordenar los productos antiguos
function marcaDeTiempo(p) {
  const f = p.createdAt;
  if (f?.seconds) return f.seconds * 1000;
  if (typeof f?.toMillis === 'function') return f.toMillis();
  if (f instanceof Date) return f.getTime();
  const texto = p.fechaIngreso || p.fentrada || '';
  const m = String(texto).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
  return Number.MAX_SAFE_INTEGER;
}

/**
 * Plan para asignar código a los productos que no tienen.
 * Se respetan los códigos existentes y se continúa la numeración de cada categoría,
 * en orden de antigüedad (y luego por nombre).
 * Devuelve [{ id, nombre, categoria, codigo }] y el último número usado por prefijo.
 */
export function planearCodigos(inventario = [], categorias = []) {
  const ultimos = {};
  const sinCodigo = [];
  for (const p of inventario) {
    const prefijo = prefijoCategoria(categorias, p.categoria);
    ultimos[prefijo] = Math.max(ultimos[prefijo] || 0, maximoUsado([p], prefijo));
    if (!p.codigo) sinCodigo.push({ ...p, prefijo });
  }
  sinCodigo.sort((a, b) => marcaDeTiempo(a) - marcaDeTiempo(b) || String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'));
  const asignaciones = sinCodigo.map((p) => {
    ultimos[p.prefijo] = (ultimos[p.prefijo] || 0) + 1;
    return { id: p.id, nombre: p.nombre, categoria: p.categoria, codigo: formatearCodigo(p.prefijo, ultimos[p.prefijo]) };
  });
  return { asignaciones, ultimos };
}

// Actividad de la tienda de un dropshipper: cuándo alguien abre su link, mira un producto
// o agrega algo al carrito. Se guarda en "eventos_drop/{uidDropshipper}/lista" y solo el
// dropshipper dueño (y el admin) puede leerla. Alimenta su campana y su resumen.
import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore/lite';
import { db } from '../firebaseTienda';

const TIPOS = ['visita', 'producto', 'carrito'];

const idSesion = (() => {
  try {
    let id = sessionStorage.getItem('cosmos_visitante_id');
    if (!id) { id = `${Date.now()}-${Math.random().toString(36).slice(2)}`; sessionStorage.setItem('cosmos_visitante_id', id); }
    return id;
  } catch { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
})();

/** Una sola vez por sesión y clave (no se repite la visita al recargar). */
function primeraVez(clave) {
  try {
    if (sessionStorage.getItem(clave)) return false;
    sessionStorage.setItem(clave, '1');
  } catch { /* sin almacenamiento */ }
  return true;
}

/**
 * Registra un movimiento en la tienda de un dropshipper.
 * tipo: 'visita' (abrió el link), 'producto' (abrió un producto) o 'carrito' (lo agregó).
 */
export function registrarEventoDrop(uid, slug, tipo, { producto = '', productoId = '', cantidad = 0 } = {}) {
  if (!uid || !TIPOS.includes(tipo)) return;
  if (tipo === 'visita' && !primeraVez(`ev-visita-${slug}`)) return;
  if (tipo === 'producto' && !primeraVez(`ev-prod-${slug}-${productoId}`)) return;
  addDoc(collection(db, 'eventos_drop', uid, 'lista'), {
    tipo, slug: String(slug || '').slice(0, 40), sesion: idSesion,
    producto: String(producto || '').slice(0, 120), productoId: String(productoId || '').slice(0, 60),
    cantidad: Math.max(0, Math.min(999, Number(cantidad) || 0)), fecha: serverTimestamp(),
  }).catch(() => {});
}

/** Lo más reciente de la tienda del dropshipper (para su campana y su resumen). */
export async function leerEventosDrop(uid, n = 300) {
  const snap = await getDocs(query(collection(db, 'eventos_drop', uid, 'lista'), orderBy('fecha', 'desc'), limit(n)));
  return snap.docs.map((d) => {
    const x = d.data();
    return { id: d.id, ...x, ms: x.fecha?.toMillis ? x.fecha.toMillis() : x.fecha?.seconds ? x.fecha.seconds * 1000 : Date.now() };
  });
}

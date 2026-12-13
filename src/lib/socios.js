// Mayoristas y dropshippers (lado de la tienda, Firestore lite).
import { doc, getDoc, getDocs, setDoc, collection, query, where, serverTimestamp } from 'firebase/firestore/lite';
import { db } from '../firebaseTienda';

export const MINIMO_MAYORISTA = 200000;
export const TIPOS_SOCIO = {
  mayorista: { titulo: 'Mayorista', emoji: '📦', campo: 'mayorista' },
  dropshipping: { titulo: 'Dropshipping', emoji: '🚀', campo: 'dropshipper' },
};

export async function leerConfigSocios() {
  const snap = await getDoc(doc(db, 'config_socios', 'general')).catch(() => null);
  const d = snap?.exists() ? snap.data() : {};
  return {
    minimoMayorista: Number(d.minimoMayorista) || MINIMO_MAYORISTA,
    terminosMayorista: d.terminosMayorista || '',
    terminosDropshipping: d.terminosDropshipping || '',
  };
}

/** Estado de las postulaciones del cliente: { mayorista: {...}|null, dropshipping: {...}|null } */
export async function leerSolicitudes(uid) {
  const [m, d] = await Promise.all(['mayorista', 'dropshipping'].map((t) => getDoc(doc(db, 'solicitudes', `${uid}_${t}`)).catch(() => null)));
  return { mayorista: m?.exists() ? m.data() : null, dropshipping: d?.exists() ? d.data() : null };
}

export async function postular(uid, perfil, tipo, extra = {}) {
  await setDoc(doc(db, 'solicitudes', `${uid}_${tipo}`), {
    uid, tipo,
    estado: 'pendiente',
    nombre: `${perfil.nombre} ${perfil.apellido}`.trim(),
    telefono: perfil.telefono,
    correo: perfil.correo,
    foto: perfil.foto || '',
    tipoDocumento: perfil.tipoDocumento || '',
    documento: perfil.documento || '',
    ciudad: (perfil.direcciones || [])[perfil.direccionPrincipal || 0]?.ciudad || '',
    aceptoTerminos: true,
    ...extra,
    fecha: serverTimestamp(),
  });
}

/** Precios especiales por producto: { [inventarioId]: { mayorista, dropshipping } } (solo socios aprobados). */
export async function leerPreciosSocios() {
  const snap = await getDocs(collection(db, 'precios_socios'));
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
}

export async function leerPedidosDe(campo, uid) {
  const snap = await getDocs(query(collection(db, 'pedidos'), where(campo, '==', uid)));
  return snap.docs.map((d) => ({ firebaseId: d.id, ...d.data() }))
    .sort((a, b) => fechaDe(b) - fechaDe(a));
}

export const fechaDe = (p) => {
  const f = p?.fechaCreacion;
  if (!f) return 0;
  if (typeof f.toMillis === 'function') return f.toMillis();
  if (f.seconds) return f.seconds * 1000;
  return new Date(f).getTime() || 0;
};

export const ESTADOS_PEDIDO = {
  recibido: { texto: 'Recibido', clase: 'bg-cielo-100 text-cielo-400' },
  pendiente: { texto: 'Pendiente de pago', clase: 'bg-limon-100 text-durazno-500' },
  pagado: { texto: 'Pagado · en preparación', clase: 'bg-lavanda-100 text-lavanda-600' },
  enviado: { texto: 'Enviado / finalizado', clase: 'bg-menta-100 text-menta-600' },
  cancelado: { texto: 'Cancelado', clase: 'bg-chicle-100 text-chicle-600' },
};
export const POR_RECIBIR = ['recibido', 'pendiente', 'pagado'];

// ───────── Dropshipping ─────────
export const limpiarSlug = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);

export async function leerTiendaDrop(slug) {
  const snap = await getDoc(doc(db, 'tiendas_drop', slug));
  return snap.exists() ? { slug: snap.id, ...snap.data() } : null;
}

export async function guardarTiendaDrop(slug, datos) {
  await setDoc(doc(db, 'tiendas_drop', slug), { ...datos, actualizado: serverTimestamp() }, { merge: true });
}

/** Ganancia de un pedido de dropshipping: la guardada por Cosmos o un estimado con los precios base actuales. */
export function gananciaPedido(pedido, precios = {}) {
  if (typeof pedido.gananciaDrop === 'number') return { monto: pedido.gananciaDrop, estimada: false };
  const monto = (pedido.productos || []).reduce((s, it) => {
    const base = Number(it.precioBase ?? precios[it.inventarioId]?.dropshipping) || 0;
    return s + Math.max(0, (Number(it.price) || 0) - base) * (Number(it.quantity) || 1);
  }, 0);
  return { monto, estimada: true };
}

export async function leerPagosDrop(uid) {
  const snap = await getDocs(query(collection(db, 'pagos_drop'), where('uid', '==', uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

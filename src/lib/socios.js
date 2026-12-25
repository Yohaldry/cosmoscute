// Mayoristas y dropshippers (lado de la tienda, Firestore lite).
import { doc, getDoc, getDocs, setDoc, collection, query, where, serverTimestamp } from 'firebase/firestore/lite';
import { db } from '../firebaseTienda';
import { MINIMO_MAYORISTA, fechaDe } from './sociosComun';

export { MINIMO_MAYORISTA, fechaDe, ESTADOS_PEDIDO, POR_RECIBIR, gananciaPedido, precioBaseDrop, PEDIDOS_PARA_BONO, grupoEstado, infoEstado, estaEnCurso, estaEntregado } from './sociosComun';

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

/** Porcentaje extra de ganancia de cada dropshipper: { [uid]: porcentaje }. Lo define la administradora. */
export async function leerBonosDrop() {
  const snap = await getDoc(doc(db, 'config_socios', 'bonos_drop')).catch(() => null);
  return snap?.exists() ? snap.data().porUid || {} : {};
}

/**
 * Productos (y combos) que la administradora activó para cada tipo de socio: { [id]: true }.
 * Mayoristas y dropshippers tienen listas separadas. null si aún no se ha configurado
 * (entonces vale todo lo que tenga precio para ese socio).
 */
export async function leerHabilitados(campo = 'dropshipping') {
  const nombre = campo === 'mayorista' ? 'mayorista_habilitados' : 'drop_habilitados';
  const snap = await getDoc(doc(db, 'config_socios', nombre)).catch(() => null);
  return snap?.exists() ? snap.data().ids || {} : null;
}
export const leerHabilitadosDrop = () => leerHabilitados('dropshipping');
export const habilitadoDrop = (habilitados, id, precio = 1) => (habilitados ? habilitados[id] === true : Number(precio) > 0);

/** Un combo del panel con forma de producto, para los catálogos de dropshipping (clave combo-<id>). */
export const comboComoProducto = (c) => ({
  id: `combo-${c.id}`, esCombo: true, combo: c,
  nombre: c.titulo, categoria: 'Combos', codigo: '',
  img: c.imagen || c.fotos[0] || '', img1: c.imagen ? c.fotos[0] : c.fotos[1],
  descripcion: `Incluye: ${c.incluidos.join(', ')}.${c.descripcion ? ` ${c.descripcion}` : ''}`,
  precio: c.precio, udisponibles: c.disponibles, reservado: 0, estado: true,
});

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

// ───────── Dropshipping ─────────
export const limpiarSlug = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);

export async function leerTiendaDrop(slug) {
  const snap = await getDoc(doc(db, 'tiendas_drop', slug));
  return snap.exists() ? { slug: snap.id, ...snap.data() } : null;
}

export async function guardarTiendaDrop(slug, datos) {
  await setDoc(doc(db, 'tiendas_drop', slug), { ...datos, actualizado: serverTimestamp() }, { merge: true });
}

export async function leerPagosDrop(uid) {
  const snap = await getDocs(query(collection(db, 'pagos_drop'), where('uid', '==', uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ───────── Datos bancarios del dropshipper (privados: solo él y el administrador) ─────────
export const TIPOS_CUENTA = ['Ahorros', 'Corriente', 'Nequi', 'Daviplata'];

export async function leerDatosBancarios(uid) {
  const s = await getDoc(doc(db, 'datos_bancarios', uid));
  return s.exists() ? s.data() : null;
}

export async function guardarDatosBancarios(uid, datos) {
  await setDoc(doc(db, 'datos_bancarios', uid), { ...datos, uid, actualizado: serverTimestamp() });
}

/** Datos de la cuenta (banco, número, titular y documento). El certificado no es obligatorio aquí. */
export const datosBancariosCompletos = (d) =>
  !!(d && d.banco?.trim() && d.tipoCuenta && String(d.numero || '').trim() && d.titular?.trim() && String(d.documento || '').trim());

/** Para retirar ganancias sí se exige el certificado bancario. */
export const listoParaRetirar = (d) => datosBancariosCompletos(d) && !!d.certificado?.datos;

/** Hasta cuándo vio el dropshipper la actividad de su tienda (visitas, carrito). */
export async function guardarEventosVistos(uid, ms) {
  await setDoc(doc(db, 'clientes', uid), { eventosVistosHasta: ms }, { merge: true });
}

/** Guarda qué estado de cada pedido ya vio el socio (para sus notificaciones). */
export async function guardarAvisosVistos(uid, vistos) {
  await setDoc(doc(db, 'clientes', uid), { avisosVistos: vistos }, { merge: true });
}

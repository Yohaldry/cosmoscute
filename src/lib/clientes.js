// Cuentas de clientes de la tienda pública: inicio de sesión con correo o celular + contraseña.
// firebase/auth se descarga solo cuando hace falta (quien solo mira la tienda no lo carga).
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore/lite';
import { db } from '../firebaseTienda';
import { app } from '../firebaseApp';

const MARCA_SESION = 'cosmos_cliente_sesion';

let cargaAuth = null;
/** Carga firebase/auth una sola vez y devuelve { m: módulo, auth }. */
export function cargarAuth() {
  if (!cargaAuth) {
    cargaAuth = import('firebase/auth').then((m) => ({ m, auth: m.getAuth(app) }));
  }
  return cargaAuth;
}

export const haySesionGuardada = () => {
  try { return localStorage.getItem(MARCA_SESION) === '1'; } catch { return false; }
};
const marcarSesion = (si) => {
  try { if (si) localStorage.setItem(MARCA_SESION, '1'); else localStorage.removeItem(MARCA_SESION); } catch { /* nada */ }
};

export const esCorreo = (t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(t || '').trim());
/** Celular colombiano: últimos 10 dígitos. */
export const normalizarTelefono = (t) => String(t || '').replace(/\D/g, '').slice(-10);
export const telefonoValido = (t) => /^3\d{9}$/.test(normalizarTelefono(t));

async function sha256(texto) {
  const datos = new TextEncoder().encode(texto);
  const hash = await crypto.subtle.digest('SHA-256', datos);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
// El celular no se guarda a la vista en el índice de acceso: el documento se llama con su huella.
const refAccesoTelefono = async (tel) => doc(db, 'accesos', await sha256(`tel:${normalizarTelefono(tel)}`));

/**
 * Averigua con qué correo entra una persona a partir de lo que escribió (correo o celular).
 * Devuelve { correo, registrado } — con correo no se sabe si está registrado hasta probar la clave.
 */
export async function identificar(texto) {
  const valor = String(texto || '').trim();
  if (esCorreo(valor)) return { correo: valor.toLowerCase(), registrado: null };
  if (!telefonoValido(valor)) throw new Error('Escribe un correo o un celular de 10 dígitos (empieza por 3).');
  const snap = await getDoc(await refAccesoTelefono(valor));
  return snap.exists() ? { correo: snap.data().correo, registrado: true, telefono: normalizarTelefono(valor) } : { registrado: false, telefono: normalizarTelefono(valor) };
}

export async function iniciarSesion(correo, clave) {
  const { m, auth } = await cargarAuth();
  await m.setPersistence(auth, m.browserLocalPersistence);
  const cred = await m.signInWithEmailAndPassword(auth, correo.trim().toLowerCase(), clave);
  marcarSesion(true);
  return cred.user;
}

export async function registrarCliente({ nombre, apellido, telefono, correo, clave }) {
  const tel = normalizarTelefono(telefono);
  const ref = await refAccesoTelefono(tel);
  if ((await getDoc(ref)).exists()) {
    const e = new Error('Ese celular ya tiene una cuenta. Inicia sesión con él.');
    e.code = 'cosmos/telefono-registrado';
    throw e;
  }
  const { m, auth } = await cargarAuth();
  await m.setPersistence(auth, m.browserLocalPersistence);
  const cred = await m.createUserWithEmailAndPassword(auth, correo.trim().toLowerCase(), clave);
  marcarSesion(true);
  const uid = cred.user.uid;
  await m.updateProfile(cred.user, { displayName: `${nombre} ${apellido}`.trim() }).catch(() => {});
  await setDoc(doc(db, 'clientes', uid), {
    uid,
    nombre: nombre.trim().toUpperCase(),
    apellido: apellido.trim().toUpperCase(),
    telefono: tel,
    correo: correo.trim().toLowerCase(),
    foto: '',
    direcciones: [],
    direccionPrincipal: 0,
    creado: serverTimestamp(),
    actualizado: serverTimestamp(),
  });
  await setDoc(ref, { uid, correo: correo.trim().toLowerCase() });
  return cred.user;
}

export async function recuperarClaveCliente(correo) {
  const { m, auth } = await cargarAuth();
  auth.languageCode = 'es';
  await m.sendPasswordResetEmail(auth, correo.trim().toLowerCase());
}

export async function cerrarSesionCliente() {
  const { m, auth } = await cargarAuth();
  await m.signOut(auth);
  marcarSesion(false);
}

export async function leerPerfil(uid) {
  const snap = await getDoc(doc(db, 'clientes', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/** Guarda el perfil. Si cambió el celular, actualiza también el índice para entrar con él. */
export async function guardarPerfil(uid, anterior, datos) {
  const limpio = { ...datos };
  delete limpio.mayorista; delete limpio.dropshipper; delete limpio.id;
  if (limpio.telefono) limpio.telefono = normalizarTelefono(limpio.telefono);
  if (limpio.telefono && limpio.telefono !== anterior?.telefono) {
    const nueva = await refAccesoTelefono(limpio.telefono);
    const ocupada = await getDoc(nueva);
    if (ocupada.exists() && ocupada.data().uid !== uid) throw new Error('Ese celular ya está registrado en otra cuenta.');
    await setDoc(nueva, { uid, correo: anterior?.correo || limpio.correo });
    if (anterior?.telefono) await deleteDoc(await refAccesoTelefono(anterior.telefono)).catch(() => {});
  }
  await setDoc(doc(db, 'clientes', uid), { ...limpio, actualizado: serverTimestamp() }, { merge: true });
}

/** Lo mínimo para comprar: foto, correo, celular y (si es a domicilio) una dirección. */
export function faltantesCompra(perfil, { conDireccion = true } = {}) {
  const falta = [];
  if (!perfil) return ['perfil'];
  if (!perfil.foto) falta.push('foto de perfil');
  if (!perfil.correo) falta.push('correo');
  if (!telefonoValido(perfil.telefono)) falta.push('celular');
  if (conDireccion && !(perfil.direcciones || []).some((d) => d?.direccion && d?.ciudad)) falta.push('dirección');
  return falta;
}

/** Para postularse como mayorista o dropshipper el perfil debe estar completo. */
export function faltantesSocio(perfil) {
  const falta = faltantesCompra(perfil);
  if (!perfil) return falta;
  if (!perfil.nombre || !perfil.apellido) falta.push('nombre completo');
  if (!perfil.tipoDocumento || !String(perfil.documento || '').trim()) falta.push('documento de identidad');
  if (!perfil.fechaNacimiento) falta.push('fecha de nacimiento');
  return falta;
}

export const direccionElegida = (perfil, i = perfil?.direccionPrincipal ?? 0) =>
  (perfil?.direcciones || [])[i] || (perfil?.direcciones || [])[0] || null;

export function mensajeErrorCliente(error) {
  const c = error?.code || '';
  if (c === 'cosmos/telefono-registrado') return error.message;
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'El correo/celular o la contraseña no coinciden.';
  if (c.includes('email-already-in-use')) return 'Ese correo ya tiene una cuenta. Inicia sesión con él.';
  if (c.includes('weak-password')) return 'La contraseña debe tener al menos 6 caracteres.';
  if (c.includes('invalid-email')) return 'El correo no es válido.';
  if (c.includes('too-many-requests')) return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
  if (c.includes('network')) return 'Sin conexión. Revisa tu internet.';
  return error?.message || 'Algo salió mal. Inténtalo de nuevo.';
}

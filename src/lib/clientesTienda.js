// Datos de los clientes de la tienda guardados por número de celular, para no volver a escribirlos.
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore/lite';
import { db } from '../firebaseTienda';

/** Deja solo los 10 dígitos del celular colombiano (quita +57, espacios y guiones). */
export function normalizarTelefono(valor) {
  const d = String(valor || '').replace(/\D/g, '');
  return d.length > 10 && d.startsWith('57') ? d.slice(-10) : d;
}
export const telefonoValido = (valor) => /^3\d{9}$/.test(normalizarTelefono(valor));

export async function buscarClientePorTelefono(telefono) {
  const tel = normalizarTelefono(telefono);
  if (!telefonoValido(tel)) return null;
  const snap = await getDoc(doc(db, 'clientes_tienda', tel)).catch(() => null);
  return snap?.exists() ? snap.data() : null;
}

/** Guarda o actualiza el cliente; la dirección usada queda de primera (máximo 4). */
export async function guardarClienteTienda(telefono, { nombre, apellido, correo, direccion }, anteriores = []) {
  const tel = normalizarTelefono(telefono);
  if (!telefonoValido(tel)) return;
  const clave = (d) => `${d.tipo}|${String(d.direccion || '').trim().toUpperCase()}`;
  const direcciones = direccion
    ? [direccion, ...anteriores.filter((d) => clave(d) !== clave(direccion))].slice(0, 4)
    : anteriores.slice(0, 4);
  await setDoc(doc(db, 'clientes_tienda', tel), {
    nombre: nombre || '', apellido: apellido || '', correo: correo || '', direcciones, actualizado: serverTimestamp(),
  }).catch((e) => console.error('No se pudieron guardar los datos del cliente:', e));
}

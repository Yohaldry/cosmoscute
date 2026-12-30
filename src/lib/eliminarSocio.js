// Eliminación definitiva de un mayorista o dropshipper: su cuenta de Firebase Authentication y sus datos.
// Se conservan los pedidos y los pagos registrados, porque son la contabilidad de la tienda.
import { collection, deleteField, doc, getDoc, getDocs, limit, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { auth } from './auth';
import { estaEnCurso, estaEntregado, gananciaPedido } from './sociosComun';

const deUid = (coleccion, campo, uid) => getDocs(query(collection(db, coleccion), where(campo, '==', uid)));

/** Lo que conviene saber antes de eliminar: pedidos sin entregar y ganancias sin pagar. */
export async function pendientesDeSocio(uid, precios) {
  const [compras, ventas, pagos, bonos] = await Promise.all([
    deUid('pedidos', 'clienteUid', uid), deUid('pedidos', 'dropshipperUid', uid),
    deUid('pagos_drop', 'uid', uid), getDoc(doc(db, 'config_socios', 'bonos_drop')),
  ]);
  const pedidos = new Map([...compras.docs, ...ventas.docs].map((d) => [d.id, d.data()]));
  const pct = Number(bonos.data()?.porUid?.[uid]) || 0;
  const ganado = ventas.docs.map((d) => d.data()).filter(estaEntregado).reduce((s, p) => s + gananciaPedido(p, precios, pct).monto, 0);
  const pagado = pagos.docs.reduce((s, d) => s + (Number(d.data().monto) || 0), 0);
  return { enCurso: [...pedidos.values()].filter(estaEnCurso).length, saldo: Math.max(0, Math.round(ganado - pagado)) };
}

async function borrarCuenta(uid) {
  const token = await auth.currentUser.getIdToken();
  const r = await fetch('/api/eliminar-cuenta', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ uid }),
  });
  const datos = await r.json().catch(() => null);
  if (!r.ok || !datos?.ok) throw new Error(datos?.error || 'El servidor no pudo eliminar la cuenta. No se borraron sus datos.');
}

/** Primero la cuenta y luego los datos: si algo falla, la ficha sigue en el panel y se puede reintentar. */
export async function eliminarSocio(uid) {
  const perfil = (await getDoc(doc(db, 'clientes', uid))).data();
  await borrarCuenta(uid);

  try {
    // Actividad de su tienda (puede ser larga: se borra por tandas)
    for (;;) {
      const eventos = await getDocs(query(collection(db, 'eventos_drop', uid, 'lista'), limit(400)));
      if (eventos.empty) break;
      const tanda = writeBatch(db);
      eventos.docs.forEach((d) => tanda.delete(d.ref));
      await tanda.commit();
    }
    await setDoc(doc(db, 'config_socios', 'bonos_drop'), { porUid: { [uid]: deleteField() } }, { merge: true });

    const [accesos, tiendas] = await Promise.all([deUid('accesos', 'uid', uid), deUid('tiendas_drop', 'uid', uid)]);
    const lote = writeBatch(db);
    [...accesos.docs, ...tiendas.docs].forEach((d) => lote.delete(d.ref));
    if (perfil?.telefono) lote.delete(doc(db, 'clientes_tienda', perfil.telefono));
    lote.delete(doc(db, 'datos_bancarios', uid));
    lote.delete(doc(db, 'solicitudes', `${uid}_mayorista`));
    lote.delete(doc(db, 'solicitudes', `${uid}_dropshipping`));
    lote.delete(doc(db, 'clientes', uid));
    await lote.commit();
  } catch (e) {
    console.error('eliminarSocio:', e);
    throw new Error('La cuenta ya se eliminó, pero faltaron datos por borrar. Toca Eliminar otra vez para terminar.');
  }
}

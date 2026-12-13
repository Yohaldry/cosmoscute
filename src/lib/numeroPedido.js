// Número consecutivo de pedidos y ventas: V-0001, V-0002…
// El mismo número acompaña al pedido desde que se crea hasta que se vuelve venta.
// Funciona con el SDK completo (panel) y con el SDK liviano (tienda): se le pasan sus funciones.

export const PREFIJO_PEDIDO = 'V-';
export const formatoNumero = (n) => `${PREFIJO_PEDIDO}${String(n).padStart(4, '0')}`;

/** Número visible del pedido (los antiguos sin número muestran su id corto). */
export const numeroDePedido = (p) => p?.numero || `#${String(p?.id || p?.firebaseId || '').slice(-4)}`;

/**
 * Crea el pedido reservando el siguiente número en una sola operación.
 * @param sdk { runTransaction, doc, collection, addDoc } del SDK que use quien llama
 * @returns { id, numero }
 */
export async function crearPedidoNumerado(db, sdk, datos) {
  const { runTransaction, doc, collection, addDoc } = sdk;
  const refContador = doc(db, 'contadores_codigos', 'pedidos');
  const refPedido = doc(collection(db, 'pedidos'));
  try {
    const n = await runTransaction(db, async (tx) => {
      const snap = await tx.get(refContador);
      const siguiente = (snap.exists() ? Number(snap.data().ultimo) || 0 : 0) + 1;
      tx.set(refContador, { ultimo: siguiente });
      tx.set(refPedido, { ...datos, numero: formatoNumero(siguiente), consecutivo: siguiente });
      return siguiente;
    });
    return { id: refPedido.id, numero: formatoNumero(n) };
  } catch (error) {
    // Si no se pudo reservar el número (p. ej. sin conexión estable), el pedido no se pierde:
    // se guarda sin número y el panel le asigna uno después.
    console.error('No se pudo reservar el número del pedido:', error);
    const ref = await addDoc(collection(db, 'pedidos'), { ...datos, numeroPendiente: true });
    return { id: ref.id, numero: '' };
  }
}

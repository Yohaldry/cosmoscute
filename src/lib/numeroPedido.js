// Número consecutivo de pedidos y ventas: V-0001, V-0002…
// El mismo número acompaña al pedido desde que se crea hasta que se vuelve venta.
// Funciona con el SDK completo (panel) y con el SDK liviano (tienda): se le pasan sus funciones.

export const PREFIJO_PEDIDO = 'V-';
export const formatoNumero = (n) => `${PREFIJO_PEDIDO}${String(n).padStart(4, '0')}`;

/** Número visible del pedido (los antiguos sin número muestran su id corto). */
export const numeroDePedido = (p) => p?.numero || `#${String(p?.id || p?.firebaseId || '').slice(-4)}`;

/** Error cuando algún producto ya no tiene unidades suficientes. */
export class ErrorAgotado extends Error {
  constructor(faltantes) {
    super('agotado');
    this.faltantes = faltantes; // [{ id, nombre, disponibles }]
  }
}

/** Unidades por producto del inventario que lleva el pedido: { inventarioId: cantidad }. */
export function reservasDe(productos = []) {
  const reservas = {};
  const sumar = (id, n) => { reservas[id] = (reservas[id] || 0) + n; };
  for (const p of productos) {
    const cant = Math.max(1, Math.round(Number(p?.quantity) || 1));
    // Un combo aparte las unidades de cada producto que lo forma
    if (p?.tipo === 'combo' && Array.isArray(p.componentes)) {
      p.componentes.forEach((c) => c?.id && sumar(c.id, Math.max(1, Math.round(Number(c.cantidad) || 1)) * cant));
      continue;
    }
    if (p?.inventarioId) sumar(p.inventarioId, cant);
  }
  return reservas;
}

/**
 * Unidades de los combos "siempre disponible": se apartan igual, pero no se exige que alcancen
 * (la tienda decidió venderlos aunque falten productos).
 */
export function reservasForzadasDe(productos = []) {
  return reservasDe((productos || []).filter((p) => p?.tipo === 'combo' && p?.siempreDisponible));
}

/**
 * Marca cada línea de combo con el "siempre disponible" que tiene el combo AHORA (se lee en la
 * misma operación), así no importa si el carrito del cliente se armó antes de encenderlo.
 */
async function conCombosAlDia(tx, db, doc, productos = []) {
  const ids = [...new Set((productos || []).filter((p) => p?.tipo === 'combo' && p?.comboId).map((p) => String(p.comboId)))];
  if (!ids.length) return productos;
  const snaps = await Promise.all(ids.map((id) => tx.get(doc(db, 'combos', id)).catch(() => null)));
  const siempre = Object.fromEntries(ids.map((id, i) => [id, snaps[i]?.exists?.() ? snaps[i].data()?.siempreDisponible === true : null]));
  return productos.map((p) => {
    if (p?.tipo !== 'combo' || siempre[String(p.comboId)] === null || siempre[String(p.comboId)] === undefined) return p;
    const { siempreDisponible: _, ...resto } = p;
    return siempre[String(p.comboId)] ? { ...resto, siempreDisponible: true } : resto;
  });
}

/** Unidades por color de los productos que manejan colores: { inventarioId: { color: cantidad } }. */
export function reservasColorDe(productos = []) {
  const r = {};
  for (const p of productos) {
    if (!p?.inventarioId || !p?.color || p?.tipo === 'combo') continue;
    const cant = Math.max(1, Math.round(Number(p?.quantity) || 1));
    r[p.inventarioId] = r[p.inventarioId] || {};
    r[p.inventarioId][p.color] = (r[p.inventarioId][p.color] || 0) + cant;
  }
  return r;
}

/**
 * Dentro de una transacción, revisa si alcanzan las unidades libres (stock − apartado) de cada
 * producto y color, y calcula cómo queda lo apartado si se aparta este pedido.
 * @returns { ids, nuevos, faltantes }
 */
async function revisarUnidades(tx, db, doc, reservas, porColor, forzadas = {}) {
  const ids = Object.keys(reservas);
  const productos = await Promise.all(ids.map((id) => tx.get(doc(db, 'inventario', id))));
  const faltantes = [];
  const nuevos = productos.map((ps, i) => {
    const datosP = ps.exists() ? ps.data() : {};
    const stock = Number(datosP.udisponibles ?? datosP.stock ?? 0) || 0;
    const reservado = Number(datosP.reservado) || 0;
    const disponibles = Math.max(0, stock - reservado);
    const exigidas = reservas[ids[i]] - (forzadas[ids[i]] || 0);
    if (!ps.exists() || exigidas > disponibles) {
      faltantes.push({ id: ids[i], nombre: datosP.nombre || 'Producto', disponibles: ps.exists() ? disponibles : 0 });
    }
    // Cada color tiene sus propias unidades: se revisa y se aparta color por color
    const colores = porColor[ids[i]];
    if (!colores) return { reservado: reservado + reservas[ids[i]] };
    const apartados = { ...(datosP.reservadoColores || {}) };
    Object.entries(colores).forEach(([color, n]) => {
      const c = (datosP.colores || []).find((x) => x?.nombre === color);
      const libres = Math.max(0, (Number(c?.udisponibles) || 0) - (Number(apartados[color]) || 0));
      if (!c || n > libres) faltantes.push({ id: ids[i], color, nombre: `${datosP.nombre || 'Producto'} · ${color}`, disponibles: c ? libres : 0 });
      apartados[color] = (Number(apartados[color]) || 0) + n;
    });
    return { reservado: reservado + reservas[ids[i]], reservadoColores: apartados };
  });
  return { ids, nuevos, faltantes };
}

/**
 * Crea el pedido reservando el siguiente número en una sola operación.
 * - `reservar`: en la misma operación aparta las unidades de cada producto (campo `reservado`).
 * - `porAprobar`: revisa que haya unidades libres pero NO las aparta; el pedido queda
 *   "por_aprobar" y las unidades se apartan cuando el admin lo aprueba (aprobarPedido).
 * En los dos casos, si algún producto ya no alcanza, no crea nada y lanza ErrorAgotado.
 * @param sdk { runTransaction, doc, collection, addDoc } del SDK que use quien llama
 * @returns { id, numero }
 */
export async function crearPedidoNumerado(db, sdk, datos, { reservar = false, porAprobar = false } = {}) {
  const { runTransaction, doc, collection, addDoc } = sdk;
  const refContador = doc(db, 'contadores_codigos', 'pedidos');
  const refPedido = doc(collection(db, 'pedidos'));
  const revisar = reservar || porAprobar;
  const apartar = reservar && !porAprobar;
  let final = porAprobar ? { ...datos, estado: 'por_aprobar' } : datos;
  try {
    const n = await runTransaction(db, async (tx) => {
      const snap = await tx.get(refContador);
      const productos = revisar ? await conCombosAlDia(tx, db, doc, datos.productos) : datos.productos;
      final = { ...final, productos };
      const reservas = revisar ? reservasDe(productos) : {};
      const porColor = revisar ? reservasColorDe(productos) : {};
      const { ids, nuevos, faltantes } = await revisarUnidades(tx, db, doc, reservas, porColor, revisar ? reservasForzadasDe(productos) : {});
      if (faltantes.length) throw new ErrorAgotado(faltantes);
      const siguiente = (snap.exists() ? Number(snap.data().ultimo) || 0 : 0) + 1;
      tx.set(refContador, { ultimo: siguiente });
      tx.set(refPedido, {
        ...final,
        numero: formatoNumero(siguiente),
        consecutivo: siguiente,
        ...(apartar && ids.length ? { reservas } : {}),
        ...(apartar && Object.keys(porColor).length ? { reservasColor: porColor } : {}),
      });
      if (apartar) ids.forEach((id, i) => tx.update(doc(db, 'inventario', id), { ...nuevos[i], reservaPedido: refPedido.id }));
      return siguiente;
    });
    return { id: refPedido.id, numero: formatoNumero(n) };
  } catch (error) {
    if (error instanceof ErrorAgotado) throw error;
    // Si no se pudo reservar el número (p. ej. sin conexión estable), el pedido no se pierde:
    // se guarda sin número y el panel le asigna uno después.
    console.error('No se pudo reservar el número del pedido:', error);
    const ref = await addDoc(collection(db, 'pedidos'), { ...final, numeroPendiente: true });
    return { id: ref.id, numero: '' };
  }
}

/**
 * Aprueba un pedido "por_aprobar": en una sola operación aparta sus unidades en el inventario
 * y lo pasa a "recibido". Si algo ya no alcanza, no cambia nada y lanza ErrorAgotado.
 * @param sdk { runTransaction, doc } del SDK del panel
 */
export async function aprobarPedido(db, sdk, pedidoId, extra = {}) {
  const { runTransaction, doc } = sdk;
  const refPedido = doc(db, 'pedidos', pedidoId);
  await runTransaction(db, async (tx) => {
    const ps = await tx.get(refPedido);
    if (!ps.exists()) throw new Error('El pedido ya no existe.');
    const pedido = ps.data();
    if (String(pedido.estado || '').toLowerCase() !== 'por_aprobar') throw new Error('Este pedido ya fue revisado.');
    const productos = await conCombosAlDia(tx, db, doc, pedido.productos);
    const reservas = reservasDe(productos);
    const porColor = reservasColorDe(productos);
    const { ids, nuevos, faltantes } = await revisarUnidades(tx, db, doc, reservas, porColor, reservasForzadasDe(productos));
    if (faltantes.length) throw new ErrorAgotado(faltantes);
    tx.update(refPedido, {
      ...extra,
      productos,
      estado: 'recibido',
      ...(ids.length ? { reservas } : {}),
      ...(Object.keys(porColor).length ? { reservasColor: porColor } : {}),
    });
    ids.forEach((id, i) => tx.update(doc(db, 'inventario', id), { ...nuevos[i], reservaPedido: pedidoId }));
  });
}

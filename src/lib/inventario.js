// Operaciones de inventario del panel: códigos de producto, cargos, descargos y ventas.
// Cada cambio de stock se hace en una transacción (lee el valor real y escribe números)
// y queda registrado en "historial_movimientos".
import { collection, doc, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { esBase64 } from './cloudinary';
import { prefijoCategoria, maximoUsado, formatearCodigo, planearCodigos } from './codigos';

export { prefijoCategoria } from './codigos';

const COLECCION_CONTADORES = 'contadores_codigos';
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * Reserva el siguiente código de la categoría (p. ej. CCU-PAP-0042).
 * Usa un contador en Firestore y además respeta el mayor código ya existente en el inventario.
 */
export async function reservarCodigo(nombreCategoria, categorias, inventario = []) {
  const prefijo = prefijoCategoria(categorias, nombreCategoria);
  const ref = doc(db, COLECCION_CONTADORES, prefijo);
  const usado = maximoUsado(inventario, prefijo);
  const numero = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const siguiente = Math.max(num(snap.exists() ? snap.data().ultimo : 0), usado) + 1;
    tx.set(ref, { ultimo: siguiente, prefijo, actualizado: serverTimestamp() }, { merge: true });
    return siguiente;
  });
  return formatearCodigo(prefijo, numero);
}

/** Asigna código a todos los productos que no lo tengan y actualiza los contadores. */
export async function asignarCodigosFaltantes(inventario, categorias) {
  const { asignaciones, ultimos } = planearCodigos(inventario, categorias);
  // Lotes de máximo 400 escrituras
  for (let i = 0; i < asignaciones.length; i += 400) {
    const lote = writeBatch(db);
    for (const a of asignaciones.slice(i, i + 400)) lote.update(doc(db, 'inventario', a.id), { codigo: a.codigo });
    await lote.commit();
  }
  const lote = writeBatch(db);
  for (const [prefijo, ultimo] of Object.entries(ultimos)) {
    lote.set(doc(db, COLECCION_CONTADORES, prefijo), { ultimo, prefijo, actualizado: serverTimestamp() }, { merge: true });
  }
  await lote.commit();
  return asignaciones;
}

/**
 * Registra un movimiento de un producto y ajusta su stock.
 *  - tipo "carga": suma unidades disponibles e ingresadas.
 *  - tipo "descargo": resta unidades disponibles (obsequio, daño, uso interno...).
 *  - tipo "venta": resta disponibles, suma vendidas y acumula el dinero real de la venta
 *    (sin domicilio) para que las estadísticas usen el valor cobrado.
 *  - tipo "devolucion": deshace una venta (pedido cancelado o devuelto): suma disponibles
 *    y resta las vendidas y su dinero.
 * valorTotal: dinero de la venta de esas unidades (solo para "venta").
 *
 * Unidades que se deben (`udebidas`), solo por combos "siempre disponible": si un combo sale y
 * alguno de sus productos no tiene unidades, lo que falta queda debido. Cuando entran unidades
 * (carga o compra recibida), primero se cubre lo que se debe y el resto queda disponible.
 * Si ese pedido se cancela o devuelve, lo que vuelve primero borra lo que se debía.
 */
export async function registrarMovimiento({ productoId, tipo, cantidad, justificacion = '', valorTotal, pedidoId = null, origen = 'manual', color = '' }) {
  const cant = Math.abs(Math.round(num(cantidad)));
  if (!productoId || !cant) return null;
  const ref = doc(db, 'inventario', productoId);
  const refMov = doc(collection(db, 'historial_movimientos'));

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('El producto ya no existe en el inventario');
    const p = snap.data();
    const stockAnterior = num(p.udisponibles ?? p.stock);
    const debidasAntes = num(p.udebidas);
    const cambios = {};
    let stockNuevo = stockAnterior;
    let deuda = 0; // + quedan debiendo, − se cubrieron

    if (tipo === 'carga') {
      const cubre = Math.min(debidasAntes, cant);
      stockNuevo = stockAnterior + cant - cubre;
      cambios.uingresadas = num(p.uingresadas) + cant;
      deuda = -cubre;
    } else if (tipo === 'devolucion') {
      const cubre = Math.min(debidasAntes, cant);
      stockNuevo = stockAnterior + cant - cubre;
      deuda = -cubre;
      cambios.uvendidas = Math.max(0, num(p.uvendidas) - cant);
      if (valorTotal !== undefined && valorTotal !== null) {
        cambios.ventasValor = Math.max(0, num(p.ventasValor) - num(valorTotal));
        cambios.uvendidasValor = Math.max(0, num(p.uvendidasValor) - cant);
      }
    } else {
      stockNuevo = Math.max(0, stockAnterior - cant);
      if (tipo === 'venta' && origen === 'combo') deuda = Math.max(0, cant - stockAnterior);
      if (tipo === 'venta') {
        cambios.uvendidas = num(p.uvendidas) + cant;
        if (valorTotal !== undefined && valorTotal !== null) {
          cambios.ventasValor = num(p.ventasValor) + num(valorTotal);
          cambios.uvendidasValor = num(p.uvendidasValor) + cant;
        }
      }
    }
    cambios.udisponibles = stockNuevo;
    if (deuda) cambios.udebidas = Math.max(0, debidasAntes + deuda);
    // Producto con colores: el movimiento va al color indicado y el total es la suma de los colores.
    // Si no se indica color (p. ej. compras viejas), lo que sale se toma de los colores con más unidades
    // y lo que entra va al primer color, para que el total y los colores sigan cuadrando.
    const colores = Array.isArray(p.colores) && p.colores.length ? p.colores.map((c) => ({ ...c, udisponibles: num(c.udisponibles) })) : null;
    let colorMovido = '';
    if (colores) {
      const suma = stockNuevo - stockAnterior;
      const i = colores.findIndex((c) => c.nombre === color);
      if (i >= 0) {
        colores[i].udisponibles = Math.max(0, colores[i].udisponibles + suma);
        colorMovido = colores[i].nombre;
      } else if (suma > 0) {
        colores[0].udisponibles += suma;
        colorMovido = colores[0].nombre;
      } else {
        let falta = -suma;
        [...colores].sort((a, b) => b.udisponibles - a.udisponibles).forEach((c) => {
          const quita = Math.min(falta, c.udisponibles);
          c.udisponibles -= quita;
          falta -= quita;
        });
      }
      cambios.colores = colores;
      cambios.udisponibles = colores.reduce((s, c) => s + c.udisponibles, 0);
      stockNuevo = cambios.udisponibles;
    }
    tx.update(ref, cambios);

    const movimiento = {
      productoId,
      productoNombre: p.nombre || 'Sin nombre',
      codigo: p.codigo || '',
      categoria: p.categoria || 'General',
      imagen: esBase64(p.img) ? '' : (p.img || ''),
      tipo,
      cantidad: cant,
      stockAnterior,
      stockNuevo,
      // Se ve en el historial del producto
      justificacion: `${justificacion}${deuda > 0 ? ` · quedan debiendo ${deuda} (combo sin stock)` : deuda < 0 ? ` · cubre ${-deuda} que se debían` : ''}`,
      origen,
      fecha: serverTimestamp(),
    };
    if (pedidoId) movimiento.pedidoId = pedidoId;
    if (colorMovido) movimiento.color = colorMovido;
    if (deuda > 0) movimiento.quedaDebiendo = deuda;
    if (deuda < 0) movimiento.cubreDebidas = -deuda;
    if ((tipo === 'venta' || tipo === 'devolucion') && valorTotal !== undefined && valorTotal !== null) {
      movimiento.valorTotal = num(valorTotal);
      movimiento.valorUnitario = Math.round(num(valorTotal) / cant);
    }
    tx.set(refMov, movimiento);
    return movimiento;
  });
}

const cantidadLinea = (l) => num(l.quantity ?? l.cantidad ?? 1) || 1;
const precioLinea = (l) => num(l.price ?? l.precio);
const nombreLinea = (l) => String(typeof l === 'object' ? (l.name || l.nombre || '') : l).trim().toLowerCase();
export const esLineaCombo = (l) => typeof l === 'object' && l?.tipo === 'combo' && Array.isArray(l.componentes);

/** Unidades y valor de los productos normales del pedido, por id de inventario. */
function lineasNormales(pedido, inventario) {
  const porNombre = new Map();
  const ids = new Set();
  for (const item of inventario) {
    ids.add(item.id);
    const n = String(item.nombre || '').trim().toLowerCase();
    if (n && !porNombre.has(n)) porNombre.set(n, item.id);
  }
  const ventas = new Map(); // "id|color" → { id, color, cantidad, valor }
  for (const linea of pedido.productos || []) {
    if (esLineaCombo(linea)) continue;
    const idGuardado = typeof linea === 'object' ? linea.inventarioId : null;
    const id = (idGuardado && ids.has(idGuardado) ? idGuardado : null) || porNombre.get(nombreLinea(linea));
    if (!id) continue;
    const color = (typeof linea === 'object' && linea.color) || '';
    const cant = typeof linea === 'object' ? cantidadLinea(linea) : 1;
    const valor = typeof linea === 'object' ? precioLinea(linea) * cant : 0;
    const clave = `${id}|${color}`;
    const actual = ventas.get(clave) || { id, color, cantidad: 0, valor: 0 };
    ventas.set(clave, { ...actual, cantidad: actual.cantidad + cant, valor: actual.valor + valor });
  }
  return ventas;
}

/** Unidades de cada producto que forma los combos del pedido; el valor del combo se reparte en partes iguales. */
function lineasCombos(pedido) {
  const ventas = new Map();
  for (const linea of pedido.productos || []) {
    if (!esLineaCombo(linea)) continue;
    const vecesCombo = cantidadLinea(linea);
    const unidadesPorCombo = linea.componentes.reduce((a, c) => a + (num(c.cantidad) || 1), 0) || 1;
    const valorPorUnidad = precioLinea(linea) / unidadesPorCombo;
    for (const c of linea.componentes) {
      if (!c.id) continue;
      const cant = (num(c.cantidad) || 1) * vecesCombo;
      const actual = ventas.get(c.id) || { cantidad: 0, valor: 0, combos: new Set() };
      actual.cantidad += cant;
      actual.valor += valorPorUnidad * cant;
      actual.combos.add(linea.name || linea.nombre || 'Combo');
      ventas.set(c.id, actual);
    }
  }
  return ventas;
}

/**
 * Productos normales del pedido → ventas en el inventario (se usa al enviar el pedido).
 * Se ubica el producto por su id de inventario y, si no lo tiene (pedidos antiguos), por nombre.
 */
export async function descontarProductosPedido(pedido, inventario) {
  const ventas = lineasNormales(pedido, inventario);
  // En secuencia: varias líneas pueden ser colores del mismo producto
  for (const v of ventas.values()) await registrarMovimiento({
    productoId: v.id, color: v.color, tipo: 'venta', cantidad: v.cantidad, valorTotal: v.valor,
    justificacion: `Venta · pedido de ${pedido.nombre || 'cliente'}`.trim(), pedidoId: pedido.firebaseId || null, origen: 'pedido',
  });
  return ventas.size;
}

/** Combos del pedido → venta de cada producto que los compone (se usa al enviar el pedido). */
export async function descontarCombosPedido(pedido) {
  const ventas = lineasCombos(pedido);
  await Promise.all([...ventas.entries()].map(([id, v]) => registrarMovimiento({
    productoId: id, tipo: 'venta', cantidad: v.cantidad, valorTotal: Math.round(v.valor),
    justificacion: `Venta en combo (${[...v.combos].join(', ')}) · pedido de ${pedido.nombre || 'cliente'}`, pedidoId: pedido.firebaseId || null, origen: 'combo',
  })));
  return ventas.size;
}

/**
 * Pedido cancelado después de salir, o devuelto: sus unidades vuelven al inventario
 * y se restan de las ventas. `productos` / `combos` dicen qué parte ya se había descontado.
 */
export async function devolverPedidoAlInventario(pedido, inventario, { productos = true, combos = true, motivo = '' } = {}) {
  const lista = [];
  if (productos) for (const v of lineasNormales(pedido, inventario).values()) lista.push([v.id, v]);
  if (combos) for (const [id, v] of lineasCombos(pedido)) lista.push([id, v]);
  for (const [id, v] of lista) await registrarMovimiento({
    productoId: id, color: v.color || '', tipo: 'devolucion', cantidad: v.cantidad, valorTotal: Math.round(v.valor),
    justificacion: `Devolución · pedido de ${pedido.nombre || 'cliente'}${motivo ? ` · ${motivo}` : ''}`, pedidoId: pedido.firebaseId || null, origen: 'pedido',
  });
  return lista.length;
}

export const pedidoTieneCombos = (pedido) => (pedido?.productos || []).some(esLineaCombo);

/**
 * Devuelve al inventario las unidades que un pedido de la tienda dejó apartadas
 * (campo `reservado`). Se llama cuando el pedido se cobra (el stock real se descuenta
 * en ese momento) o cuando se cancela.
 */
export async function liberarReservas(reservas = {}, reservasColor = {}) {
  const ids = Object.keys(reservas || {});
  if (!ids.length) return;
  await runTransaction(db, async (tx) => {
    const snaps = await Promise.all(ids.map((id) => tx.get(doc(db, 'inventario', id))));
    snaps.forEach((s, i) => {
      if (!s.exists()) return;
      const actual = num(s.data().reservado);
      const cambios = { reservado: Math.max(0, actual - num(reservas[ids[i]])) };
      const colores = reservasColor?.[ids[i]];
      if (colores) {
        const apartados = { ...(s.data().reservadoColores || {}) };
        Object.entries(colores).forEach(([c, n]) => { apartados[c] = Math.max(0, num(apartados[c]) - num(n)); });
        cambios.reservadoColores = apartados;
      }
      tx.update(s.ref, cambios);
    });
  });
}

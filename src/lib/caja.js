// Datos de Caja en Firestore: configuración (cuentas y distribución), compras, gastos y traslados.
import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, setDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { CUENTAS_INICIALES, DISTRIBUCION_INICIAL } from './finanzas';
import { registrarMovimiento } from './inventario';

export const COL_COMPRAS = 'caja_compras';
export const COL_GASTOS = 'caja_gastos';
export const COL_AJUSTES = 'caja_ajustes';
const REF_CONFIG = () => doc(db, 'caja_config', 'general');

export const CONFIG_INICIAL = { cuentas: CUENTAS_INICIALES, distribucion: DISTRIBUCION_INICIAL };

/** Cuentas y porcentajes de distribución (en tiempo real). */
export function useConfigCaja() {
  const [config, setConfig] = useState(CONFIG_INICIAL);
  useEffect(() => onSnapshot(REF_CONFIG(), (snap) => {
    const d = snap.exists() ? snap.data() : {};
    setConfig({
      cuentas: d.cuentas?.length ? d.cuentas : CUENTAS_INICIALES,
      distribucion: d.distribucion?.length ? d.distribucion : DISTRIBUCION_INICIAL,
      historialDistribucion: Array.isArray(d.historialDistribucion) ? d.historialDistribucion : [],
    });
  }, (e) => console.error('Error al cargar la configuración de caja:', e)), []);
  return config;
}

export const guardarConfigCaja = (config) => setDoc(REF_CONFIG(), { ...config, actualizado: serverTimestamp() }, { merge: true });

/** Escucha una colección de caja ordenada por fecha (más reciente primero). */
export function useColeccion(nombre) {
  const [datos, setDatos] = useState({ lista: [], cargando: true });
  useEffect(() => onSnapshot(collection(db, nombre), (snap) => {
    const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    lista.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')) || (b.creado?.seconds || 0) - (a.creado?.seconds || 0));
    setDatos({ lista, cargando: false });
  }, (e) => { console.error(`Error al cargar ${nombre}:`, e); setDatos((x) => ({ ...x, cargando: false })); }), [nombre]);
  return datos;
}

/**
 * Productos de una compra. Las compras nuevas tienen varios ("items", una sola factura);
 * las antiguas tenían un solo producto en la raíz del documento.
 */
export function itemsDeCompra(c) {
  if (Array.isArray(c?.items) && c.items.length) return c.items;
  if (!c?.producto && !c?.productoId) return [];
  return [{ productoId: c.productoId || null, producto: c.producto || '', codigo: c.codigo || '', cantidad: Number(c.cantidad) || 0, costoUnitario: Number(c.costoUnitario) || 0, cargado: Boolean(c.stockCargado) }];
}

/** Nombre corto de la compra para listas: "Producto" o "Producto + 3 más". */
export const resumenCompra = (c) => {
  const items = itemsDeCompra(c);
  if (!items.length) return 'Compra sin productos';
  return items.length === 1 ? items[0].producto : `${items[0].producto} + ${items.length - 1} más`;
};

/**
 * Una compra recibida entra al inventario: suma el stock de cada producto (queda en el historial
 * de movimientos) y, si se pide, actualiza el costo unitario.
 */
export async function cargarCompraAlInventario(compra, { actualizarCosto = true } = {}) {
  const items = itemsDeCompra(compra).map((it) => ({ ...it }));
  let cargados = 0;
  for (const it of items) {
    if (!it.productoId || it.cargado || !(Number(it.cantidad) > 0)) continue;
    await registrarMovimiento({
      productoId: it.productoId,
      tipo: 'carga',
      cantidad: it.cantidad,
      justificacion: `Compra a ${compra.proveedor || 'proveedor'}${compra.factura ? ` · factura ${compra.factura}` : ''}${it.costoUnitario ? ` · costo $${Number(it.costoUnitario).toLocaleString('es-CO')} c/u` : ''}`,
      origen: 'compra',
    });
    it.cargado = true;
    cargados += 1;
    if (actualizarCosto && Number(it.costoUnitario) > 0) {
      await updateDoc(doc(db, 'inventario', it.productoId), { costo: Number(it.costoUnitario) });
    }
  }
  const cambios = { stockCargado: true, fechaRecibido: serverTimestamp() };
  if (Array.isArray(compra.items) && compra.items.length) cambios.items = items;
  await updateDoc(doc(db, COL_COMPRAS, compra.id), cambios);
  return cargados;
}

/** Al cancelar una compra que ya había entrado al inventario, se descargan esas unidades. */
export async function revertirCompraDelInventario(compra, motivo) {
  const items = itemsDeCompra(compra);
  for (const it of items) {
    if (!it.productoId || !(it.cargado || compra.stockCargado) || !(Number(it.cantidad) > 0)) continue;
    await registrarMovimiento({
      productoId: it.productoId,
      tipo: 'descargo',
      cantidad: it.cantidad,
      justificacion: `COMPRA CANCELADA · ${compra.proveedor || 'proveedor'}${motivo ? ` · ${motivo}` : ''}`,
      origen: 'compra',
    }).catch((e) => console.error('No se pudo descontar', it.producto, e));
  }
}

/** Fecha de hoy en formato AAAA-MM-DD (hora local). */
export const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

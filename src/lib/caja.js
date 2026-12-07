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
 * Una compra recibida entra al inventario: suma el stock (queda en el historial de movimientos)
 * y, si se pide, actualiza el costo unitario del producto.
 */
export async function cargarCompraAlInventario(compra, { actualizarCosto = true } = {}) {
  if (!compra.productoId || compra.stockCargado) return false;
  await registrarMovimiento({
    productoId: compra.productoId,
    tipo: 'carga',
    cantidad: compra.cantidad,
    justificacion: `Compra a ${compra.proveedor || 'proveedor'}${compra.costoUnitario ? ` · costo $${Number(compra.costoUnitario).toLocaleString('es-CO')} c/u` : ''}`,
    origen: 'compra',
  });
  const cambios = { stockCargado: true, fechaRecibido: serverTimestamp() };
  await updateDoc(doc(db, COL_COMPRAS, compra.id), cambios);
  if (actualizarCosto && Number(compra.costoUnitario) > 0) {
    await updateDoc(doc(db, 'inventario', compra.productoId), { costo: Number(compra.costoUnitario) });
  }
  return true;
}

/** Fecha de hoy en formato AAAA-MM-DD (hora local). */
export const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

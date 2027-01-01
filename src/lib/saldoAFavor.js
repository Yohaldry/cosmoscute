// Saldo a favor: plata que sobró en un cierre de caja y que todavía no se sabe de qué venta es
// (ej. un kit que pagaron y no se cargó como pedido).
// - caja_sobrantes/{id}: { dia, cierreId, cuenta, valor, justificacion, estado: 'abierto' | 'pasado', pasado? }
// - Lo usado se calcula con los pedidos cobrados cuyos pagos llevan sobranteId: si el pedido se
//   cancela, ese saldo vuelve a estar disponible solo.
// - A los 30 días, lo que quede pasa a la cuenta como una entrada (lo hace la Caja al abrirse).
import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { estaCobrado, num, normalizarCuenta } from './finanzas';

export const COL_SOBRANTES = 'caja_sobrantes';
export const DIAS_SALDO_A_FAVOR = 30;
const DIA_MS = 86400000;

const msDia = (iso) => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(a, m - 1, d).getTime(); };

/** Saldos a favor en tiempo real (más recientes primero). */
export function useSobrantes() {
  const [lista, setLista] = useState([]);
  useEffect(() => onSnapshot(collection(db, COL_SOBRANTES), (snap) => {
    setLista(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.dia).localeCompare(String(a.dia))));
  }, (e) => console.error('No se pudo cargar el saldo a favor:', e)), []);
  return lista;
}

/**
 * Cada saldo a favor con lo usado en pedidos, lo disponible y cuánto le falta para pasar a la cuenta.
 * @returns [{ ...sobrante, usos: [{ pedidoId, numero, cliente, valor }], usado, disponible, dias, vence }]
 */
export function saldosConUso(sobrantes = [], pedidos = []) {
  const usos = {};
  for (const p of pedidos) {
    if (!estaCobrado(p) || !Array.isArray(p.pagos)) continue;
    for (const x of p.pagos) {
      if (!x?.sobranteId) continue;
      (usos[x.sobranteId] ||= []).push({ pedidoId: p.firebaseId || p.id, numero: p.numero || '', cliente: `${p.nombre || ''} ${p.apellido || ''}`.trim(), valor: num(x.valor) });
    }
  }
  const hoy = Date.now();
  return sobrantes.map((s) => {
    const lista = usos[s.id] || [];
    const usado = lista.reduce((a, u) => a + u.valor, 0);
    const pasado = s.estado === 'pasado' ? num(s.pasado?.valor) : 0;
    const disponible = Math.max(0, Math.round(num(s.valor) - usado - pasado));
    const vence = msDia(s.dia) + DIAS_SALDO_A_FAVOR * DIA_MS;
    return { ...s, cuenta: normalizarCuenta(s.cuenta), usos: lista, usado, disponible, vence, dias: Math.max(0, Math.ceil((vence - hoy) / DIA_MS)) };
  });
}

/** Saldo a favor disponible (abierto) por cuenta: { NEQUI: 68000 } */
export function favorPorCuenta(saldos = []) {
  const r = {};
  for (const s of saldos) if (s.estado !== 'pasado' && s.disponible > 0) r[s.cuenta] = (r[s.cuenta] || 0) + s.disponible;
  return r;
}

export const fechaCortaDia = (iso) => new Date(msDia(iso)).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });

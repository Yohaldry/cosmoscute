// Cierre de caja diario: al terminar el día se cuenta lo que hay de verdad en cada cuenta (Nequi,
// efectivo, Nu…) y se compara con lo que dice el sistema. Queda un registro por día (el id del
// documento es la fecha) con quién lo hizo, el movimiento del día, la justificación de cada
// diferencia y, si se pide, los ajustes que cuadran el sistema con lo contado.
import { Fragment, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, serverTimestamp, writeBatch, getDocs, query, where } from 'firebase/firestore';
import {
  Lock, CheckCircle2, AlertTriangle, TrendingUp, TrendingDown, Wallet, PiggyBank, Share2, Printer, Trash2,
  ChevronRight, Clock, User, Equal, FileText, Landmark, Receipt,
} from 'lucide-react';
import { db } from '../../firebase';
import HojaModal from '../../components/ui/HojaModal';
import { notificar, confirmar } from '../../components/ui/Notificaciones';
import { calcularArqueo, pesos, num, SIN_CUENTA, fechaMs, totalCompra, compraCuenta, subtotalPedido } from '../../lib/finanzas';
import { COL_AJUSTES, hoyISO, resumenCompra } from '../../lib/caja';
import { COL_SOBRANTES, DIAS_SALDO_A_FAVOR } from '../../lib/saldoAFavor';

export const COL_CIERRES = 'caja_cierres';
// Diferencias de hasta $100 se consideran cuadradas (monedas, redondeos)
const TOLERANCIA = 100;

const msCierre = (c) => (c?.fecha ? new Date(c.fecha).getTime() : 0);
const DIA_MS = 86400000;
/** "2026-12-31" → milisegundos del inicio de ese día (hora local). */
const msDia = (iso) => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(a, m - 1, d).getTime(); };
const isoDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const diaLargo = (iso) => { const t = new Date(msDia(iso)).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
export const diaDeCierre = (c) => c?.dia || isoDia(msCierre(c));
const fechaHora = (ms) => (ms ? new Date(ms).toLocaleString('es-CO', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const inicioDia = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

/** Estado de una diferencia: cuadra, sobra o falta. */
export function estadoDiferencia(dif) {
  if (Math.abs(dif) <= TOLERANCIA) return { id: 'cuadra', texto: 'Cuadró', clase: 'bg-menta-100 text-menta-600', icono: CheckCircle2 };
  if (dif > 0) return { id: 'sobra', texto: `Sobrante ${pesos(dif)}`, clase: 'bg-cielo-100 text-cielo-400', icono: TrendingUp };
  return { id: 'falta', texto: `Faltante ${pesos(-dif)}`, clase: 'bg-rose-100 text-rose-500', icono: TrendingDown };
}

const TIPOS_MOV = {
  venta: { texto: 'Venta', clase: 'bg-menta-50 text-menta-600', emoji: '🛍️' },
  compra: { texto: 'Compra', clase: 'bg-durazno-50 text-durazno-500', emoji: '🛒' },
  gasto: { texto: 'Gasto', clase: 'bg-durazno-50 text-durazno-500', emoji: '🧾' },
  ingreso: { texto: 'Entrada', clase: 'bg-menta-50 text-menta-600', emoji: '⬇️' },
  egreso: { texto: 'Retiro', clase: 'bg-durazno-50 text-durazno-500', emoji: '⬆️' },
  traslado: { texto: 'Traslado', clase: 'bg-lavanda-50 text-lavanda-600', emoji: '⇄' },
  prestamo: { texto: 'Préstamo', clase: 'bg-cielo-50 text-cielo-400', emoji: '🏦' },
  pago_prestamo: { texto: 'Pago préstamo', clase: 'bg-durazno-50 text-durazno-500', emoji: '🏦' },
};

/**
 * Todo lo que movió plata en las cuentas durante el día: ventas cobradas (con número de pedido,
 * cliente y cuenta), compras, gastos, entradas, retiros, traslados y préstamos.
 * Los movimientos entre bolsillos no se incluyen: no cambian el saldo de las cuentas.
 */
export function movimientosDelDia({ compras = [], gastos = [], ajustes = [] }, periodo, desde, hasta) {
  const enDia = (ms) => ms >= desde && ms <= hasta;
  const lista = [];
  for (const v of periodo.ventas) {
    const total = v.pagos.reduce((a, x) => a + num(x.valor), 0);
    lista.push({ tipo: 'venta', ms: v.fecha || 0, ref: v.pedido.numero || '', detalle: v.cliente, cuenta: v.pagos.map((x) => x.medio).filter((m, i, arr) => arr.indexOf(m) === i).join(' + ') || SIN_CUENTA, valor: Math.round(total) });
  }
  for (const c of compras) {
    if (!compraCuenta(c) || !enDia(fechaMs(c.fecha))) continue;
    lista.push({ tipo: 'compra', ms: fechaMs(c.creado) || fechaMs(c.fecha), ref: c.factura || '', detalle: `${c.proveedor ? `${c.proveedor} · ` : ''}${resumenCompra(c)}`, cuenta: c.medioPago || SIN_CUENTA, valor: -Math.round(totalCompra(c)) });
  }
  for (const g of gastos) {
    if (!enDia(fechaMs(g.fecha))) continue;
    lista.push({ tipo: 'gasto', ms: fechaMs(g.creado) || fechaMs(g.fecha), ref: '', detalle: g.concepto || g.categoria || 'Gasto', cuenta: g.medioPago || SIN_CUENTA, valor: -Math.round(num(g.valor)) });
  }
  for (const a of ajustes) {
    if (a.tipo === 'bolsillo' || !TIPOS_MOV[a.tipo] || !enDia(fechaMs(a.fecha))) continue;
    const signo = a.tipo === 'ingreso' || a.tipo === 'prestamo' ? 1 : a.tipo === 'traslado' ? 0 : -1;
    lista.push({ tipo: a.tipo, ms: fechaMs(a.creado) || fechaMs(a.fecha), ref: '', detalle: `${a.concepto || ''}${a.prestamista ? ` · ${a.prestamista}` : ''}`.trim() || TIPOS_MOV[a.tipo].texto, cuenta: a.tipo === 'traslado' ? `${a.cuenta} → ${a.cuentaDestino}` : a.cuenta, valor: signo === 0 ? Math.round(num(a.valor)) : signo * Math.round(num(a.valor)) });
  }
  return lista.sort((x, y) => y.ms - x.ms);
}

/** Pedidos entregados o enviados que todavía no tienen el pago registrado. */
const pendientesDeCobro = (arqueo) => arqueo.porCobrar.map((p) => ({ ref: p.numero || '', cliente: `${p.nombre || ''} ${p.apellido || ''}`.trim() || 'Cliente', valor: Math.round(subtotalPedido(p)) }));

function ListaMovimientos({ movimientos, vacio = 'No hubo movimientos de plata este día.' }) {
  if (!movimientos.length) return <p className="rounded-2xl bg-papel-100 p-3 text-center text-xs text-tinta-400">{vacio}</p>;
  return (
    <ul className="divide-y divide-tinta-50 overflow-hidden rounded-3xl border-2 border-tinta-50">
      {movimientos.map((m, i) => {
        const t = TIPOS_MOV[m.tipo] || TIPOS_MOV.ingreso;
        return (
          <li key={i} className="flex items-center gap-2.5 bg-white p-2.5">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-base ${t.clase}`}>{t.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-tinta">{m.ref ? <span className="font-mono text-lavanda-600">{m.ref} · </span> : null}{m.detalle}</span>
              <span className="block truncate text-[11px] text-tinta-400">{t.texto} · {m.cuenta === SIN_CUENTA ? 'sin cuenta' : m.cuenta}</span>
            </span>
            <span className={`shrink-0 font-mono text-sm font-bold ${m.tipo === 'traslado' ? 'text-tinta-500' : m.valor >= 0 ? 'text-menta-600' : 'text-durazno-500'}`}>{m.tipo === 'traslado' ? '' : m.valor >= 0 ? '+' : '−'}{pesos(Math.abs(m.valor))}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Días (desde el primer cierre, máximo los últimos 30, sin contar hoy) que quedaron sin cierre. */
export function diasSinCierre(cierres) {
  if (!cierres.length) return [];
  const hechos = new Set(cierres.map(diaDeCierre));
  const primero = Math.min(...cierres.map((c) => msDia(diaDeCierre(c))));
  const hoy = inicioDia(Date.now());
  const faltan = [];
  for (let ms = Math.max(primero, hoy - 30 * DIA_MS); ms < hoy; ms += DIA_MS) {
    const iso = isoDia(ms);
    if (!hechos.has(iso)) faltan.push(iso);
  }
  return faltan.reverse();
}

const Pastilla = ({ dif }) => {
  const e = estadoDiferencia(dif);
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${e.clase}`}><e.icono className="h-3.5 w-3.5" />{e.texto}</span>;
};

/* ─────────── Tarjeta en el Arqueo: cuándo fue el último cierre ─────────── */
export function TarjetaUltimoCierre({ cierres, onVer, onNuevo }) {
  const deHoy = cierres.find((c) => diaDeCierre(c) === hoyISO());
  const sinCierre = diasSinCierre(cierres);
  return (
    <section className={`rounded-4xl border-2 p-4 sm:p-5 ${deHoy ? 'border-menta-200 bg-menta-50/40' : 'border-durazno-200 bg-durazno-50/50'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${deHoy ? 'bg-menta-100 text-menta-600' : 'bg-durazno-100 text-durazno-500'}`}>{deHoy ? <CheckCircle2 className="h-5 w-5" /> : <Lock className="h-5 w-5" />}</span>
        <button type="button" onClick={deHoy ? () => onVer(deHoy) : onNuevo} className="min-w-0 flex-1 text-left">
          <span className="block font-display text-lg font-bold text-tinta">{deHoy ? 'Caja de hoy cerrada' : 'Falta el cierre de hoy'}</span>
          <span className="block text-xs text-tinta-400">{diaLargo(hoyISO())}{deHoy ? ` · ${new Date(msCierre(deHoy)).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}` : ''}</span>
          {deHoy && <span className="mt-1 inline-block"><Pastilla dif={deHoy.totales?.diferencia || 0} /></span>}
        </button>
        {deHoy
          ? <button type="button" onClick={() => onVer(deHoy)} className="btn-suave w-full shrink-0 text-sm sm:w-auto">Ver cierre</button>
          : <button type="button" onClick={onNuevo} className="btn-primario w-full shrink-0 text-sm sm:w-auto"><Lock className="h-4 w-4" /> Cerrar caja de hoy</button>}
      </div>
      {sinCierre.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-white/70 p-2.5 text-xs text-durazno-500"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span><strong>{sinCierre.length === 1 ? '1 día quedó' : `${sinCierre.length} días quedaron`} sin cierre</strong> en los últimos 30: {sinCierre.slice(0, 4).map((d) => new Date(msDia(d)).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })).join(', ')}{sinCierre.length > 4 ? '…' : ''}</span></p>
      )}
    </section>
  );
}

/* ─────────── Pestaña: historial de cierres ─────────── */
export function ListaCierres({ cierres, cargando, onVer, onNuevo }) {
  const cuadrados = cierres.filter((c) => estadoDiferencia(c.totales?.diferencia || 0).id === 'cuadra').length;
  return (
    <>
      <p className="text-xs text-tinta-300">Cada día, al terminar, cuentas lo que de verdad hay en cada cuenta y lo comparas con lo que dice el sistema. Queda un registro por día con quién lo hizo y la justificación de cada diferencia. Toca un día para ver su detalle.</p>
      {cierres.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {[['Cierres', cierres.length, 'text-tinta'], ['Cuadraron', cuadrados, 'text-menta-600'], ['Con diferencia', cierres.length - cuadrados, cierres.length - cuadrados ? 'text-rose-500' : 'text-tinta']].map(([t, v, c]) => (
            <div key={t} className="rounded-3xl bg-papel p-3 text-center"><p className="text-[11px] font-bold uppercase text-tinta-300">{t}</p><p className={`font-display text-lg font-bold ${c}`}>{v}</p></div>
          ))}
        </div>
      )}
      {cargando ? <p className="py-10 text-center text-sm text-tinta-300">Cargando cierres…</p> : cierres.length === 0 ? (
        <div className="rounded-4xl border-2 border-dashed border-tinta-100 p-8 text-center">
          <p className="text-4xl">🔐</p>
          <p className="mt-2 font-display text-lg font-bold text-tinta">Sin cierres todavía</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-tinta-400">Al terminar el día, cierra la caja para saber si la plata cuadra.</p>
          <button type="button" onClick={onNuevo} className="btn-primario mt-4 text-sm"><Lock className="h-4 w-4" /> Cerrar la caja de hoy</button>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {cierres.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onVer(c)} className="flex w-full items-center gap-3 rounded-3xl border-2 border-tinta-50 bg-white p-3.5 text-left transition hover:border-lavanda-200 hover:shadow-sticker-sm">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-lavanda-100 to-chicle-100 font-display text-lg font-bold leading-none text-lavanda-600">{new Date(msDia(diaDeCierre(c))).getDate()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-tinta">{diaLargo(diaDeCierre(c))}</span>
                  <span className="block truncate text-[11px] text-tinta-400">{new Date(msCierre(c)).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })} · {c.por?.nombre || '—'} · entró {pesos(c.periodo?.ingresos || 0)} · salió {pesos(c.periodo?.egresos || 0)}</span>
                  <span className="mt-1 inline-block"><Pastilla dif={c.totales?.diferencia || 0} /></span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-tinta-300" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ─────────── Formulario: hacer un cierre ─────────── */
export function FormularioCierre({ datos, arqueo, cierres, favor = {}, quien, uid, onClose, onGuardado }) {
  // El cierre es del día de hoy: el movimiento cuenta desde las 12:00 a.m.
  const dia = hoyISO();
  const desde = msDia(dia);
  const periodo = useMemo(() => calcularArqueo({ ...datos, desde, hasta: desde + DIA_MS - 1 }), [datos, desde]);
  const movimientos = useMemo(() => movimientosDelDia(datos, periodo, desde, desde + DIA_MS - 1), [datos, periodo, desde]);
  const pendientes = useMemo(() => pendientesDeCobro(arqueo), [arqueo]);
  const [verMovs, setVerMovs] = useState(false);
  const cuentas = arqueo.cuentas.filter((c) => c.nombre !== SIN_CUENTA);
  const [contado, setContado] = useState({});
  const [porque, setPorque] = useState({}); // justificación de cada cuenta con diferencia
  const [nota, setNota] = useState('');
  const [ajustar, setAjustar] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const filas = cuentas.map((c) => {
    const lleno = contado[c.nombre] !== undefined && contado[c.nombre] !== '';
    const valor = lleno ? Math.round(num(contado[c.nombre])) : null;
    // Lo que debería haber = saldo del sistema + el saldo a favor que sigue guardado en esa cuenta
    const aFavor = Math.round(favor[c.nombre] || 0);
    const sistema = Math.round(c.saldo) + aFavor;
    const diferencia = lleno ? valor - sistema : 0;
    return { nombre: c.nombre, sistema, aFavor, contado: valor, diferencia, lleno, justificacion: Math.abs(diferencia) > TOLERANCIA ? String(porque[c.nombre] || '').trim() : '' };
  });
  const faltan = filas.filter((f) => !f.lleno).length;
  const totSistema = filas.reduce((a, f) => a + f.sistema, 0);
  const totContado = filas.reduce((a, f) => a + (f.contado ?? 0), 0);
  const totDif = filas.reduce((a, f) => a + f.diferencia, 0);
  const conDiferencia = filas.filter((f) => f.lleno && Math.abs(f.diferencia) > TOLERANCIA);
  const sobrantes = conDiferencia.filter((f) => f.diferencia > 0);

  const guardar = async () => {
    if (faltan) return notificar.aviso(`Escribe cuánto hay en ${faltan === 1 ? 'la cuenta que falta' : `las ${faltan} cuentas que faltan`} (o toca "Igual").`);
    const sinJustificar = conDiferencia.filter((f) => f.justificacion.length < 5);
    if (sinJustificar.length) return notificar.aviso(`Justifica la diferencia de ${sinJustificar.map((f) => f.nombre).join(', ')}: explica qué pasó.`);
    if (cierres.some((c) => diaDeCierre(c) === dia)) return notificar.aviso('La caja de hoy ya está cerrada.');
    const numero = (Math.max(0, ...cierres.map((c) => Number(c.numero) || 0))) + 1;
    if (conDiferencia.length) {
      const ok = await confirmar({
        titulo: `¿Cerrar con diferencia de ${pesos(Math.abs(totDif))}?`,
        mensaje: `${conDiferencia.map((f) => `${f.nombre}: ${f.diferencia > 0 ? 'sobran' : 'faltan'} ${pesos(Math.abs(f.diferencia))}`).join(' · ')}.${ajustar ? ' Se registrarán ajustes para que el sistema quede igual a lo contado.' : sobrantes.length ? ` Lo que sobra queda como saldo a favor por ${DIAS_SALDO_A_FAVOR} días para pagar pedidos; si no se usa, pasa a su cuenta.` : ' El sistema no se modificará.'}`,
        textoConfirmar: 'Sí, cerrar caja',
      });
      if (!ok) return;
    }
    setGuardando(true);
    try {
      const ahora = new Date();
      const cierre = {
        numero,
        dia,
        fecha: ahora.toISOString(),
        desde: new Date(desde).toISOString(),
        por: { uid: uid || '', nombre: quien || '' },
        cuentas: filas.map(({ nombre, sistema, aFavor, contado: c, diferencia, justificacion }) => ({ nombre, sistema, contado: c, diferencia, ...(aFavor ? { aFavor } : {}), ...(justificacion ? { justificacion } : {}) })),
        saldoAFavor: ajustar ? [] : sobrantes.map((f) => ({ cuenta: f.nombre, valor: f.diferencia })),
        conDiferencia: conDiferencia.length > 0,
        totales: { sistema: totSistema, contado: totContado, diferencia: totDif },
        periodo: {
          ingresos: Math.round(periodo.ingresos), egresos: Math.round(periodo.egresosCuentas),
          ventas: periodo.ventas.length, totalVentas: Math.round(periodo.totalVentas),
          compras: Math.round(periodo.totalCompras), gastos: Math.round(periodo.totalGastos), domicilios: Math.round(periodo.totalDomicilios),
          cuentas: periodo.cuentas.filter((c) => c.ingresos || c.egresos || c.ajustes).map((c) => ({ nombre: c.nombre, ingresos: Math.round(c.ingresos), egresos: Math.round(c.egresos), ajustes: Math.round(c.ajustes) })),
        },
        bolsillos: arqueo.distribucion.map((d) => ({ nombre: d.nombre, disponible: Math.round(d.disponible) })),
        libre: Math.round(arqueo.libre),
        porCobrar: { cantidad: arqueo.porCobrar.length, total: Math.round(arqueo.totalPorCobrar), pedidos: pendientes.slice(0, 50) },
        // Historial del día: cada venta, compra, gasto y movimiento de las cuentas
        movimientos: movimientos.slice(0, 400).map(({ ms, ...m }) => ({ ...m, hora: ms ? new Date(ms).toISOString() : null })),
        deudaPrestamos: Math.round(arqueo.deudaPrestamos),
        nota: nota.trim(),
        ajustado: ajustar && conDiferencia.length > 0,
        creado: serverTimestamp(),
      };
      // Un cierre por día: el documento se llama con la fecha
      const ref = doc(db, COL_CIERRES, dia);
      const lote = writeBatch(db);
      // Firestore no acepta campos "undefined": se limpian (el sello de hora se agrega aparte)
      const { creado, ...resto } = cierre;
      lote.set(ref, { ...JSON.parse(JSON.stringify(resto)), creado });
      if (cierre.ajustado) {
        conDiferencia.forEach((f) => lote.set(doc(collection(db, COL_AJUSTES)), {
          tipo: f.diferencia > 0 ? 'ingreso' : 'egreso',
          cuenta: f.nombre, cuentaDestino: null, valor: Math.abs(f.diferencia), fecha: hoyISO(),
          concepto: `${f.diferencia > 0 ? 'Sobrante' : 'Faltante'} en cierre de caja del ${new Date(desde).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}: ${f.justificacion}`.slice(0, 200),
          cierreId: ref.id, ...(quien ? { registradoPor: quien } : {}), creado: serverTimestamp(),
        }));
      }
      // Sin ajustar: lo que sobra queda como saldo a favor (se puede usar para pagar pedidos)
      if (!cierre.ajustado) {
        sobrantes.forEach((f) => lote.set(doc(collection(db, COL_SOBRANTES)), {
          dia, cierreId: ref.id, cuenta: f.nombre, valor: f.diferencia, justificacion: f.justificacion,
          estado: 'abierto', ...(quien ? { registradoPor: quien } : {}), creado: serverTimestamp(),
        }));
      }
      await lote.commit();
      notificar.exito(!conDiferencia.length ? '¡Caja de hoy cerrada! Todo cuadró 💜' : sobrantes.length && !cierre.ajustado ? `Caja cerrada. ${pesos(sobrantes.reduce((a, f) => a + f.diferencia, 0))} quedan como saldo a favor 💚` : 'Caja de hoy cerrada con diferencia justificada');
      onGuardado?.({ id: ref.id, ...cierre });
    } catch (e) {
      console.error(e);
      notificar.error(e?.code === 'permission-denied'
        ? 'Firebase no deja guardar el cierre: falta publicar la regla de caja_cierres en Firestore › Reglas.'
        : `No se pudo guardar el cierre${e?.message ? `: ${e.message}` : '.'}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <HojaModal titulo="Cierre de caja de hoy" subtitulo={`${diaLargo(dia)} · cuenta lo que hay de verdad en cada cuenta`} icono={Lock} ancho="sm:max-w-2xl" onClose={onClose}
      pie={<button type="button" onClick={guardar} disabled={guardando} className="btn-primario w-full py-3.5 text-base">{guardando ? 'Guardando…' : <><Lock className="h-4 w-4" /> Cerrar caja{faltan ? ` (faltan ${faltan})` : ''}</>}</button>}>
      <div className="space-y-5 p-5">
        {/* Movimiento del periodo */}
        <section className="rounded-3xl bg-gradient-to-br from-lavanda-50 to-chicle-50 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-lavanda-600">Movimiento de hoy</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div><p className="text-[11px] text-tinta-400">Entró</p><p className="font-display text-lg font-bold text-menta-600">+{pesos(periodo.ingresos)}</p></div>
            <div><p className="text-[11px] text-tinta-400">Salió</p><p className="font-display text-lg font-bold text-durazno-500">−{pesos(periodo.egresosCuentas)}</p></div>
            <div><p className="text-[11px] text-tinta-400">Ventas</p><p className="font-display text-lg font-bold text-tinta">{periodo.ventas.length}</p></div>
          </div>
        </section>

        {/* Lo que pasó hoy: ayuda a encontrar de dónde sale una diferencia */}
        <section>
          <button type="button" onClick={() => setVerMovs(!verMovs)} className="flex w-full items-center justify-between gap-2 text-left">
            <span className="flex items-center gap-2 font-display text-base font-bold text-tinta"><FileText className="h-5 w-5 text-lavanda-500" /> Lo que pasó hoy ({movimientos.length})</span>
            <span className="text-xs font-bold text-lavanda-600">{verMovs ? 'Ocultar' : 'Ver detalle'}</span>
          </button>
          {verMovs && <div className="mt-2 max-h-72 overflow-y-auto"><ListaMovimientos movimientos={movimientos} vacio="Hoy no se ha registrado ningún movimiento de plata." /></div>}
        </section>

        {/* Conteo por cuenta */}
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-tinta"><Wallet className="h-5 w-5 text-lavanda-500" /> ¿Cuánto hay en cada cuenta?</h3>
            <button type="button" onClick={() => setContado(Object.fromEntries(filas.map((f) => [f.nombre, String(f.sistema)])))} className="text-xs font-bold text-lavanda-600">Todo igual al sistema</button>
          </div>
          <div className="space-y-2.5">
            {filas.map((f) => (
              <div key={f.nombre} className={`rounded-3xl border-2 p-3 transition ${!f.lleno ? 'border-tinta-100' : Math.abs(f.diferencia) <= TOLERANCIA ? 'border-menta-200 bg-menta-50/40' : f.diferencia > 0 ? 'border-cielo-200 bg-cielo-50/40' : 'border-rose-200 bg-rose-50/40'}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-tinta">{f.nombre}</p>
                  <p className="text-right text-[11px] text-tinta-400">Sistema: <strong className="text-tinta">{pesos(f.sistema)}</strong>{f.aFavor > 0 && <span className="block text-menta-600">incluye saldo a favor {pesos(f.aFavor)}</span>}</p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-tinta-300">$</span>
                    <input type="number" inputMode="numeric" value={contado[f.nombre] ?? ''} onChange={(e) => setContado({ ...contado, [f.nombre]: e.target.value })}
                      placeholder="Lo que hay de verdad" className="campo pl-8" aria-label={`Contado en ${f.nombre}`} />
                  </div>
                  <button type="button" onClick={() => setContado({ ...contado, [f.nombre]: String(f.sistema) })} className="btn-suave shrink-0 px-3 text-xs" title="Igual al sistema"><Equal className="h-4 w-4" /> Igual</button>
                </div>
                {f.lleno && <div className="mt-2 flex items-center justify-between gap-2"><span className="text-[11px] text-tinta-400">Diferencia: <strong className={f.diferencia ? (f.diferencia > 0 ? 'text-cielo-400' : 'text-rose-500') : 'text-menta-600'}>{f.diferencia > 0 ? '+' : ''}{pesos(f.diferencia)}</strong></span><Pastilla dif={f.diferencia} /></div>}
                {f.lleno && Math.abs(f.diferencia) > TOLERANCIA && (
                  <label className="mt-2 block">
                    <span className="text-[11px] font-bold text-tinta-500">¿Por qué {f.diferencia > 0 ? 'sobran' : 'faltan'} {pesos(Math.abs(f.diferencia))}? *</span>
                    <input value={porque[f.nombre] || ''} onChange={(e) => setPorque({ ...porque, [f.nombre]: e.target.value.slice(0, 160) })} className="campo mt-1 text-sm"
                      placeholder={f.diferencia > 0 ? 'Ej. Venta en efectivo que no se registró' : 'Ej. Pagué un domicilio en efectivo y no lo anoté'} />
                  </label>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Totales */}
        <section className="rounded-3xl border-2 border-tinta-50 p-4">
          <dl className="divide-y divide-tinta-50 text-sm">
            <div className="flex justify-between py-1.5"><dt className="text-tinta-500">Según el sistema</dt><dd className="font-mono text-tinta">{pesos(totSistema)}</dd></div>
            <div className="flex justify-between py-1.5"><dt className="text-tinta-500">Contado</dt><dd className="font-mono text-tinta">{faltan ? '—' : pesos(totContado)}</dd></div>
            <div className="flex items-center justify-between py-1.5"><dt className="font-bold text-tinta">Diferencia</dt><dd>{faltan ? <span className="text-xs text-tinta-300">Completa todas las cuentas</span> : <Pastilla dif={totDif} />}</dd></div>
          </dl>
        </section>

        {/* Si sobra plata, muchas veces es un pedido que se cobró y no se registró */}
        {filas.some((f) => f.lleno && f.diferencia > TOLERANCIA) && pendientes.length > 0 && (
          <section className="rounded-3xl border-2 border-dashed border-cielo-200 bg-cielo-50/50 p-3.5">
            <p className="text-sm font-bold text-tinta">💡 ¿El sobrante es de alguno de estos pedidos sin cobrar?</p>
            <p className="text-[11px] text-tinta-500">Están entregados o enviados pero sin el pago registrado. Si ya te pagaron, regístralo en Ventas o Pedidos y vuelve a abrir el cierre.</p>
            <ul className="mt-2 space-y-1">
              {pendientes.slice(0, 8).map((x) => (
                <li key={x.ref + x.cliente} className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 text-xs">
                  <span className="min-w-0 truncate"><span className="font-mono font-bold text-lavanda-600">{x.ref}</span> · {x.cliente}</span>
                  <strong className="shrink-0 text-tinta">{pesos(x.valor)}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}

        {conDiferencia.length > 0 && (
          <label className="flex cursor-pointer items-start gap-3 rounded-3xl bg-durazno-50 p-3.5">
            <input type="checkbox" checked={ajustar} onChange={(e) => setAjustar(e.target.checked)} className="mt-0.5 h-5 w-5 accent-lavanda-500" />
            <span className="text-sm text-tinta-700"><strong>Ajustar el sistema a lo contado.</strong> Registra una entrada (sobrante) o un retiro (faltante) en cada cuenta con diferencia, y el saldo queda igual al real enseguida. {sobrantes.length > 0 && <>Si no lo marcas, lo que sobra queda como <strong className="text-menta-600">saldo a favor</strong> por {DIAS_SALDO_A_FAVOR} días para pagar pedidos; si no se usa, pasa solo a su cuenta.</>}</span>
          </label>
        )}

        <label className="block">
          <span className="etiqueta">Observaciones del día (opcional)</span>
          <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 500))} rows={2} className="campo" placeholder="Ej. Día de mucha venta por el regreso a clases" />
        </label>
      </div>
    </HojaModal>
  );
}

/* ─────────── Texto del cierre (compartir e imprimir) ─────────── */
function textoCierre(c) {
  const l = [
    `🔐 Cierre de caja · Cosmos Cute`,
    `📅 ${diaLargo(diaDeCierre(c))} (cerrado ${fechaHora(msCierre(c))})`,
    `👤 ${c.por?.nombre || '—'}`,
    '',
    ...c.cuentas.map((x) => `• ${x.nombre}: sistema ${pesos(x.sistema)} · contado ${pesos(x.contado)}${x.diferencia ? ` (${x.diferencia > 0 ? '+' : ''}${pesos(x.diferencia)})` : ' ✔'}${x.justificacion ? `\n   ↳ ${x.justificacion}` : ''}`),
    '',
    `Total sistema: ${pesos(c.totales.sistema)}`,
    `Total contado: ${pesos(c.totales.contado)}`,
    `Resultado: ${estadoDiferencia(c.totales.diferencia).texto}`,
    '',
    `Movimiento del día: entró ${pesos(c.periodo?.ingresos || 0)} · salió ${pesos(c.periodo?.egresos || 0)} · ${c.periodo?.ventas || 0} ventas`,
  ];
  if ((c.movimientos || []).length) {
    l.push('', 'Movimientos del día:');
    c.movimientos.forEach((m) => l.push(`${m.valor >= 0 && m.tipo !== 'traslado' ? '+' : m.tipo === 'traslado' ? '⇄' : '−'}${pesos(Math.abs(m.valor))} · ${(TIPOS_MOV[m.tipo] || {}).texto || m.tipo}${m.ref ? ` ${m.ref}` : ''} · ${m.detalle} · ${m.cuenta}`));
  }
  if (c.nota) l.push('', `📝 ${c.nota}`);
  return l.join('\n');
}

function imprimirCierre(c) {
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (s) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[s]));
  const filas = c.cuentas.map((x) => `<tr><td>${esc(x.nombre)}${x.justificacion ? `<div class="porque">${esc(x.justificacion)}</div>` : ''}</td><td>${pesos(x.sistema)}</td><td>${pesos(x.contado)}</td><td class="${x.diferencia < -TOLERANCIA ? 'mal' : x.diferencia > TOLERANCIA ? 'sobra' : 'ok'}">${x.diferencia > 0 ? '+' : ''}${pesos(x.diferencia)}</td></tr>`).join('');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cierre de caja ${esc(diaDeCierre(c))}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;color:#2d2342;max-width:720px;margin:32px auto;padding:0 20px}h1{margin:0;font-size:24px}.sub{color:#7a6f8f;margin:4px 0 20px}
table{width:100%;border-collapse:collapse;margin:12px 0}th,td{text-align:left;padding:8px;border-bottom:1px solid #eee;font-size:14px}th{background:#f4f0ff;font-size:12px;text-transform:uppercase}
td:not(:first-child),th:not(:first-child){text-align:right}.ok{color:#1f9d6b}.mal{color:#e11d48}.sobra{color:#0284c7}.total td{font-weight:700}.caja{background:#faf7ff;border-radius:12px;padding:12px 16px;margin:12px 0;font-size:14px}
.porque{font-size:12px;color:#7a6f8f;font-weight:400;margin-top:2px}.firma{margin-top:48px;display:flex;gap:40px}.firma div{flex:1;border-top:1px solid #999;padding-top:6px;font-size:12px;color:#7a6f8f}</style></head><body>
<h1>Cierre de caja · Cosmos Cute</h1><p class="sub">${esc(diaLargo(diaDeCierre(c)))}</p><p class="sub">Cerrado ${esc(fechaHora(msCierre(c)))} · Por ${esc(c.por?.nombre || '—')}</p>
<table><thead><tr><th>Cuenta</th><th>Sistema</th><th>Contado</th><th>Diferencia</th></tr></thead><tbody>${filas}
<tr class="total"><td>Total</td><td>${pesos(c.totales.sistema)}</td><td>${pesos(c.totales.contado)}</td><td>${c.totales.diferencia > 0 ? '+' : ''}${pesos(c.totales.diferencia)}</td></tr></tbody></table>
<div class="caja"><strong>Resultado:</strong> ${esc(estadoDiferencia(c.totales.diferencia).texto)}${c.ajustado ? ' · sistema ajustado a lo contado' : ''}</div>
<div class="caja"><strong>Movimiento del día:</strong> entró ${pesos(c.periodo?.ingresos || 0)} · salió ${pesos(c.periodo?.egresos || 0)} · ${c.periodo?.ventas || 0} ventas (${pesos(c.periodo?.totalVentas || 0)}) · compras ${pesos(c.periodo?.compras || 0)} · gastos ${pesos(c.periodo?.gastos || 0)}</div>
<div class="caja"><strong>Pendientes:</strong> por cobrar ${pesos(c.porCobrar?.total || 0)} (${c.porCobrar?.cantidad || 0} pedidos) · préstamos por pagar ${pesos(c.deudaPrestamos || 0)}</div>
${(c.movimientos || []).length ? `<h3 style="margin-top:20px">Movimientos del día</h3><table><thead><tr><th>Tipo</th><th style="text-align:left">Detalle</th><th style="text-align:left">Cuenta</th><th>Valor</th></tr></thead><tbody>${c.movimientos.map((m) => `<tr><td>${esc((TIPOS_MOV[m.tipo] || {}).texto || m.tipo)}</td><td style="text-align:left">${m.ref ? `<b>${esc(m.ref)}</b> · ` : ''}${esc(m.detalle)}</td><td style="text-align:left">${esc(m.cuenta)}</td><td class="${m.tipo === 'traslado' ? '' : m.valor >= 0 ? 'ok' : 'mal'}">${m.tipo === 'traslado' ? '' : m.valor >= 0 ? '+' : '−'}${pesos(Math.abs(m.valor))}</td></tr>`).join('')}</tbody></table>` : ''}
${c.nota ? `<div class="caja"><strong>Observaciones:</strong> ${esc(c.nota)}</div>` : ''}
<div class="firma"><div>Entrega</div><div>Recibe / revisa</div></div>
<script>window.onload=()=>window.print()</script></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return notificar.aviso('Permite las ventanas emergentes para imprimir el cierre.');
  w.document.write(html);
  w.document.close();
}

/* ─────────── Detalle de un cierre ─────────── */
export function DetalleCierre({ cierre: c, esAdmin, onClose }) {
  const [borrando, setBorrando] = useState(false);
  const compartir = async () => {
    const texto = textoCierre(c);
    try {
      if (navigator.share) await navigator.share({ title: 'Cierre de caja', text: texto });
      else { await navigator.clipboard.writeText(texto); notificar.exito('Resumen copiado. Pégalo donde quieras 📋'); }
    } catch { /* el usuario cerró el menú de compartir */ }
  };
  const eliminar = async () => {
    const ok = await confirmar({ titulo: `¿Eliminar el cierre del ${new Date(msDia(diaDeCierre(c))).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}?`, mensaje: c.ajustado ? 'También se borrarán los ajustes que hizo en las cuentas, y los saldos volverán a como estaban.' : (c.saldoAFavor || []).length ? 'También se borrará el saldo a favor que dejó este cierre. Los pedidos que lo usaron quedarán con ese pago en su cuenta.' : 'Se borrará del historial. Los saldos no cambian.', textoConfirmar: 'Sí, eliminar', peligro: true });
    if (!ok) return;
    setBorrando(true);
    try {
      // Ajustes del cierre (o de su saldo a favor que ya pasó a la cuenta) y su saldo a favor
      const [ajustes, sobrantes] = await Promise.all([
        getDocs(query(collection(db, COL_AJUSTES), where('cierreId', '==', c.id))),
        getDocs(query(collection(db, COL_SOBRANTES), where('cierreId', '==', c.id))),
      ]);
      await Promise.all([...ajustes.docs, ...sobrantes.docs].map((d) => deleteDoc(d.ref)));
      await deleteDoc(doc(db, COL_CIERRES, c.id));
      notificar.exito('Cierre eliminado');
      onClose();
    } catch (e) {
      console.error(e);
      notificar.error('No se pudo eliminar el cierre.');
      setBorrando(false);
    }
  };
  const est = estadoDiferencia(c.totales?.diferencia || 0);

  return (
    <HojaModal titulo="Cierre de caja" subtitulo={diaLargo(diaDeCierre(c))} icono={Lock} ancho="sm:max-w-2xl" onClose={onClose}
      pie={
        <div className="flex gap-2">
          <button type="button" onClick={compartir} className="btn-suave flex-1"><Share2 className="h-4 w-4" /> Compartir</button>
          <button type="button" onClick={() => imprimirCierre(c)} className="btn-primario flex-1"><Printer className="h-4 w-4" /> Imprimir / PDF</button>
        </div>
      }>
      <div className="space-y-4 p-5">
        <div className={`flex items-center gap-3 rounded-3xl p-4 ${est.id === 'cuadra' ? 'bg-menta-50' : est.id === 'sobra' ? 'bg-cielo-50' : 'bg-rose-50'}`}>
          <est.icono className={`h-8 w-8 shrink-0 ${est.id === 'cuadra' ? 'text-menta-600' : est.id === 'sobra' ? 'text-cielo-400' : 'text-rose-500'}`} />
          <div className="min-w-0">
            <p className="font-display text-xl font-bold text-tinta">{est.id === 'cuadra' ? '¡La caja cuadró!' : est.texto}</p>
            <p className="text-xs text-tinta-500">Contado {pesos(c.totales?.contado || 0)} de {pesos(c.totales?.sistema || 0)} en el sistema{c.ajustado ? ' · el sistema se ajustó a lo contado' : ''}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-500">
          <span className="flex items-center gap-1"><User className="h-3.5 w-3.5" /> {c.por?.nombre || '—'}</span>
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Cerrado {fechaHora(msCierre(c))}</span>
        </div>

        {/* Cuentas */}
        <section className="overflow-hidden rounded-3xl border-2 border-tinta-50">
          <table className="w-full text-sm">
            <thead className="bg-lavanda-50 text-[11px] uppercase text-tinta-400"><tr><th className="p-2.5 text-left">Cuenta</th><th className="p-2.5 text-right">Sistema</th><th className="p-2.5 text-right">Contado</th><th className="p-2.5 text-right">Dif.</th></tr></thead>
            <tbody className="divide-y divide-tinta-50">
              {c.cuentas.map((x) => (
                <Fragment key={x.nombre}>
                <tr className={x.justificacion ? '[&>td]:pb-1' : ''}>
                  <td className="p-2.5 font-bold text-tinta">{x.nombre}</td>
                  <td className="p-2.5 text-right font-mono text-tinta-500">{pesos(x.sistema)}</td>
                  <td className="p-2.5 text-right font-mono text-tinta">{pesos(x.contado)}</td>
                  <td className={`p-2.5 text-right font-mono font-bold ${Math.abs(x.diferencia) <= TOLERANCIA ? 'text-menta-600' : x.diferencia > 0 ? 'text-cielo-400' : 'text-rose-500'}`}>{x.diferencia > 0 ? '+' : ''}{pesos(x.diferencia)}</td>
                </tr>
                {x.justificacion && <tr className="!border-t-0"><td colSpan={4} className="px-2.5 pb-2.5 pt-0 text-xs text-tinta-500"><span className="rounded-xl bg-limon-50 px-2 py-1 inline-block">💬 {x.justificacion}</span></td></tr>}
                </Fragment>
              ))}
              <tr className="bg-papel font-bold"><td className="p-2.5">Total</td><td className="p-2.5 text-right font-mono">{pesos(c.totales?.sistema || 0)}</td><td className="p-2.5 text-right font-mono">{pesos(c.totales?.contado || 0)}</td><td className="p-2.5 text-right font-mono">{(c.totales?.diferencia || 0) > 0 ? '+' : ''}{pesos(c.totales?.diferencia || 0)}</td></tr>
            </tbody>
          </table>
        </section>

        {/* Periodo */}
        <section className="rounded-3xl border-2 border-tinta-50 p-4">
          <h3 className="mb-2 flex items-center gap-2 font-display text-base font-bold text-tinta"><FileText className="h-4 w-4 text-lavanda-500" /> Movimiento del día</h3>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
            {[['Entró', `+${pesos(c.periodo?.ingresos || 0)}`, 'text-menta-600'], ['Salió', `−${pesos(c.periodo?.egresos || 0)}`, 'text-durazno-500'], ['Ventas cobradas', `${c.periodo?.ventas || 0} · ${pesos(c.periodo?.totalVentas || 0)}`, 'text-tinta'],
              ['Compras', pesos(c.periodo?.compras || 0), 'text-tinta'], ['Gastos', pesos(c.periodo?.gastos || 0), 'text-tinta'], ['Domicilios', pesos(c.periodo?.domicilios || 0), 'text-tinta-500']].map(([t, v, k]) => (
              <div key={t} className="rounded-2xl bg-papel-100 p-2.5"><p className="text-tinta-400">{t}</p><p className={`font-bold ${k}`}>{v}</p></div>
            ))}
          </div>
        </section>

        {/* Historial del día */}
        <section>
          <h3 className="mb-2 flex items-center gap-2 font-display text-base font-bold text-tinta"><FileText className="h-4 w-4 text-lavanda-500" /> Movimientos del día ({(c.movimientos || []).length})</h3>
          <ListaMovimientos movimientos={c.movimientos || []} />
        </section>

        {/* Bolsillos y pendientes al cerrar */}
        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-3xl border-2 border-tinta-50 p-4">
            <h3 className="mb-2 flex items-center gap-2 font-display text-base font-bold text-tinta"><PiggyBank className="h-4 w-4 text-lavanda-500" /> Bolsillos al cerrar</h3>
            <ul className="space-y-1 text-xs">
              {(c.bolsillos || []).map((b) => <li key={b.nombre} className="flex justify-between"><span className="text-tinta-500">🐷 {b.nombre}</span><strong className={b.disponible < 0 ? 'text-rose-500' : 'text-tinta'}>{pesos(b.disponible)}</strong></li>)}
              <li className="flex justify-between border-t border-tinta-50 pt-1"><span className="text-tinta-500">Disponible sin bolsillo</span><strong className="text-tinta">{pesos(c.libre || 0)}</strong></li>
            </ul>
          </div>
          <div className="rounded-3xl border-2 border-tinta-50 p-4">
            <h3 className="mb-2 flex items-center gap-2 font-display text-base font-bold text-tinta"><Receipt className="h-4 w-4 text-lavanda-500" /> Pendientes</h3>
            <ul className="space-y-1 text-xs">
              <li className="flex justify-between"><span className="text-tinta-500">Por cobrar ({c.porCobrar?.cantidad || 0})</span><strong className="text-tinta">{pesos(c.porCobrar?.total || 0)}</strong></li>
              <li className="flex justify-between"><span className="flex items-center gap-1 text-tinta-500"><Landmark className="h-3 w-3" /> Préstamos por pagar</span><strong className="text-durazno-500">{pesos(c.deudaPrestamos || 0)}</strong></li>
            </ul>
            {(c.porCobrar?.pedidos || []).length > 0 && (
              <ul className="mt-2 space-y-0.5 border-t border-tinta-50 pt-2 text-[11px]">
                {c.porCobrar.pedidos.slice(0, 10).map((x) => <li key={x.ref + x.cliente} className="flex justify-between gap-2"><span className="truncate text-tinta-500"><span className="font-mono text-lavanda-600">{x.ref}</span> · {x.cliente}</span><span className="shrink-0 text-tinta">{pesos(x.valor)}</span></li>)}
              </ul>
            )}
          </div>
        </section>

        {c.nota && <p className="rounded-3xl bg-limon-50 p-3.5 text-sm text-tinta-700"><strong className="block text-[11px] uppercase tracking-wide text-tinta-400">Observaciones del día</strong>{c.nota}</p>}
        {(c.saldoAFavor || []).length > 0 && <p className="rounded-3xl bg-menta-50 p-3.5 text-sm text-tinta-700">💚 <strong>Saldo a favor:</strong> {c.saldoAFavor.map((x) => `${pesos(x.valor)} en ${x.cuenta}`).join(' · ')}. Sirve para pagar pedidos durante {DIAS_SALDO_A_FAVOR} días; lo que no se use pasa a su cuenta.</p>}
        {c.cuentas.some((x) => x.diferencia < -TOLERANCIA) && !c.ajustado && <p className="flex items-start gap-2 text-[11px] text-tinta-400"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> En este cierre no se ajustó el faltante: la diferencia sigue en los saldos hasta que la corrijas.</p>}

        {esAdmin && <button type="button" onClick={eliminar} disabled={borrando} className="flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-xs font-bold text-rose-500 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5" /> {borrando ? 'Eliminando…' : 'Eliminar este cierre'}</button>}
      </div>
    </HojaModal>
  );
}

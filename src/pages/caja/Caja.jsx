import { Fragment, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import {
  Wallet, TrendingUp, TrendingDown, Receipt, ShoppingCart, ArrowLeftRight, PieChart, Plus, Search, Pencil, Trash2,
  CheckCircle2, XCircle, AlertTriangle, Settings2, Landmark, Banknote, Smartphone, KeyRound, Truck, Sparkles, PackageCheck, X, PiggyBank,
  ChevronDown, ChevronRight, ArrowDownCircle, ArrowUpCircle, Lock, Printer,
} from 'lucide-react';
import HojaModal from '../../components/ui/HojaModal';
import { numeroDePedido } from '../../lib/numeroPedido';
import MenuPuntos from '../../components/ui/MenuPuntos';
import BuscadorInventario from '../../components/ui/BuscadorInventario';
import { notificar, confirmar } from '../../components/ui/Notificaciones';
import {
  calcularArqueo, flujoMensual, ventasPorProducto, pesos, num, fechaMs, totalCompra, normalizarCuenta,
  SIN_CUENTA, ESTADOS_COMPRA, subtotalPedido, LIBRE, historialDistribucion,
} from '../../lib/finanzas';
import { useConfigCaja, guardarConfigCaja, useColeccion, cargarCompraAlInventario, revertirCompraDelInventario, itemsDeCompra, resumenCompra, hoyISO, COL_COMPRAS, COL_GASTOS, COL_AJUSTES } from '../../lib/caja';
import FormularioProducto from '../inventario/FormularioProducto';
import DetalleCaja from './DetalleCaja';
import { COL_CIERRES, TarjetaUltimoCierre, ListaCierres, FormularioCierre, DetalleCierre } from './CierresCaja';
import ModalAutorizacion from '../../components/ui/Autorizacion';
import { imprimirReporte } from '../../lib/reporte';
import { useSobrantes, saldosConUso, favorPorCuenta, COL_SOBRANTES, fechaCortaDia } from '../../lib/saldoAFavor';
import { TarjetaSaldoAFavor, OpcionSaldoAFavor } from './SaldoAFavor';
import { useSesionActual } from '../../lib/auth';

/* ─────────────────────────── utilidades de vista ─────────────────────────── */

const ICONO_CUENTA = { NEQUI: Smartphone, EFECTIVO: Banknote, 'LLAVE NU': KeyRound };
const TONO_CUENTA = {
  NEQUI: 'from-chicle-400 to-lavanda-500',
  EFECTIVO: 'from-menta-400 to-menta-600',
  'LLAVE NU': 'from-lavanda-500 to-noche-500',
};
const iconoCuenta = (c) => ICONO_CUENTA[c] || (c === SIN_CUENTA ? AlertTriangle : Landmark);
const tonoCuenta = (c) => TONO_CUENTA[c] || (c === SIN_CUENTA ? 'from-durazno-300 to-durazno-500' : 'from-cielo-300 to-lavanda-500');

const fechaCorta = (ms) => (ms ? new Date(ms).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Sin fecha');

const PERIODOS = [
  { id: 'mes', texto: 'Este mes' },
  { id: 'anterior', texto: 'Mes anterior' },
  { id: 'anio', texto: 'Este año' },
  { id: 'todo', texto: 'Todo' },
];
function rangoPeriodo(id) {
  const h = new Date();
  if (id === 'mes') return [new Date(h.getFullYear(), h.getMonth(), 1).getTime(), Infinity];
  if (id === 'anterior') return [new Date(h.getFullYear(), h.getMonth() - 1, 1).getTime(), new Date(h.getFullYear(), h.getMonth(), 1).getTime() - 1];
  if (id === 'anio') return [new Date(h.getFullYear(), 0, 1).getTime(), Infinity];
  return [0, Infinity];
}

function Tarjeta({ titulo, valor, detalle, icono: Icono, tono = 'bg-lavanda-100 text-lavanda-600', valorClase = 'text-tinta' }) {
  return (
    <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
      <div className="flex items-center gap-2">
        <span className={`grid h-8 w-8 place-items-center rounded-xl ${tono}`}><Icono className="h-4 w-4" /></span>
        <p className="text-[11px] font-bold uppercase tracking-wider text-tinta-300">{titulo}</p>
      </div>
      <p className={`mt-2 font-display text-2xl font-bold ${valorClase}`}>{valor}</p>
      {detalle && <p className="text-xs text-tinta-300">{detalle}</p>}
    </div>
  );
}

function Vacio({ emoji, titulo, texto }) {
  return (
    <div className="rounded-4xl border-2 border-dashed border-lavanda-200 py-12 text-center">
      <p className="text-4xl">{emoji}</p>
      <p className="mt-2 font-display font-semibold text-tinta">{titulo}</p>
      <p className="text-sm text-tinta-300">{texto}</p>
    </div>
  );
}

function SelectorCuenta({ cuentas, valor, onCambiar, opcional = false }) {
  return (
    <div className="flex flex-wrap gap-2">
      {cuentas.map((c) => {
        const Icono = iconoCuenta(c);
        return (
          <button key={c} type="button" onClick={() => onCambiar(c)}
            className={`flex items-center gap-1.5 rounded-2xl border-2 px-3 py-2 text-sm font-bold transition ${valor === c ? 'border-tinta bg-lavanda-50 text-tinta shadow-sticker-sm' : 'border-tinta-100 text-tinta-500 hover:border-lavanda-300'}`}>
            <Icono className="h-4 w-4 text-lavanda-500" /> {c}
          </button>
        );
      })}
      {opcional && (
        <button type="button" onClick={() => onCambiar('')}
          className={`rounded-2xl border-2 px-3 py-2 text-sm font-bold transition ${!valor ? 'border-tinta bg-durazno-50 text-tinta' : 'border-tinta-100 text-tinta-300 hover:border-durazno-300'}`}>
          Sin cuenta
        </button>
      )}
    </div>
  );
}

/**
 * Botones para elegir un bolsillo, con lo que tiene cada uno. `monto` avisa si no alcanza.
 * Con `libre` aparece también el "Disponible" (la plata que no está en ningún bolsillo).
 */
function SelectorBolsillo({ bolsillos = [], valor, onCambiar, monto = 0, libre, excluir }) {
  const opciones = [
    ...(libre !== undefined ? [{ nombre: LIBRE, texto: 'Disponible (sin bolsillo)', saldo: libre }] : []),
    ...bolsillos.map((b) => ({ nombre: String(b.nombre).toUpperCase(), texto: String(b.nombre).toUpperCase(), saldo: b.disponible })),
  ].filter((o) => o.nombre !== excluir);
  const elegido = opciones.find((o) => o.nombre === valor);
  const falta = elegido && monto > 0 && monto > elegido.saldo ? monto - Math.max(0, elegido.saldo) : 0;
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {opciones.map((o) => (
          <button key={o.nombre} type="button" onClick={() => onCambiar(o.nombre)}
            className={`rounded-2xl border-2 px-2 py-2 text-left transition ${valor === o.nombre ? 'border-tinta bg-lavanda-50' : 'border-tinta-100 hover:border-lavanda-300'}`}>
            <span className="block truncate text-[11px] font-bold text-tinta">{o.texto}</span>
            <span className={`block text-[11px] font-semibold ${o.saldo < 0 ? 'text-rose-500' : 'text-tinta-300'}`}>{pesos(o.saldo)}</span>
          </button>
        ))}
      </div>
      {falta > 0 && <p className="mt-2 flex items-start gap-1.5 rounded-2xl bg-durazno-50 p-2.5 text-[11px] text-tinta-700"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-durazno-500" /><span>Este bolsillo no alcanza: le faltan {pesos(falta)}. Antes, pasa plata a este bolsillo con <strong>“Mover plata”</strong> en el Arqueo.</span></p>}
    </div>
  );
}

const Campo = ({ etiqueta, children, className = '' }) => (
  <label className={`block ${className}`}><span className="etiqueta">{etiqueta}</span>{children}</label>
);

/* ─────────────────────────── Formularios ─────────────────────────── */

function FormularioPagos({ venta, cuentas, saldos = [], onClose }) {
  // Pagos guardados en el pedido (con su saldo a favor, si se usó); el de saldo a favor se maneja aparte
  const originales = Array.isArray(venta.pedido?.pagos) ? venta.pedido.pagos : [];
  const previoFavor = originales.find((p) => p.sobranteId);
  const [favor, setFavor] = useState(previoFavor ? { sobranteId: previoFavor.sobranteId, valor: num(previoFavor.valor), cuenta: normalizarCuenta(previoFavor.medio) } : null);
  const [pagos, setPagos] = useState(() => {
    const normales = previoFavor ? originales.filter((p) => !p.sobranteId).map((p) => ({ medio: normalizarCuenta(p.medio), valor: num(p.valor) })) : venta.pagos.filter((p) => p.medio !== SIN_CUENTA).map((p) => ({ ...p }));
    return normales.length || previoFavor ? normales : [{ medio: cuentas[0], valor: venta.subtotal }];
  });
  // Lo que este pedido ya usaba vuelve a contar como disponible mientras se edita
  const saldosEdit = saldos.map((s) => (previoFavor && s.id === previoFavor.sobranteId ? { ...s, disponible: s.disponible + num(previoFavor.valor) } : s));
  const [guardando, setGuardando] = useState(false);
  const asignado = pagos.reduce((a, p) => a + num(p.valor), 0) + (favor ? num(favor.valor) : 0);
  const falta = venta.subtotal - asignado;
  const elegirFavor = (f) => {
    setFavor(f);
    // Se ajusta el primer pago para que el total siga completo
    const resto = Math.max(0, venta.subtotal - (f ? num(f.valor) : 0));
    setPagos((l) => (resto === 0 ? [] : l.length ? l.map((x, j) => (j === 0 ? { ...x, valor: resto - l.slice(1).reduce((a, y) => a + num(y.valor), 0) } : x)) : [{ medio: cuentas[0], valor: resto }]));
  };

  const guardar = async () => {
    if (Math.abs(falta) > 0.5) return notificar.aviso(falta > 0 ? `Faltan ${pesos(falta)} por asignar.` : `Te pasaste ${pesos(-falta)} del valor de la venta.`);
    if (pagos.some((p) => !p.medio)) return notificar.aviso('Elige la cuenta de cada pago.');
    setGuardando(true);
    try {
      const limpios = [
        ...(favor && num(favor.valor) > 0 ? [{ medio: normalizarCuenta(favor.cuenta), valor: Math.round(num(favor.valor)), sobranteId: favor.sobranteId }] : []),
        ...pagos.filter((p) => num(p.valor) > 0).map((p) => ({ medio: normalizarCuenta(p.medio), valor: Math.round(num(p.valor)) })),
      ];
      await updateDoc(doc(db, 'pedidos', venta.id), { pagos: limpios, medioPago: limpios[0]?.medio || '' });
      notificar.exito('Medio de pago guardado 💜');
      onClose();
    } catch (e) {
      console.error(e);
      notificar.error('No se pudo guardar el medio de pago.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <HojaModal titulo="¿Cómo pagó el cliente?" subtitulo={`${numeroDePedido(venta.pedido)} · ${venta.cliente} · ${pesos(venta.subtotal)} en productos`} icono={Wallet} onClose={onClose}
      pie={<button onClick={guardar} disabled={guardando} className="btn-primario w-full py-3.5 text-base">{guardando ? 'Guardando…' : 'Guardar'}</button>}>
      <div className="space-y-4 p-5">
        <OpcionSaldoAFavor saldos={saldosEdit} total={venta.subtotal} valor={favor} onCambiar={elegirFavor} />
        {pagos.map((p, i) => (
          <div key={i} className="space-y-2 rounded-3xl border-2 border-tinta-50 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-tinta-300">Pago {i + 1}</p>
              {(pagos.length > 1 || favor) && <button type="button" onClick={() => setPagos((l) => l.filter((_, j) => j !== i))} className="text-xs font-bold text-rose-500">Quitar</button>}
            </div>
            <SelectorCuenta cuentas={cuentas} valor={p.medio} onCambiar={(m) => setPagos((l) => l.map((x, j) => (j === i ? { ...x, medio: m } : x)))} />
            <input type="number" min="0" value={p.valor} onChange={(e) => setPagos((l) => l.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))} className="campo" aria-label="Valor" />
          </div>
        ))}
        <button type="button" onClick={() => setPagos((l) => [...l, { medio: cuentas.find((c) => !l.some((x) => x.medio === c)) || cuentas[0], valor: Math.max(0, falta) }])} className="btn-suave w-full text-sm">
          <Plus className="h-4 w-4" /> Dividir el pago en otra cuenta
        </button>
        <div className={`rounded-2xl p-3 text-sm font-bold ${Math.abs(falta) <= 0.5 ? 'bg-menta-50 text-menta-600' : 'bg-durazno-50 text-durazno-500'}`}>
          {Math.abs(falta) <= 0.5 ? '✓ El valor está completo' : falta > 0 ? `Faltan ${pesos(falta)} por asignar` : `Sobran ${pesos(-falta)}`}
        </div>
        {venta.domicilio > 0 && <p className="text-xs text-tinta-300">🛵 El domicilio ({pesos(venta.domicilio)}) no se registra: es dinero del domiciliario.</p>}
      </div>
    </HojaModal>
  );
}

function FormularioCompra({ compra, inventario, categorias, cuentas, bolsillos = [], onClose }) {
  const [f, setF] = useState(() => ({
    fecha: compra?.fecha || hoyISO(),
    proveedor: compra?.proveedor || '',
    factura: compra?.factura || '',
    medioPago: compra?.medioPago ?? cuentas[cuentas.length - 1] ?? '',
    estado: compra?.estado || 'PENDIENTE',
    nota: compra?.nota || '',
    bolsillo: compra?.bolsillo || String(bolsillos.find((b) => b.compras)?.nombre || bolsillos[0]?.nombre || '').toUpperCase(),
  }));
  // Varios productos en una sola factura
  const [items, setItems] = useState(() => itemsDeCompra(compra).map((it, i) => ({ ...it, clave: `${i}-${it.productoId || it.producto}` })));
  const [libre, setLibre] = useState('');
  const [creandoProducto, setCreandoProducto] = useState(false);
  const [actualizarCosto, setActualizarCosto] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const bloqueado = Boolean(compra?.stockCargado);
  const total = items.reduce((a, it) => a + num(it.cantidad) * num(it.costoUnitario), 0);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const porId = useMemo(() => new Map(inventario.map((p) => [p.id, p])), [inventario]);

  const agregar = (p) => {
    if (items.some((it) => it.productoId === p.id)) return notificar.info(`${p.nombre} ya está en la compra: cambia la cantidad.`);
    setItems((l) => [...l, { clave: `${Date.now()}`, productoId: p.id, producto: p.nombre, codigo: p.codigo || '', cantidad: 1, costoUnitario: num(p.costo) || '', cargado: false }]);
  };
  const agregarLibre = () => {
    if (!libre.trim()) return;
    setItems((l) => [...l, { clave: `${Date.now()}`, productoId: null, producto: libre.trim(), codigo: '', cantidad: 1, costoUnitario: '', cargado: false }]);
    setLibre('');
  };
  const cambiarItem = (clave, campo, valor) => setItems((l) => l.map((it) => (it.clave === clave ? { ...it, [campo]: valor } : it)));
  const quitarItem = (clave) => setItems((l) => l.filter((it) => it.clave !== clave));

  const guardar = async (e) => {
    e.preventDefault();
    if (!items.length) return notificar.aviso('Agrega al menos un producto a la compra.');
    if (items.some((it) => !(num(it.cantidad) > 0))) return notificar.aviso('Todas las cantidades deben ser mayores a 0.');
    setGuardando(true);
    const lista = items.map(({ clave: _c, ...it }) => ({
      productoId: it.productoId || null, producto: it.producto, codigo: it.codigo || '',
      cantidad: num(it.cantidad), costoUnitario: num(it.costoUnitario), cargado: Boolean(it.cargado),
    }));
    const datos = {
      fecha: f.fecha || null,
      proveedor: f.proveedor.trim().toUpperCase(),
      factura: f.factura.trim().toUpperCase(),
      items: lista,
      // Resumen en la raíz (compatibilidad con reportes y búsquedas)
      producto: lista.length === 1 ? lista[0].producto : `${lista[0].producto} + ${lista.length - 1} más`,
      productoId: lista.length === 1 ? lista[0].productoId : null,
      codigo: lista.map((it) => it.codigo).filter(Boolean).join(' '),
      cantidad: lista.reduce((a, it) => a + it.cantidad, 0),
      costoUnitario: lista.length === 1 ? lista[0].costoUnitario : 0,
      total: Math.round(total),
      medioPago: normalizarCuenta(f.medioPago),
      bolsillo: f.bolsillo || null,
      estado: f.estado,
      nota: f.nota.trim(),
      actualizado: serverTimestamp(),
    };
    try {
      let id = compra?.id;
      if (id) await updateDoc(doc(db, COL_COMPRAS, id), datos);
      else id = (await addDoc(collection(db, COL_COMPRAS), { ...datos, stockCargado: false, creado: serverTimestamp() })).id;
      if (datos.estado === 'RECIBIDO' && !bloqueado && lista.some((it) => it.productoId)) {
        const n = await cargarCompraAlInventario({ ...datos, id, stockCargado: false }, { actualizarCosto });
        notificar.exito(`Compra guardada y ${n} producto${n === 1 ? '' : 's'} sumado${n === 1 ? '' : 's'} al inventario 📦`);
      } else {
        notificar.exito('Compra guardada ✨');
      }
      onClose();
    } catch (err) {
      console.error(err);
      notificar.error('No se pudo guardar la compra.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <HojaModal titulo={compra?.id ? 'Editar compra' : 'Nueva compra'} subtitulo="Una factura puede tener varios productos" icono={ShoppingCart} onClose={onClose} ancho="sm:max-w-2xl"
      pie={(
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="btn-suave flex-1">Cancelar</button>
          <button form="form-compra" type="submit" disabled={guardando} className="btn-primario flex-[2] py-3">{guardando ? 'Guardando…' : `Guardar compra · ${pesos(total)}`}</button>
        </div>
      )}>
      <form id="form-compra" onSubmit={guardar} className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Campo etiqueta="Proveedor"><input value={f.proveedor} onChange={set('proveedor')} placeholder="Ej. TEMU, MORITA" className="campo uppercase placeholder:normal-case" /></Campo>
          <Campo etiqueta="N° de factura"><input value={f.factura} onChange={set('factura')} placeholder="Opcional" className="campo uppercase placeholder:normal-case" /></Campo>
          <Campo etiqueta="Fecha" className="col-span-2 sm:col-span-1"><input type="date" value={f.fecha || ''} onChange={set('fecha')} className="campo" /></Campo>
        </div>

        {/* Productos de la factura */}
        <div className="rounded-3xl border-2 border-lavanda-100 bg-lavanda-50/30 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-tinta">Productos ({items.length})</p>
            {!bloqueado && (
              <button type="button" onClick={() => setCreandoProducto(true)} className="btn-secundario px-3 py-1.5 text-xs"><Plus className="h-3.5 w-3.5" /> Crear producto nuevo</button>
            )}
          </div>
          {items.length === 0 && <p className="rounded-2xl border border-dashed border-lavanda-200 bg-white py-4 text-center text-xs text-tinta-300">Busca los productos del inventario o crea uno nuevo.</p>}
          <ul className="space-y-2">
            {items.map((it) => {
              const p = it.productoId ? porId.get(it.productoId) : null;
              const fijo = bloqueado || it.cargado;
              return (
                <li key={it.clave} className="rounded-2xl border border-tinta-50 bg-white p-2.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-tinta">{it.producto}</p>
                      <p className="text-[11px] text-tinta-300">
                        {it.productoId ? <><span className="font-mono text-lavanda-500">{it.codigo || '—'}</span> · Stock {num(p?.udisponibles)}</> : 'No entra al inventario'}
                        {it.cargado && <span className="ml-1 font-bold text-menta-600">· 📦 Ya en inventario</span>}
                      </p>
                    </div>
                    {!fijo && <button type="button" onClick={() => quitarItem(it.clave)} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-tinta-300 hover:bg-red-50 hover:text-red-500" aria-label={`Quitar ${it.producto}`}><X className="h-4 w-4" /></button>}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <label className="text-[10px] font-bold uppercase text-tinta-300">Cantidad
                      <input type="number" min="1" value={it.cantidad} disabled={fijo} onChange={(e) => cambiarItem(it.clave, 'cantidad', e.target.value)} className="campo mt-0.5 py-2 text-sm disabled:opacity-60" />
                    </label>
                    <label className="text-[10px] font-bold uppercase text-tinta-300">Costo c/u
                      <input type="number" min="0" value={it.costoUnitario} onChange={(e) => cambiarItem(it.clave, 'costoUnitario', e.target.value)} className="campo mt-0.5 py-2 text-sm" />
                    </label>
                    <div className="text-[10px] font-bold uppercase text-tinta-300">Subtotal
                      <p className="mt-0.5 rounded-2xl bg-tinta-50 px-3 py-2 text-sm font-extrabold normal-case text-tinta">{pesos(num(it.cantidad) * num(it.costoUnitario))}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {!bloqueado && (
            <div className="mt-3 space-y-2">
              <BuscadorInventario inventario={inventario} onElegir={agregar} placeholder="Agregar producto del inventario…" />
              <div className="flex gap-2">
                <input value={libre} onChange={(e) => setLibre(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregarLibre(); } }} placeholder="…o algo que no va al inventario (bolsas, cintas)" className="campo flex-1 text-sm" />
                <button type="button" onClick={agregarLibre} className="btn-suave px-3 text-sm"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
          )}
          {bloqueado && <p className="mt-2 text-[11px] text-tinta-300">Esta compra ya entró al inventario: los productos y cantidades no se pueden cambiar.</p>}
          <p className="mt-3 flex items-center justify-between border-t border-lavanda-100 pt-2 text-sm font-bold text-tinta">Total de la factura <span className="font-display text-lg">{pesos(total)}</span></p>
        </div>

        <Campo etiqueta="¿Con qué cuenta se pagó?"><SelectorCuenta cuentas={cuentas} valor={f.medioPago} onCambiar={set('medioPago')} opcional /></Campo>
        {bolsillos.length > 0 && (
          <Campo etiqueta="¿De qué bolsillo sale?">
            <SelectorBolsillo bolsillos={bolsillos} valor={f.bolsillo} onCambiar={(b) => setF({ ...f, bolsillo: b })} monto={compra?.id && compra.bolsillo === f.bolsillo ? 0 : total} />
          </Campo>
        )}
        <Campo etiqueta="Estado">
          <div className="grid grid-cols-2 gap-2">
            {ESTADOS_COMPRA.filter((e) => e !== 'CANCELADO').map((e) => (
              <button key={e} type="button" disabled={bloqueado && e !== 'RECIBIDO'} onClick={() => setF({ ...f, estado: e })}
                className={`rounded-2xl border-2 py-2.5 text-xs font-bold transition disabled:opacity-40 ${f.estado === e ? 'border-tinta bg-lavanda-50 text-tinta' : 'border-tinta-100 text-tinta-500'}`}>{e === 'RECIBIDO' ? 'Recibida' : 'Pendiente por llegar'}</button>
            ))}
          </div>
        </Campo>
        {f.estado === 'RECIBIDO' && !bloqueado && items.some((it) => it.productoId) && (
          <label className="flex items-start gap-3 rounded-2xl bg-menta-50 p-3 text-sm text-tinta-700">
            <input type="checkbox" checked={actualizarCosto} onChange={(e) => setActualizarCosto(e.target.checked)} className="mt-0.5 h-4 w-4 accent-lavanda-500" />
            <span><strong>Al guardar, las unidades se suman al inventario.</strong><br /><span className="text-xs">Actualizar también el costo de cada producto con el costo de esta compra</span></span>
          </label>
        )}
        {f.estado === 'PENDIENTE' && <p className="rounded-2xl bg-durazno-50 p-3 text-xs text-tinta-700">El dinero ya salió de la cuenta. Cuando llegue la mercancía, márcala como <strong>recibida</strong> y el stock se sumará solo.</p>}
        <Campo etiqueta="Nota (opcional)"><input value={f.nota} onChange={set('nota')} className="campo" /></Campo>
      </form>

      {creandoProducto && (
        <FormularioProducto categorias={categorias} inventario={inventario} conStock={false} zIndex="z-[60]"
          onClose={() => setCreandoProducto(false)}
          onGuardado={(id, p) => agregar({ ...p, id })} />
      )}
    </HojaModal>
  );
}

function FormularioGasto({ gasto, cuentas, categorias, bolsillos = [], onClose }) {
  const [f, setF] = useState(() => ({
    fecha: gasto?.fecha || hoyISO(),
    concepto: gasto?.concepto || '',
    categoria: gasto?.categoria || categorias[0] || '',
    valor: gasto?.valor ?? '',
    proveedor: gasto?.proveedor || '',
    medioPago: gasto?.medioPago ?? cuentas[cuentas.length - 1] ?? '',
  }));
  const [guardando, setGuardando] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });

  const guardar = async (e) => {
    e.preventDefault();
    if (!f.concepto.trim()) return notificar.aviso('Escribe el concepto del gasto.');
    if (!num(f.valor)) return notificar.aviso('Escribe el valor del gasto.');
    setGuardando(true);
    const datos = { ...f, concepto: f.concepto.trim().toUpperCase(), proveedor: f.proveedor.trim().toUpperCase(), valor: Math.round(num(f.valor)), medioPago: normalizarCuenta(f.medioPago), fecha: f.fecha || null, actualizado: serverTimestamp() };
    try {
      if (gasto?.id) await updateDoc(doc(db, COL_GASTOS, gasto.id), datos);
      else await addDoc(collection(db, COL_GASTOS), { ...datos, creado: serverTimestamp() });
      notificar.exito('Gasto guardado ✨');
      onClose();
    } catch (err) {
      console.error(err);
      notificar.error('No se pudo guardar el gasto.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <HojaModal titulo={gasto?.id ? 'Editar gasto' : 'Nuevo gasto'} subtitulo="Empaques, publicidad, envíos, impuestos…" icono={Receipt} onClose={onClose}
      pie={<button form="form-gasto" type="submit" disabled={guardando} className="btn-primario w-full py-3.5 text-base">{guardando ? 'Guardando…' : 'Guardar gasto'}</button>}>
      <form id="form-gasto" onSubmit={guardar} className="space-y-4 p-5">
        <Campo etiqueta="Concepto *"><input value={f.concepto} onChange={set('concepto')} placeholder="Ej. Publicidad TikTok" className="campo uppercase placeholder:normal-case" /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Valor *"><input type="number" value={f.valor} onChange={set('valor')} placeholder="Ej. 15000" className="campo" /></Campo>
          <Campo etiqueta="Fecha"><input type="date" value={f.fecha || ''} onChange={set('fecha')} className="campo" /></Campo>
        </div>
        <Campo etiqueta="¿De qué bolsillo sale?">
          {bolsillos.length ? (
            <SelectorBolsillo bolsillos={bolsillos} valor={f.categoria} onCambiar={(c) => setF({ ...f, categoria: c })} monto={gasto?.id && gasto.categoria === f.categoria ? 0 : num(f.valor)} />
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {categorias.map((c) => (
                <button key={c} type="button" onClick={() => setF({ ...f, categoria: c })}
                  className={`rounded-2xl border-2 px-2 py-2.5 text-[11px] font-bold transition ${f.categoria === c ? 'border-tinta bg-lavanda-50 text-tinta' : 'border-tinta-100 text-tinta-500 hover:border-lavanda-300'}`}>{c}</button>
              ))}
            </div>
          )}
        </Campo>
        <Campo etiqueta="Proveedor (opcional)"><input value={f.proveedor} onChange={set('proveedor')} className="campo uppercase" /></Campo>
        <Campo etiqueta="¿Con qué cuenta se pagó?"><SelectorCuenta cuentas={cuentas} valor={f.medioPago} onCambiar={set('medioPago')} opcional /></Campo>
      </form>
    </HojaModal>
  );
}

function FormularioAjuste({ cuentas, tipoInicial = 'traslado', quien = '', onClose }) {
  const [f, setF] = useState({ tipo: tipoInicial, cuenta: cuentas[0], cuentaDestino: cuentas[1] || cuentas[0], valor: '', concepto: '', prestamista: '', fecha: hoyISO() });
  const [guardando, setGuardando] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const TIPOS = [
    { id: 'traslado', texto: 'Traslado', desc: 'Mover dinero entre cuentas' },
    { id: 'ingreso', texto: 'Entrada', desc: 'Aporte, saldo inicial…' },
    { id: 'egreso', texto: 'Retiro', desc: 'Sacar dinero de una cuenta' },
    { id: 'prestamo', texto: 'Préstamo', desc: 'Plata prestada que luego pagas' },
  ];
  // Los préstamos tienen su propia pestaña: allí solo se registra el préstamo
  const esPrestamo = tipoInicial === 'prestamo';
  const tipos = TIPOS.filter((t) => (esPrestamo ? t.id === 'prestamo' : t.id !== 'prestamo'));
  const guardar = async (e) => {
    e.preventDefault();
    if (!(num(f.valor) > 0)) return notificar.aviso('Escribe el valor.');
    if (f.tipo === 'traslado' && f.cuenta === f.cuentaDestino) return notificar.aviso('Elige dos cuentas diferentes.');
    if (f.tipo === 'prestamo' && !f.prestamista.trim()) return notificar.aviso('Escribe quién te presta.');
    if (!f.concepto.trim()) return notificar.aviso('Escribe el motivo.');
    setGuardando(true);
    try {
      const { prestamista, ...datos } = f;
      await addDoc(collection(db, COL_AJUSTES), {
        ...datos, valor: Math.round(num(f.valor)), concepto: f.concepto.trim(), cuentaDestino: f.tipo === 'traslado' ? f.cuentaDestino : null,
        ...(f.tipo === 'prestamo' ? { prestamista: prestamista.trim().toUpperCase() } : {}), ...(quien ? { registradoPor: quien } : {}), creado: serverTimestamp(),
      });
      notificar.exito(f.tipo === 'prestamo' ? 'Préstamo registrado. Suma a tu disponible y queda pendiente por pagar 💜' : 'Movimiento de caja registrado ✨');
      onClose();
    } catch (err) {
      console.error(err);
      notificar.error('No se pudo registrar el movimiento.');
    } finally {
      setGuardando(false);
    }
  };
  return (
    <HojaModal titulo={esPrestamo ? 'Nuevo préstamo' : 'Movimiento de caja'} subtitulo={esPrestamo ? 'Plata prestada que entra a una cuenta' : 'Traslados entre cuentas, entradas y retiros'} icono={esPrestamo ? Landmark : ArrowLeftRight} onClose={onClose}
      pie={<button form="form-ajuste" type="submit" disabled={guardando} className="btn-primario w-full py-3.5 text-base">{guardando ? 'Guardando…' : 'Registrar'}</button>}>
      <form id="form-ajuste" onSubmit={guardar} className="space-y-4 p-5">
        {tipos.length > 1 && <div className="grid grid-cols-3 gap-2">
          {tipos.map((t) => (
            <button key={t.id} type="button" onClick={() => setF({ ...f, tipo: t.id })}
              className={`rounded-2xl border-2 p-2.5 text-left transition ${f.tipo === t.id ? 'border-tinta bg-lavanda-50' : 'border-tinta-100 hover:border-lavanda-300'}`}>
              <span className="block text-sm font-bold text-tinta">{t.texto}</span><span className="block text-[10px] leading-tight text-tinta-300">{t.desc}</span>
            </button>
          ))}
        </div>}
        {f.tipo === 'prestamo' && (
          <>
            <p className="rounded-2xl bg-lavanda-50 px-3 py-2 text-xs text-tinta-700">El préstamo <strong>suma a tu disponible</strong> pero no cuenta como venta. Queda en <strong>Préstamos por pagar</strong> hasta que registres los pagos.</p>
            <Campo etiqueta="¿Quién te presta? *"><input value={f.prestamista} onChange={set('prestamista')} placeholder="Ej. Banco, mamá, socia…" className="campo uppercase" /></Campo>
          </>
        )}
        <Campo etiqueta={f.tipo === 'traslado' ? 'Sale de' : (f.tipo === 'ingreso' || f.tipo === 'prestamo') ? 'Entra a' : 'Sale de'}><SelectorCuenta cuentas={cuentas} valor={f.cuenta} onCambiar={set('cuenta')} /></Campo>
        {f.tipo === 'traslado' && <Campo etiqueta="Llega a"><SelectorCuenta cuentas={cuentas} valor={f.cuentaDestino} onCambiar={set('cuentaDestino')} /></Campo>}
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Valor *"><input type="number" value={f.valor} onChange={set('valor')} className="campo" /></Campo>
          <Campo etiqueta="Fecha"><input type="date" value={f.fecha} onChange={set('fecha')} className="campo" /></Campo>
        </div>
        <Campo etiqueta="Motivo *"><input value={f.concepto} onChange={set('concepto')} placeholder={f.tipo === 'prestamo' ? 'Ej. Para surtir la temporada escolar' : 'Ej. Consigné el efectivo en Nequi'} className="campo" /></Campo>
      </form>
    </HojaModal>
  );
}

/** Abono a un préstamo: sale de una cuenta y baja lo que falta por pagar. */
function FormularioPagoPrestamo({ prestamo, cuentas, saldos = {}, quien = '', onClose }) {
  const [f, setF] = useState({ cuenta: cuentas[0], valor: String(prestamo.pendiente), fecha: hoyISO(), nota: '' });
  const saldoCuenta = Number(saldos[f.cuenta]) || 0;
  const [guardando, setGuardando] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const guardar = async (e) => {
    e.preventDefault();
    const v = Math.round(num(f.valor));
    if (!(v > 0)) return notificar.aviso('Escribe el valor del pago.');
    if (v > prestamo.pendiente) return notificar.aviso(`Solo faltan ${pesos(prestamo.pendiente)} por pagar.`);
    if (v > saldoCuenta && !(await confirmar({ titulo: 'La cuenta no alcanza', mensaje: `${f.cuenta} tiene ${pesos(saldoCuenta)} y el pago es de ${pesos(v)}. La cuenta quedaría en negativo.`, textoConfirmar: 'Registrar igual' }))) return;
    setGuardando(true);
    try {
      await addDoc(collection(db, COL_AJUSTES), {
        tipo: 'pago_prestamo', prestamoId: prestamo.id, cuenta: f.cuenta, valor: v, fecha: f.fecha,
        concepto: `Pago préstamo · ${prestamo.prestamista || prestamo.concepto}`, prestamista: prestamo.prestamista || '',
        pendienteAntes: prestamo.pendiente, pendienteDespues: prestamo.pendiente - v,
        ...(f.nota.trim() ? { nota: f.nota.trim() } : {}), ...(quien ? { registradoPor: quien } : {}), creado: serverTimestamp(),
      });
      notificar.exito(v === prestamo.pendiente ? '¡Préstamo pagado completo! 🎉' : 'Pago registrado');
      onClose();
    } catch (err) {
      console.error(err);
      notificar.error('No se pudo registrar el pago.');
    } finally {
      setGuardando(false);
    }
  };
  return (
    <HojaModal titulo="Pagar préstamo" subtitulo={`${prestamo.prestamista || 'Préstamo'} · faltan ${pesos(prestamo.pendiente)}`} icono={Landmark} onClose={onClose}
      pie={<button form="form-pago-prestamo" type="submit" disabled={guardando} className="btn-primario w-full py-3.5 text-base">{guardando ? 'Guardando…' : 'Registrar pago'}</button>}>
      <form id="form-pago-prestamo" onSubmit={guardar} className="space-y-4 p-5">
        <Campo etiqueta="¿De qué cuenta sale?"><SelectorCuenta cuentas={cuentas} valor={f.cuenta} onCambiar={set('cuenta')} /></Campo>
        <p className={`-mt-2 text-xs font-bold ${saldoCuenta >= num(f.valor) ? 'text-menta-600' : 'text-durazno-500'}`}>Saldo en {f.cuenta}: {pesos(saldoCuenta)}</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Valor *"><input type="number" value={f.valor} onChange={set('valor')} className="campo" /></Campo>
          <Campo etiqueta="Fecha"><input type="date" value={f.fecha} onChange={set('fecha')} className="campo" /></Campo>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setF({ ...f, valor: String(prestamo.pendiente) })} className="rounded-full bg-lavanda-50 px-3 py-1 text-xs font-bold text-lavanda-600">Todo · {pesos(prestamo.pendiente)}</button>
          {prestamo.pendiente >= 2000 && <button type="button" onClick={() => setF({ ...f, valor: String(Math.round(prestamo.pendiente / 2)) })} className="rounded-full bg-lavanda-50 px-3 py-1 text-xs font-bold text-lavanda-600">La mitad · {pesos(Math.round(prestamo.pendiente / 2))}</button>}
        </div>
        <Campo etiqueta="Nota (opcional)"><input value={f.nota} onChange={set('nota')} placeholder="Ej. Abono de diciembre por Nequi" className="campo" /></Campo>
        <div className="rounded-2xl bg-papel p-3 text-sm">
          <div className="flex justify-between"><span className="text-tinta-500">Falta por pagar</span><strong>{pesos(prestamo.pendiente)}</strong></div>
          <div className="flex justify-between"><span className="text-tinta-500">Este pago</span><strong className="text-durazno-500">− {pesos(Math.min(prestamo.pendiente, num(f.valor)))}</strong></div>
          <div className="mt-1 flex justify-between border-t border-tinta-100 pt-1"><span className="font-bold text-tinta">Quedará debiendo</span><strong className="text-lavanda-600">{pesos(Math.max(0, prestamo.pendiente - num(f.valor)))}</strong></div>
        </div>
        <p className="text-xs text-tinta-300">El pago sale del saldo de la cuenta elegida y queda en el historial del préstamo.</p>
      </form>
    </HojaModal>
  );
}

/** Mover plata entre bolsillos, o entre un bolsillo y el disponible (como en el banco). */
function FormularioBolsillo({ bolsillos, libre, inicial, onClose }) {
  const primero = String(bolsillos[0]?.nombre || '').toUpperCase();
  const [f, setF] = useState({ origen: inicial?.origen || LIBRE, destino: inicial?.destino || primero, valor: '', concepto: '', fecha: hoyISO() });
  const [guardando, setGuardando] = useState(false);
  const saldoDe = (n) => (n === LIBRE ? libre : bolsillos.find((b) => String(b.nombre).toUpperCase() === n)?.disponible || 0);
  const texto = (n) => (n === LIBRE ? 'Disponible' : n);
  const guardar = async (e) => {
    e.preventDefault();
    const v = Math.round(num(f.valor));
    if (!(v > 0)) return notificar.aviso('Escribe cuánto vas a mover.');
    if (f.origen === f.destino) return notificar.aviso('Elige dos bolsillos diferentes.');
    if (v > saldoDe(f.origen)) return notificar.aviso(`${texto(f.origen)} solo tiene ${pesos(Math.max(0, saldoDe(f.origen)))}.`);
    setGuardando(true);
    try {
      await addDoc(collection(db, COL_AJUSTES), {
        tipo: 'bolsillo', origen: f.origen, destino: f.destino, valor: v,
        concepto: f.concepto.trim() || `${texto(f.origen)} → ${texto(f.destino)}`, fecha: f.fecha, creado: serverTimestamp(),
      });
      notificar.exito('Plata movida 🐷');
      onClose();
    } catch (err) {
      console.error(err);
      notificar.error('No se pudo mover la plata.');
    } finally {
      setGuardando(false);
    }
  };
  return (
    <HojaModal titulo="Mover plata" subtitulo="Entre bolsillos o al disponible. El saldo de tus cuentas no cambia." icono={PiggyBank} onClose={onClose}
      pie={<button form="form-bolsillo" type="submit" disabled={guardando} className="btn-primario w-full py-3.5 text-base">{guardando ? 'Moviendo…' : 'Mover plata'}</button>}>
      <form id="form-bolsillo" onSubmit={guardar} className="space-y-4 p-5">
        <Campo etiqueta="Sale de"><SelectorBolsillo bolsillos={bolsillos} libre={libre} valor={f.origen} onCambiar={(n) => setF((x) => ({ ...x, origen: n, destino: x.destino === n ? (n === LIBRE ? primero : LIBRE) : x.destino }))} /></Campo>
        <Campo etiqueta="Llega a"><SelectorBolsillo bolsillos={bolsillos} libre={libre} valor={f.destino} excluir={f.origen} onCambiar={(n) => setF({ ...f, destino: n })} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Valor *"><input type="number" inputMode="numeric" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} className="campo" /></Campo>
          <Campo etiqueta="Fecha"><input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} className="campo" /></Campo>
        </div>
        <button type="button" onClick={() => setF({ ...f, valor: String(Math.max(0, Math.round(saldoDe(f.origen)))) })} className="text-xs font-bold text-lavanda-600">Mover todo lo de {texto(f.origen)} ({pesos(Math.max(0, saldoDe(f.origen)))})</button>
        <Campo etiqueta="Motivo (opcional)"><input value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} placeholder="Ej. Separar para la importación" className="campo" /></Campo>
      </form>
    </HojaModal>
  );
}

function FormularioConfig({ config, bolsillos = [], onClose }) {
  const [distribucion, setDistribucion] = useState(config.distribucion.map((d) => ({ ...d })));
  const [cuentas, setCuentas] = useState([...config.cuentas]);
  const [nuevaCuenta, setNuevaCuenta] = useState('');
  const [guardando, setGuardando] = useState(false);
  const total = distribucion.reduce((a, d) => a + num(d.porcentaje), 0);

  const guardar = async () => {
    if (Math.abs(total - 100) > 0.01) return notificar.aviso(`Los porcentajes deben sumar 100% (ahora suman ${total}%).`);
    if (distribucion.some((d) => !String(d.nombre).trim())) return notificar.aviso('Cada bolsillo necesita un nombre.');
    if (!cuentas.length) return notificar.aviso('Debe existir al menos una cuenta.');
    const nueva = distribucion.map((d) => ({ nombre: String(d.nombre).trim().toUpperCase(), porcentaje: num(d.porcentaje), ...(d.compras ? { compras: true } : {}) }));
    const quedan = new Set(nueva.map((d) => d.nombre));
    const conPlata = bolsillos.filter((b) => !quedan.has(String(b.nombre).toUpperCase()) && Math.abs(b.disponible) >= 1);
    if (conPlata.length) {
      const ok = await confirmar({
        titulo: '¿Quitar bolsillos con plata?',
        mensaje: `${conPlata.map((b) => `${b.nombre} (${pesos(b.disponible)})`).join(', ')}: esa plata pasará al disponible sin bolsillo.`,
        textoConfirmar: 'Sí, quitar',
      });
      if (!ok) return;
    }
    // Los porcentajes nuevos rigen desde hoy: las ventas anteriores mantienen el reparto que ya tenían
    const actual = config.distribucion.map((d) => `${String(d.nombre).toUpperCase()}:${num(d.porcentaje)}:${d.compras ? 1 : 0}`).join('|');
    const cambio = nueva.map((d) => `${d.nombre}:${d.porcentaje}:${d.compras ? 1 : 0}`).join('|') !== actual;
    const historial = historialDistribucion(config);
    setGuardando(true);
    try {
      await guardarConfigCaja({
        cuentas: cuentas.map(normalizarCuenta),
        distribucion: nueva,
        ...(cambio ? { historialDistribucion: [...historial, { desde: Date.now(), distribucion: nueva }] } : {}),
      });
      notificar.exito('Configuración guardada 💜');
      onClose();
    } catch (e) {
      console.error(e);
      notificar.error('No se pudo guardar la configuración.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <HojaModal titulo="Configurar caja" subtitulo="Cuentas y bolsillos" icono={Settings2} onClose={onClose} ancho="sm:max-w-xl"
      pie={<button onClick={guardar} disabled={guardando} className="btn-primario w-full py-3.5 text-base">{guardando ? 'Guardando…' : 'Guardar configuración'}</button>}>
      <div className="space-y-5 p-5">
        <div>
          <p className="etiqueta">Bolsillos: cómo se reparte cada venta</p>
          <div className="space-y-2">
            {distribucion.map((d, i) => (
              <div key={i} className="flex items-center gap-2">
                <input value={d.nombre} onChange={(e) => setDistribucion((l) => l.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} className="campo flex-1 py-2 text-sm uppercase" />
                <div className="relative w-24"><input type="number" value={d.porcentaje} onChange={(e) => setDistribucion((l) => l.map((x, j) => (j === i ? { ...x, porcentaje: e.target.value } : x)))} className="campo py-2 pr-7 text-sm" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-tinta-300">%</span></div>
                {d.compras ? <span className="w-8 text-center text-[10px] font-bold text-lavanda-500" title="Las compras de mercancía salen de este bolsillo">🛒</span>
                  : <button type="button" onClick={() => setDistribucion((l) => l.filter((_, j) => j !== i))} className="grid h-8 w-8 place-items-center rounded-xl text-rose-500 hover:bg-rose-50" aria-label="Quitar bolsillo"><Trash2 className="h-4 w-4" /></button>}
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <button type="button" onClick={() => setDistribucion((l) => [...l, { nombre: '', porcentaje: 0 }])} className="text-sm font-bold text-lavanda-600"><Plus className="inline h-4 w-4" /> Agregar bolsillo</button>
            <span className={`rounded-full px-3 py-1 text-sm font-bold ${Math.abs(total - 100) < 0.01 ? 'bg-menta-50 text-menta-600' : 'bg-durazno-50 text-durazno-500'}`}>Total: {total}%</span>
          </div>
          <p className="mt-1 text-[11px] text-tinta-300">🛒 Las compras salen de este bolsillo, salvo que elijas otro en la compra.</p>
          <p className="mt-1 text-[11px] text-tinta-300">Si cambias los porcentajes, aplican a las ventas desde hoy. Lo que ya está en cada bolsillo no se mueve.</p>
        </div>
        <div>
          <p className="etiqueta">Cuentas de dinero</p>
          <div className="flex flex-wrap gap-2">
            {cuentas.map((c) => (
              <span key={c} className="flex items-center gap-1.5 rounded-full bg-lavanda-50 py-1.5 pl-3 pr-1.5 text-sm font-bold text-lavanda-600">
                {c}<button type="button" onClick={() => setCuentas((l) => l.filter((x) => x !== c))} className="grid h-6 w-6 place-items-center rounded-full hover:bg-white" aria-label={`Quitar ${c}`}><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input value={nuevaCuenta} onChange={(e) => setNuevaCuenta(e.target.value)} placeholder="Ej. BANCOLOMBIA" className="campo flex-1 py-2 text-sm uppercase placeholder:normal-case" />
            <button type="button" onClick={() => { const c = normalizarCuenta(nuevaCuenta); if (c && !cuentas.includes(c)) setCuentas([...cuentas, c]); setNuevaCuenta(''); }} className="btn-suave text-sm">Agregar</button>
          </div>
        </div>
      </div>
    </HojaModal>
  );
}

/** De dónde a dónde fue un movimiento de caja. */
const rutaAjuste = (a) => (a.tipo === 'bolsillo' ? `Bolsillos: ${a.origen === LIBRE ? 'Disponible' : a.origen} → ${a.destino === LIBRE ? 'Disponible' : a.destino}`
  : a.tipo === 'traslado' ? `${a.cuenta} → ${a.cuentaDestino}` : `${a.tipo === 'ingreso' ? 'Entrada a' : 'Retiro de'} ${a.cuenta}`);
const TIPO_AJUSTE = { traslado: 'Traslado entre cuentas', bolsillo: 'Movimiento entre bolsillos', ingreso: 'Entrada de dinero', egreso: 'Retiro de dinero' };

/** Detalle completo de un movimiento de caja. */
function DetalleMovimiento({ a }) {
  const creado = a.creado?.toDate ? a.creado.toDate() : null;
  const filas = [
    ['Tipo', TIPO_AJUSTE[a.tipo] || a.tipo],
    ['Fecha', fechaCorta(fechaMs(a.fecha))],
    ...(a.tipo === 'bolsillo' ? [['Sale de', a.origen === LIBRE ? 'Disponible' : a.origen], ['Entra a', a.destino === LIBRE ? 'Disponible' : a.destino]]
      : a.tipo === 'traslado' ? [['Sale de', a.cuenta], ['Entra a', a.cuentaDestino]]
      : [[a.tipo === 'ingreso' ? 'Entra a' : 'Sale de', a.cuenta]]),
    ['Valor', pesos(a.valor)],
    ['Motivo', a.concepto || '—'],
    ...(a.registradoPor ? [['Registró', a.registradoPor]] : []),
    ...(creado ? [['Registrado el', creado.toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })]] : []),
  ];
  return (
    <dl className="mx-3 mb-3 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 rounded-2xl bg-papel p-3 text-xs">
      {filas.map(([k, v]) => <Fragment key={k}><dt className="font-bold text-tinta-400">{k}</dt><dd className="break-words text-tinta-700">{v}</dd></Fragment>)}
    </dl>
  );
}

/* ─────────────────────────── Vista principal ─────────────────────────── */

const PESTANAS = [
  { id: 'resumen', texto: 'Arqueo', icono: PieChart },
  { id: 'ventas', texto: 'Ventas', icono: TrendingUp },
  { id: 'compras', texto: 'Compras', icono: ShoppingCart },
  { id: 'gastos', texto: 'Gastos', icono: Receipt },
  { id: 'movimientos', texto: 'Traslados', icono: ArrowLeftRight },
  { id: 'prestamos', texto: 'Préstamos', icono: Landmark },
  { id: 'cierres', texto: 'Cierres', icono: Lock },
];

export default function Caja({ inventario = [], categorias = [], onIrAPedido }) {
  const { esAdmin, perfil, usuario } = useSesionActual();
  const [autorizando, setAutorizando] = useState(null); // compra a cancelar con clave
  const [abiertos, setAbiertos] = useState({}); // tarjetas desplegadas (ventas y compras)
  const alternar = (id) => setAbiertos((a) => ({ ...a, [id]: !a[id] }));
  const [pestana, setPestana] = useState('resumen');
  const [periodo, setPeriodo] = useState('mes');
  const [pedidos, setPedidos] = useState([]);
  const [cargandoPedidos, setCargandoPedidos] = useState(true);
  const { lista: compras } = useColeccion(COL_COMPRAS);
  const { lista: gastos } = useColeccion(COL_GASTOS);
  const { lista: ajustes } = useColeccion(COL_AJUSTES);
  const { lista: cierres, cargando: cargandoCierres } = useColeccion(COL_CIERRES);
  const sobrantes = useSobrantes();
  const config = useConfigCaja();
  const [modal, setModal] = useState(null); // { tipo, dato }
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');

  useEffect(() => onSnapshot(collection(db, 'pedidos'), (snap) => {
    setPedidos(snap.docs.map((d) => ({ firebaseId: d.id, ...d.data() })));
    setCargandoPedidos(false);
  }, (e) => { console.error(e); setCargandoPedidos(false); }), []);

  const cuentas = config.cuentas.map(normalizarCuenta);
  const categoriasGasto = config.distribucion.map((d) => String(d.nombre).toUpperCase());

  // Saldos reales: acumulado de toda la historia
  const arqueo = useMemo(() => calcularArqueo({ pedidos, compras, gastos, ajustes, config }), [pedidos, compras, gastos, ajustes, config]);
  // Resultado del periodo elegido
  const [desde, hasta] = rangoPeriodo(periodo);
  const delPeriodo = useMemo(() => calcularArqueo({ pedidos, compras, gastos, ajustes, config, desde, hasta }), [pedidos, compras, gastos, ajustes, config, desde, hasta]);
  const costoVendido = useMemo(() => {
    const enRango = pedidos.filter((p) => { const f = fechaMs(p.fechaPago) || fechaMs(p.fechaCreacion) || fechaMs(p.fecha); return f >= desde && f <= hasta; });
    return ventasPorProducto(enRango, inventario).reduce((a, v) => a + v.costo, 0);
  }, [pedidos, inventario, desde, hasta]);
  // Encabezado: movimiento del mes actual (el saldo real en cuentas sigue siendo el acumulado)
  const delMes = useMemo(() => calcularArqueo({ pedidos, compras, gastos, ajustes, config, desde: rangoPeriodo('mes')[0], hasta: Infinity }), [pedidos, compras, gastos, ajustes, config]);
  // Saldo a favor (sobrantes de cierres): lo usado sale de los pedidos que lo eligieron como pago
  const saldos = useMemo(() => saldosConUso(sobrantes, pedidos), [sobrantes, pedidos]);
  const favor = useMemo(() => favorPorCuenta(saldos), [saldos]);
  const datosCaja = useMemo(() => ({ pedidos, compras, gastos, ajustes, config }), [pedidos, compras, gastos, ajustes, config]);
  const [detalle, setDetalle] = useState(null); // 'ingresos' | 'egresos' | 'porcobrar'
  const nombreMes = new Date().toLocaleDateString('es-CO', { month: 'long' });
  const flujo = useMemo(() => flujoMensual({ pedidos, compras, gastos }, 6), [pedidos, compras, gastos]);
  const maxFlujo = Math.max(1, ...flujo.flatMap((m) => [m.ingresos, m.egresos]));

  const cambiarPestana = (id, f = 'todos') => { setPestana(id); setFiltro(f); setBusqueda(''); };
  const cerrar = () => setModal(null);

  const marcarRecibida = async (c) => {
    const conInventario = itemsDeCompra(c).filter((it) => it.productoId && !it.cargado);
    const ok = await confirmar({ titulo: '¿Llegó la mercancía?', mensaje: conInventario.length ? `Se sumarán al inventario: ${conInventario.map((it) => `${it.cantidad} × ${it.producto}`).join(', ')}.` : 'La compra quedará como recibida (no tiene productos del inventario).', textoConfirmar: 'Sí, recibida' });
    if (!ok) return;
    try {
      await updateDoc(doc(db, COL_COMPRAS, c.id), { estado: 'RECIBIDO' });
      if (conInventario.length) await cargarCompraAlInventario({ ...c, estado: 'RECIBIDO' });
      notificar.exito(conInventario.length ? 'Mercancía sumada al inventario 📦' : 'Compra recibida');
    } catch (e) { console.error(e); notificar.error('No se pudo actualizar la compra.'); }
  };
  // Cancelar una compra: con sesión de administrador no pide clave (queda "cancelada por el admin");
  // cualquier otra persona necesita la clave de autorización. Si ya había entrado al inventario,
  // las unidades se descuentan para que no se desvíe mercancía.
  const ejecutarCancelacion = async (c, { autorizadoPor, motivo }) => {
    try {
      if (c.stockCargado) await revertirCompraDelInventario(c, motivo);
      await updateDoc(doc(db, COL_COMPRAS, c.id), {
        estado: 'CANCELADO', canceladoPor: autorizadoPor, motivoCancelacion: motivo,
        canceladoPorUsuario: usuario?.email || '', fechaCancelacion: serverTimestamp(),
      });
      notificar.exito(c.stockCargado ? 'Compra cancelada y unidades descontadas del inventario' : 'Compra cancelada');
      setAutorizando(null);
    } catch (e) { console.error(e); notificar.error('No se pudo cancelar.'); }
  };
  const cancelarCompra = async (c) => {
    if (!esAdmin) return setAutorizando(c);
    const ok = await confirmar({ titulo: '¿Cancelar la compra?', mensaje: `Dejará de contar como egreso (${pesos(totalCompra(c))}).${c.stockCargado ? ' Las unidades que ya entraron al inventario se descontarán.' : ''} Quedará registrada como cancelada por ${perfil?.nombre || 'el administrador'}.`, textoConfirmar: 'Sí, cancelar', peligro: true });
    if (ok) await ejecutarCancelacion(c, { autorizadoPor: `${perfil?.nombre || 'Administrador'} (admin)`, motivo: 'Cancelada por el administrador' });
  };
  const eliminar = async (coleccion, item, texto) => {
    const ok = await confirmar({ titulo: '¿Eliminar registro?', mensaje: `${texto} se borrará y los saldos se recalcularán.`, textoConfirmar: 'Sí, eliminar', peligro: true });
    if (!ok) return;
    try { await deleteDoc(doc(db, coleccion, item.id)); notificar.exito('Registro eliminado'); } catch { notificar.error('No se pudo eliminar.'); }
  };

  // Un préstamo se borra junto con sus pagos, para que los saldos queden cuadrados
  const eliminarPrestamo = async (x) => {
    const ok = await confirmar({ titulo: '¿Eliminar préstamo?', mensaje: `Se borrará el préstamo de ${x.prestamista || 'este préstamo'} (${pesos(x.valor)})${x.abonos.length ? ` y sus ${x.abonos.length} ${x.abonos.length === 1 ? 'pago' : 'pagos'}` : ''}. Los saldos se recalcularán.`, textoConfirmar: 'Sí, eliminar', peligro: true });
    if (!ok) return;
    try {
      await Promise.all([...x.abonos.map((ab) => deleteDoc(doc(db, COL_AJUSTES, ab.id))), deleteDoc(doc(db, COL_AJUSTES, x.id))]);
      notificar.exito('Préstamo eliminado');
    } catch { notificar.error('No se pudo eliminar.'); }
  };
  const quien = perfil?.nombre || usuario?.email || '';

  // A los 30 días, lo que quede de cada saldo a favor pasa a su cuenta como una entrada
  useEffect(() => {
    if (!esAdmin || cargandoPedidos) return;
    const vencidos = saldos.filter((s) => s.estado !== 'pasado' && Date.now() >= s.vence);
    if (!vencidos.length) return;
    const lote = writeBatch(db);
    vencidos.forEach((s) => {
      const ajuste = doc(collection(db, COL_AJUSTES));
      if (s.disponible > 0) {
        lote.set(ajuste, {
          tipo: 'ingreso', cuenta: s.cuenta, cuentaDestino: null, valor: s.disponible, fecha: hoyISO(),
          concepto: `Saldo a favor del cierre del ${fechaCortaDia(s.dia)} sin justificar en 30 días${s.justificacion ? `: ${s.justificacion}` : ''}`.slice(0, 200),
          cierreId: s.cierreId || '', sobranteId: s.id, registradoPor: 'Sistema (saldo a favor)', creado: serverTimestamp(),
        });
      }
      lote.update(doc(db, COL_SOBRANTES, s.id), { estado: 'pasado', pasado: { valor: s.disponible, fecha: hoyISO(), ...(s.disponible > 0 ? { ajusteId: ajuste.id } : {}) } });
    });
    lote.commit().then(() => {
      const total = vencidos.reduce((a, s) => a + s.disponible, 0);
      if (total > 0) notificar.aviso(`${pesos(total)} de saldo a favor cumplieron 30 días y pasaron a sus cuentas.`);
    }).catch((e) => console.error('No se pudo pasar el saldo a favor:', e));
  }, [saldos, esAdmin, cargandoPedidos]);
  // Un cierre por día: si hoy ya se cerró, se muestra ese cierre
  const abrirCierre = () => {
    const deHoy = cierres.find((c) => c.dia === hoyISO());
    setModal(deHoy ? { tipo: 'verCierre', dato: deHoy } : { tipo: 'cierre' });
  };
  const traslados = ajustes.filter((a) => a.tipo !== 'prestamo' && a.tipo !== 'pago_prestamo');

  const q = busqueda.toLowerCase().trim();
  const ventasFiltradas = arqueo.ventas.filter((v) =>
    (filtro === 'todos' || v.pagos.some((p) => p.medio === filtro)) &&
    (!q || `${v.pedido.numero || ''} ${v.cliente} ${(v.pedido.productos || []).map((l) => l?.name || l).join(' ')}`.toLowerCase().includes(q)));
  const comprasFiltradas = compras.filter((c) => (filtro === 'todos' || c.estado === filtro) && (!q || `${c.factura || ''} ${itemsDeCompra(c).map((it) => `${it.producto} ${it.codigo}`).join(' ')} ${c.proveedor}`.toLowerCase().includes(q)));
  const gastosFiltrados = gastos.filter((g) => (filtro === 'todos' || String(g.categoria).toUpperCase() === filtro) && (!q || `${g.concepto} ${g.proveedor}`.toLowerCase().includes(q)));

  // Reporte imprimible (con logo y sello) de lo que se ve en la pestaña, con la búsqueda y el filtro aplicados
  const imprimirPestana = () => {
    const filtroTxt = [filtro !== 'todos' ? `Filtro: ${filtro === SIN_CUENTA ? 'Sin asignar' : filtro}` : '', q ? `Búsqueda: “${busqueda.trim()}”` : ''].filter(Boolean);
    const valor = (v, clase) => ({ t: pesos(v), clase });
    if (pestana === 'resumen') {
      return imprimirReporte({
        titulo: 'Arqueo de caja', subtitulo: 'Saldos reales de cada cuenta',
        bloques: [
          { tipo: 'resumen', datos: [['Total en cuentas', pesos(arqueo.saldo)], ['Por cobrar', pesos(arqueo.totalPorCobrar)], ['Préstamos por pagar', pesos(arqueo.deudaPrestamos), 'mal'], ...(Object.keys(favor).length ? [['Saldo a favor', `+${pesos(Object.values(favor).reduce((a, v) => a + v, 0))}`, 'ok']] : [])] },
          { tipo: 'tabla', titulo: 'Cuentas', columnas: ['Cuenta', { t: 'Entró', der: true }, { t: 'Salió', der: true }, { t: 'Ajustes', der: true }, { t: 'Saldo', der: true }],
            filas: arqueo.cuentas.map((c) => [c.nombre === SIN_CUENTA ? 'Sin asignar' : c.nombre, valor(c.ingresos, 'ok'), valor(c.egresos, 'mal'), pesos(c.ajustes), { t: pesos(c.saldo), b: true }]),
            total: ['Total', pesos(arqueo.ingresos), pesos(arqueo.egresosCuentas), '', pesos(arqueo.saldo)] },
          { tipo: 'tabla', titulo: 'Bolsillos', columnas: ['Bolsillo', { t: 'Disponible', der: true }], filas: [...arqueo.distribucion.map((d) => [d.nombre, pesos(d.disponible)]), ['Disponible (libre)', pesos(arqueo.libre)]] },
          saldos.some((x) => x.estado !== 'pasado' && x.disponible > 0) ? { tipo: 'tabla', titulo: 'Saldo a favor', columnas: ['Cuenta', 'Cierre', 'Justificación', { t: 'Disponible', der: true }],
            filas: saldos.filter((x) => x.estado !== 'pasado' && x.disponible > 0).map((x) => [x.cuenta, fechaCortaDia(x.dia), x.justificacion || '', valor(x.disponible, 'ok')]) } : null,
          arqueo.porCobrar.length ? { tipo: 'tabla', titulo: 'Pedidos por cobrar', columnas: ['Pedido', 'Cliente', { t: 'Valor', der: true }],
            filas: arqueo.porCobrar.map((p) => [numeroDePedido(p), `${p.nombre || ''} ${p.apellido || ''}`.trim() || 'Cliente', pesos(subtotalPedido(p))]), total: ['Total', '', pesos(arqueo.totalPorCobrar)] } : null,
        ],
      });
    }
    if (pestana === 'ventas') {
      return imprimirReporte({
        titulo: 'Reporte de ventas', lineas: filtroTxt, horizontal: true,
        bloques: [{ tipo: 'tabla', columnas: ['Fecha', 'Pedido', 'Cliente', 'Productos', 'Medio de pago', { t: 'Domicilio', der: true }, { t: 'Productos $', der: true }],
          filas: ventasFiltradas.map((v) => [fechaCorta(v.fecha), numeroDePedido(v.pedido), v.cliente, (v.pedido.productos || []).map((l) => `${l?.cantidad || 1}× ${l?.name || l?.nombre || l}`).join(', '),
            v.pagos.map((x) => `${x.medio === SIN_CUENTA ? 'Sin asignar' : x.medio}${v.pagos.length > 1 ? ` ${pesos(x.valor)}` : ''}`).join(' + '), pesos(v.domicilio), { t: pesos(v.subtotal), b: true }]),
          total: [`${ventasFiltradas.length} ventas`, '', '', '', '', pesos(ventasFiltradas.reduce((a, v) => a + v.domicilio, 0)), pesos(ventasFiltradas.reduce((a, v) => a + v.subtotal, 0))] }],
      });
    }
    if (pestana === 'compras') {
      const activas = comprasFiltradas.filter((c) => c.estado !== 'CANCELADO');
      return imprimirReporte({
        titulo: 'Reporte de compras', lineas: filtroTxt, horizontal: true,
        bloques: [{ tipo: 'tabla', columnas: ['Fecha', 'Factura', 'Proveedor', 'Productos', 'Estado', 'Cuenta', { t: 'Total', der: true }],
          filas: comprasFiltradas.map((c) => [fechaCorta(fechaMs(c.fecha)), c.factura || '', c.proveedor || '', resumenCompra(c), c.estado || '', c.medioPago || '', { t: pesos(totalCompra(c)), clase: c.estado === 'CANCELADO' ? 'nota' : '' }]),
          total: [`${comprasFiltradas.length} compras`, '', '', '', '', 'Sin canceladas', pesos(activas.reduce((a, c) => a + totalCompra(c), 0))] }],
      });
    }
    if (pestana === 'gastos') {
      return imprimirReporte({
        titulo: 'Reporte de gastos', lineas: filtroTxt,
        bloques: [{ tipo: 'tabla', columnas: ['Fecha', 'Concepto', 'Categoría', 'Cuenta', { t: 'Valor', der: true }],
          filas: gastosFiltrados.map((g) => [fechaCorta(fechaMs(g.fecha)), { t: g.concepto, nota: g.proveedor }, g.categoria || '', g.medioPago || '', pesos(g.valor)]),
          total: [`${gastosFiltrados.length} gastos`, '', '', '', pesos(gastosFiltrados.reduce((a, g) => a + num(g.valor), 0))] }],
      });
    }
    if (pestana === 'movimientos') {
      const lista = traslados.filter((a) => !q || `${a.concepto} ${a.cuenta} ${a.cuentaDestino || ''} ${a.origen || ''} ${a.destino || ''}`.toLowerCase().includes(q));
      return imprimirReporte({
        titulo: 'Traslados y movimientos de caja', lineas: filtroTxt,
        bloques: [{ tipo: 'tabla', columnas: ['Fecha', 'Concepto', 'Movimiento', { t: 'Valor', der: true }],
          filas: lista.map((a) => [fechaCorta(fechaMs(a.fecha)), { t: a.concepto, nota: a.registradoPor ? `Registró ${a.registradoPor}` : '' }, rutaAjuste(a),
            { t: `${a.tipo === 'egreso' ? '− ' : a.tipo === 'ingreso' ? '+ ' : ''}${pesos(a.valor)}`, clase: a.tipo === 'egreso' ? 'mal' : a.tipo === 'ingreso' ? 'ok' : '' }]) }],
      });
    }
    if (pestana === 'prestamos') {
      const lista = arqueo.prestamos.filter((x) => !q || `${x.prestamista} ${x.concepto}`.toLowerCase().includes(q));
      return imprimirReporte({
        titulo: 'Reporte de préstamos', lineas: filtroTxt,
        bloques: [
          { tipo: 'resumen', datos: [['Prestado', pesos(lista.reduce((t, x) => t + x.valor, 0))], ['Pagado', pesos(lista.reduce((t, x) => t + x.pagado, 0)), 'ok'], ['Por pagar', pesos(lista.reduce((t, x) => t + x.pendiente, 0)), 'mal']] },
          ...lista.map((x) => ({ tipo: 'tabla', titulo: `${x.prestamista || 'Préstamo'} · ${x.pendiente > 0 ? `debe ${pesos(x.pendiente)}` : 'pagado ✓'}`, columnas: ['Fecha', 'Movimiento', 'Cuenta', { t: 'Valor', der: true }],
            filas: [[fechaCorta(fechaMs(x.fecha)), { t: 'Entró el préstamo', nota: x.concepto }, x.cuenta, valor(x.valor, 'ok')],
              ...x.abonos.map((ab, i) => [fechaCorta(fechaMs(ab.fecha)), { t: `Pago ${i + 1}`, nota: ab.nota }, ab.cuenta, { t: `− ${pesos(ab.valor)}`, clase: 'mal' }])] })),
        ],
      });
    }
    if (pestana === 'cierres') {
      return imprimirReporte({
        titulo: 'Historial de cierres de caja',
        bloques: [{ tipo: 'tabla', columnas: ['Día', 'Cerró', { t: 'Sistema', der: true }, { t: 'Contado', der: true }, { t: 'Diferencia', der: true }],
          filas: cierres.map((c) => { const d = c.totales?.diferencia || 0; return [{ t: c.dia, nota: c.cuentas?.filter((x) => x.justificacion).map((x) => `${x.nombre}: ${x.justificacion}`).join(' · ') }, c.por?.nombre || '', pesos(c.totales?.sistema || 0), pesos(c.totales?.contado || 0), { t: `${d > 0 ? '+' : ''}${pesos(d)}`, clase: d < -100 ? 'mal' : d > 100 ? 'sobra' : 'ok' }]; }) }],
      });
    }
  };
  const BotonImprimir = () => <button type="button" onClick={imprimirPestana} className="btn-suave shrink-0 py-2.5 text-sm" title="Imprimir o guardar en PDF"><Printer className="h-4 w-4" /> Imprimir</button>;

  const botonNuevo = {
    compras: { texto: 'Nueva compra', accion: () => setModal({ tipo: 'compra' }) },
    gastos: { texto: 'Nuevo gasto', accion: () => setModal({ tipo: 'gasto' }) },
    movimientos: { texto: 'Nuevo traslado', accion: () => setModal({ tipo: 'ajuste' }) },
    prestamos: { texto: 'Nuevo préstamo', accion: () => setModal({ tipo: 'ajuste', dato: 'prestamo' }) },
    cierres: cierres.some((c) => c.dia === hoyISO()) ? null : { texto: 'Cerrar caja de hoy', accion: () => abrirCierre() },
  }[pestana];

  const ChipCuenta = ({ medio, valor }) => {
    const Icono = iconoCuenta(medio);
    return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${medio === SIN_CUENTA ? 'bg-durazno-50 text-durazno-500' : 'bg-lavanda-50 text-lavanda-600'}`}><Icono className="h-3 w-3" />{medio === SIN_CUENTA ? 'Sin asignar' : medio}{valor !== undefined && ` · ${pesos(valor)}`}</span>;
  };

  return (
    <div className="scroll-suave flex flex-1 flex-col overflow-y-auto bg-white">
      {/* Encabezado con el saldo real */}
      <div className="relative shrink-0 overflow-hidden bg-galaxia px-4 pb-4 pt-5 text-white sm:px-6">
        <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lavanda-400/30 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-lavanda-200"><Sparkles className="h-3.5 w-3.5" /> Cosmos Cute · caja</p>
            <p className="mt-1 text-sm text-lavanda-100/80">Saldo real en cuentas</p>
            <p className="font-display text-4xl font-bold sm:text-5xl">{pesos(arqueo.saldo)}</p>
            {/* Lo que entró menos lo que salió este mes (ingresos − egresos de las tarjetas de abajo) */}
            <p className="mt-0.5 text-xs text-lavanda-100/80">
              Ganancia de caja en {nombreMes}: <strong className="text-white">{delMes.ingresos - delMes.egresosCuentas >= 0 ? '+' : ''}{pesos(delMes.ingresos - delMes.egresosCuentas)}</strong>
              <span className="block text-[11px] text-lavanda-100/60">(entró {pesos(delMes.ingresos)} − salió {pesos(delMes.egresosCuentas)})</span>
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setModal({ tipo: 'config' })} className="flex items-center gap-1.5 rounded-2xl bg-white/10 px-3 py-2 text-sm font-bold backdrop-blur hover:bg-white/20"><Settings2 className="h-4 w-4" /> Configurar</button>
          </div>
        </div>
        <div className="relative mt-4 grid grid-cols-3 gap-2 text-xs sm:max-w-xl">
          {[
            ['ingresos', `Ingresos · ${nombreMes}`, delMes.ingresos],
            ['egresos', `Egresos · ${nombreMes}`, delMes.egresosCuentas],
            ['porcobrar', `Por cobrar (${arqueo.porCobrar.length})`, arqueo.totalPorCobrar],
          ].map(([id, t, v]) => (
            <button key={id} type="button" onClick={() => setDetalle(id)} className="group rounded-2xl bg-white/10 p-2.5 text-left backdrop-blur transition hover:bg-white/20 active:scale-[0.98]">
              <p className="truncate text-lavanda-100/70 first-letter:uppercase">{t}</p>
              <p className="text-base font-bold">{pesos(v)}</p>
              <p className="text-[10px] font-bold text-lavanda-200 group-hover:text-white">Ver detalle ›</p>
            </button>
          ))}
        </div>
        <div className="no-scrollbar relative mt-4 -mx-1 flex gap-1 overflow-x-auto px-1">
          {PESTANAS.map((p) => (
            <button key={p.id} onClick={() => cambiarPestana(p.id)} className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition ${pestana === p.id ? 'bg-white text-lavanda-600 shadow' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>
              <p.icono className="h-4 w-4" /> {p.texto}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-5 p-4 sm:p-6">
        {/* ═══════════ ARQUEO ═══════════ */}
        {pestana === 'resumen' && (
          <>
            {arqueo.ventasSinCuenta > 0 && (
              <button onClick={() => cambiarPestana('ventas', SIN_CUENTA)} className="flex w-full items-center gap-3 rounded-3xl border-2 border-durazno-200 bg-durazno-50 p-3 text-left transition hover:border-durazno-300">
                <AlertTriangle className="h-5 w-5 shrink-0 text-durazno-500" />
                <span className="flex-1 text-sm text-tinta-700"><strong>{arqueo.ventasSinCuenta} {arqueo.ventasSinCuenta === 1 ? 'venta no tiene' : 'ventas no tienen'} medio de pago.</strong> Asígnalo para que el saldo de cada cuenta sea exacto.</span>
                <span className="text-sm font-bold text-durazno-500">Asignar →</span>
              </button>
            )}

            <TarjetaUltimoCierre cierres={cierres} onVer={(c) => setModal({ tipo: 'verCierre', dato: c })} onNuevo={abrirCierre} />

            <TarjetaSaldoAFavor saldos={saldos} />
            <div className="flex justify-end"><BotonImprimir /></div>

            {/* Cuentas */}
            <section>
              <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-tinta"><Wallet className="h-5 w-5 text-lavanda-500" /> Cuentas</h3>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
                {arqueo.cuentas.map((c) => {
                  const Icono = iconoCuenta(c.nombre);
                  return (
                    <div key={c.nombre} className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${tonoCuenta(c.nombre)} p-3.5 text-white shadow-brillo sm:p-4`}>
                      <span className="pointer-events-none absolute -bottom-6 -right-6 h-24 w-24 rounded-full bg-white/15" />
                      <div className="flex items-center gap-2"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/20 sm:h-9 sm:w-9"><Icono className="h-5 w-5" /></span><p className="truncate text-sm font-bold sm:text-base">{c.nombre === SIN_CUENTA ? 'Sin asignar' : c.nombre}</p></div>
                      <p className="mt-2 truncate font-display text-2xl font-bold sm:mt-3 sm:text-3xl">{pesos(c.saldo)}</p>
                      <div className="mt-2 flex flex-wrap gap-x-3 text-[11px] text-white/85">
                        <span>↑ {pesos(c.ingresos)}</span><span>↓ {pesos(c.egresos)}</span>{c.ajustes !== 0 && <span>⇄ {c.ajustes > 0 ? '+' : ''}{pesos(c.ajustes)}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Bolsillos (como en el banco) */}
            <section className="rounded-4xl border-2 border-tinta-50 p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 font-display text-lg font-bold text-tinta"><PiggyBank className="h-5 w-5 text-lavanda-500" /> Bolsillos</h3>
                  <p className="text-xs text-tinta-300">Cada venta cobrada se reparte en los bolsillos con los porcentajes de ese día, y ese reparto ya no cambia. Los gastos y las compras salen del bolsillo que elijas.</p>
                </div>
                <button type="button" onClick={() => setModal({ tipo: 'bolsillo' })} className="btn-suave shrink-0 text-sm"><ArrowLeftRight className="h-4 w-4" /> Mover plata</button>
              </div>

              <div className={`mb-3 flex items-center justify-between gap-3 rounded-3xl p-3.5 ${arqueo.libre < -1 ? 'bg-rose-50' : 'bg-gradient-to-r from-menta-50 to-lavanda-50'}`}>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-tinta">Disponible sin bolsillo</p>
                  <p className="text-[11px] leading-tight text-tinta-500">{arqueo.libre < -1 ? 'Los bolsillos suman más de lo que hay en tus cuentas. Revisa ventas sin medio de pago o compras y gastos sin cuenta.' : 'Lo que hay en tus cuentas y no está guardado en ningún bolsillo.'}</p>
                </div>
                <p className={`shrink-0 font-display text-xl font-bold ${arqueo.libre < -1 ? 'text-rose-500' : 'text-menta-600'}`}>{pesos(arqueo.libre)}</p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {arqueo.distribucion.map((d) => {
                  const entro = d.asignado + Math.max(0, d.movido);
                  const uso = entro > 0 ? Math.min(100, Math.max(0, d.disponible) / entro * 100) : 0;
                  return (
                    <button type="button" key={d.nombre} onClick={() => setModal({ tipo: 'bolsillo', dato: { origen: String(d.nombre).toUpperCase(), destino: LIBRE } })}
                      className={`rounded-3xl border-2 p-3 text-left transition hover:border-lavanda-300 ${d.disponible < 0 ? 'border-rose-200 bg-rose-50/40' : 'border-tinta-50'}`}>
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="min-w-0 truncate text-sm font-bold text-tinta">🐷 {d.nombre}</p>
                        <span className="shrink-0 text-[11px] font-semibold text-tinta-300">{d.porcentaje}%{d.compras ? ' · 🛒' : ''}</span>
                      </div>
                      <p className={`font-display text-2xl font-bold ${d.disponible < 0 ? 'text-rose-500' : 'text-tinta'}`}>{pesos(d.disponible)}</p>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-lavanda-50"><div className="h-full rounded-full bg-gradient-to-r from-lavanda-400 to-chicle-400" style={{ width: `${uso}%` }} /></div>
                      <p className="mt-1 text-[11px] leading-tight text-tinta-300">
                        Ventas +{pesos(d.asignado)}{d.movido ? ` · Movido ${d.movido > 0 ? '+' : ''}${pesos(d.movido)}` : ''} · Salió −{pesos(d.usado)}
                      </p>
                      {d.disponible < 0 && <p className="mt-1 text-[11px] font-bold text-rose-500">En rojo: pasa plata a este bolsillo para cubrirlo.</p>}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-lavanda-50 p-3 text-sm">
                <span className="font-bold text-tinta">Total en bolsillos</span>
                <span className="font-display text-lg font-bold text-lavanda-600">{pesos(arqueo.totalDisponible)}</span>
                <p className="w-full text-[11px] text-tinta-500">Bolsillos + disponible = {pesos(arqueo.saldo)}, el saldo real de tus cuentas.</p>
              </div>
            </section>

            {/* Préstamos: el detalle vive en su propia pestaña */}
            <button type="button" onClick={() => cambiarPestana('prestamos')} className="flex w-full items-center gap-3 rounded-4xl border-2 border-tinta-50 p-4 text-left transition hover:border-lavanda-200 sm:p-5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cielo-100 text-cielo-400"><Landmark className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-bold text-tinta">Préstamos</span>
                <span className="block text-xs text-tinta-400">{arqueo.prestamos.length ? `${arqueo.prestamos.filter((x) => x.pendiente > 0).length} por pagar de ${arqueo.prestamos.length}` : 'No tienes préstamos registrados'}</span>
              </span>
              {arqueo.deudaPrestamos > 0 && <span className="shrink-0 text-right"><span className="block text-[11px] font-bold uppercase text-tinta-300">Por pagar</span><span className="font-display text-lg font-bold text-durazno-500">{pesos(arqueo.deudaPrestamos)}</span></span>}
              <ChevronRight className="h-5 w-5 shrink-0 text-tinta-300" />
            </button>

            {/* Resultado del periodo */}
            <section className="rounded-4xl border-2 border-tinta-50 p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-tinta"><TrendingUp className="h-5 w-5 text-lavanda-500" /> Estado de resultados</h3>
                <div className="flex gap-1 rounded-2xl bg-lavanda-50 p-1">
                  {PERIODOS.map((p) => <button key={p.id} onClick={() => setPeriodo(p.id)} className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${periodo === p.id ? 'bg-white text-lavanda-600 shadow-sm' : 'text-tinta-500'}`}>{p.texto}</button>)}
                </div>
              </div>
              <dl className="divide-y divide-tinta-50 text-sm">
                {[
                  ['Ventas (sin domicilios)', delPeriodo.totalVentas, 'text-tinta'],
                  ['− Costo de lo vendido', -costoVendido, 'text-tinta-500'],
                  ['= Utilidad bruta', delPeriodo.totalVentas - costoVendido, 'font-bold text-tinta'],
                  ['− Gastos', -delPeriodo.totalGastos, 'text-tinta-500'],
                  ['= Utilidad operativa', delPeriodo.totalVentas - costoVendido - delPeriodo.totalGastos, 'font-bold text-lavanda-600'],
                ].map(([t, v, c]) => (
                  <div key={t} className="flex justify-between py-2"><dt className={c}>{t}</dt><dd className={`font-mono ${c} ${v < 0 && t.startsWith('=') ? 'text-rose-500' : ''}`}>{pesos(v)}</dd></div>
                ))}
              </dl>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                <p className="rounded-2xl bg-papel-100 p-2.5 text-tinta-500">🛒 Compras de mercancía: <strong className="text-tinta">{pesos(delPeriodo.totalCompras)}</strong></p>
                <p className="rounded-2xl bg-papel-100 p-2.5 text-tinta-500">🧾 Pedidos cobrados: <strong className="text-tinta">{delPeriodo.ventas.length}</strong></p>
                <p className="rounded-2xl bg-papel-100 p-2.5 text-tinta-500">🛵 Domicilios (no son de Cosmos): <strong className="text-tinta">{pesos(delPeriodo.totalDomicilios)}</strong></p>
              </div>
            </section>

            {/* Flujo mensual */}
            <section className="rounded-4xl border-2 border-tinta-50 p-4 sm:p-5">
              <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-tinta"><ArrowLeftRight className="h-5 w-5 text-lavanda-500" /> Flujo de los últimos 6 meses</h3>
              <div className="flex h-44 items-end gap-2 sm:gap-4">
                {flujo.map((m) => (
                  <div key={m.clave} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-36 w-full items-end justify-center gap-1">
                      <div className="w-1/2 max-w-[22px] rounded-t-lg bg-gradient-to-t from-lavanda-500 to-lavanda-300 transition-all" style={{ height: `${(m.ingresos / maxFlujo) * 100}%` }} title={`Ingresos ${pesos(m.ingresos)}`} />
                      <div className="w-1/2 max-w-[22px] rounded-t-lg bg-gradient-to-t from-durazno-400 to-durazno-200 transition-all" style={{ height: `${(m.egresos / maxFlujo) * 100}%` }} title={`Egresos ${pesos(m.egresos)}`} />
                    </div>
                    <span className="text-[11px] font-bold capitalize text-tinta-300">{m.etiqueta}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-center gap-4 text-xs text-tinta-500"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-lavanda-400" /> Ingresos</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-durazno-300" /> Egresos</span></div>
            </section>

            <p className="flex items-start gap-2 rounded-2xl bg-menta-50 p-3 text-xs text-tinta-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-menta-600" /> Las ventas de Caja y de Estadísticas salen de los mismos pedidos cobrados ({pesos(arqueo.totalVentas)} en total), sin contar domicilios. Los números siempre coinciden.</p>
          </>
        )}

        {/* ═══════════ LISTAS ═══════════ */}
        {pestana !== 'resumen' && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {pestana === 'cierres' ? <div className="flex-1" /> : (
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
                <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar…" className="campo rounded-full py-2.5 pl-11 text-sm" />
              </div>
            )}
            <div className="flex gap-2">
              <BotonImprimir />
              {botonNuevo && <button onClick={botonNuevo.accion} className="btn-primario flex-1 shrink-0 py-2.5 text-sm sm:flex-none"><Plus className="h-4 w-4" /> {botonNuevo.texto}</button>}
            </div>
          </div>
        )}

        {pestana === 'ventas' && (
          <>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {['todos', ...cuentas, SIN_CUENTA].map((c) => (
                <button key={c} onClick={() => setFiltro(c)} className={`chip shrink-0 border py-1.5 text-xs ${filtro === c ? 'border-lavanda-500 bg-lavanda-500 text-white' : 'border-tinta-100 bg-white text-tinta-500'}`}>{c === 'todos' ? 'Todas' : c === SIN_CUENTA ? 'Sin asignar' : c}</button>
              ))}
            </div>
            <p className="text-xs text-tinta-300">{ventasFiltradas.length} ventas · {pesos(ventasFiltradas.reduce((a, v) => a + v.subtotal, 0))} en productos. Las ventas entran a caja cuando el pedido pasa a <strong>Entregado</strong>.</p>
            {cargandoPedidos ? <div className="esqueleto h-40" /> : ventasFiltradas.length === 0 ? <Vacio emoji="🧾" titulo="No hay ventas" texto="Cuando un pedido se marque como pagado aparecerá aquí." /> : (
              <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {ventasFiltradas.map((v) => {
                  const lineas = (v.pedido.productos || []).map((l) => typeof l === 'object' ? `${l.quantity || l.cantidad || 1}× ${l.name || l.nombre}` : l);
                  const abierta = abiertos[v.id];
                  return (
                    <li key={v.id} className="min-w-0 overflow-hidden rounded-2xl border-2 border-tinta-50 bg-white transition hover:border-lavanda-200">
                      <button type="button" onClick={() => alternar(v.id)} className="block w-full min-w-0 px-3 pb-2 pt-2.5 text-left">
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 rounded-lg bg-lavanda-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-lavanda-600">{numeroDePedido(v.pedido)}</span>
                          <span className="min-w-0 flex-1 truncate text-[11px] text-tinta-300">{fechaCorta(v.fecha)}{v.interno ? ' · interno' : ''}</span>
                          <span className="shrink-0 font-display text-base font-bold text-tinta">{pesos(v.subtotal)}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2">
                          <p className="min-w-0 flex-1 truncate text-sm font-bold text-tinta">{v.cliente}</p>
                          {v.domicilio > 0 && <span className="shrink-0 text-[10px] text-tinta-300">+ {pesos(v.domicilio)} dom.</span>}
                          <ChevronDown className={`h-4 w-4 shrink-0 text-tinta-300 transition ${abierta ? 'rotate-180' : ''}`} />
                        </div>
                        <p className={`mt-0.5 text-[11px] text-tinta-500 ${abierta ? '' : 'truncate'}`}>{abierta ? lineas.map((l, i) => <span key={i} className="block">{l}</span>) : lineas.join(' · ')}</p>
                      </button>
                      <div className="flex min-w-0 flex-wrap items-center gap-1 border-t border-tinta-50 px-3 py-1.5">
                        {v.pagos.map((p, i) => <ChipCuenta key={i} medio={p.medio} valor={v.pagos.length > 1 ? p.valor : undefined} />)}
                        <button onClick={() => setModal({ tipo: 'pagos', dato: v })} className="ml-auto shrink-0 rounded-full px-2 py-1 text-[11px] font-bold text-lavanda-600 hover:bg-lavanda-50"><Pencil className="inline h-3 w-3" /> Pago</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {arqueo.porCobrar.length > 0 && filtro === 'todos' && (
              <section className="rounded-3xl border-2 border-dashed border-durazno-200 p-4">
                <p className="font-bold text-tinta">⏳ Por cobrar ({arqueo.porCobrar.length}) · {pesos(arqueo.totalPorCobrar)}</p>
                <p className="text-xs text-tinta-300">Pedidos recibidos o pendientes de pago. Entran a caja cuando se marquen como pagados en Pedidos.</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {arqueo.porCobrar.map((p) => <li key={p.firebaseId} className="flex justify-between gap-2"><span className="truncate text-tinta-700"><span className="font-mono text-xs text-lavanda-500">{numeroDePedido(p)}</span> {p.nombre} {p.apellido}</span><span className="font-mono font-bold text-tinta">{pesos(subtotalPedido(p))}</span></li>)}
                </ul>
              </section>
            )}
          </>
        )}

        {pestana === 'compras' && (
          <>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {['todos', ...ESTADOS_COMPRA].map((e) => (
                <button key={e} onClick={() => setFiltro(e)} className={`chip shrink-0 border py-1.5 text-xs ${filtro === e ? 'border-lavanda-500 bg-lavanda-500 text-white' : 'border-tinta-100 bg-white text-tinta-500'}`}>{e === 'todos' ? 'Todas' : e}</button>
              ))}
            </div>
            <p className="text-xs text-tinta-300">{comprasFiltradas.length} compras · {pesos(comprasFiltradas.filter((c) => c.estado !== 'CANCELADO').reduce((a, c) => a + totalCompra(c), 0))}. Al marcar una compra como <strong>recibida</strong>, el stock se suma solo al inventario.</p>
            {comprasFiltradas.length === 0 ? <Vacio emoji="🛒" titulo="Sin compras" texto="Registra la mercancía que le compras a tus proveedores." /> : (
              <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {comprasFiltradas.map((c) => {
                  const items = itemsDeCompra(c);
                  const abierta = abiertos[c.id];
                  const tono = c.estado === 'RECIBIDO' ? 'bg-menta-50 text-menta-600' : c.estado === 'PENDIENTE' ? 'bg-durazno-50 text-durazno-500' : 'bg-tinta-50 text-tinta-300';
                  return (
                    <li key={c.id} className={`min-w-0 overflow-hidden rounded-2xl border-2 bg-white ${c.estado === 'CANCELADO' ? 'border-tinta-50 opacity-60' : 'border-tinta-50 hover:border-lavanda-200'}`}>
                      <div className="flex min-w-0 items-start gap-2 px-3 pt-2.5">
                        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${tono}`}>{c.estado === 'RECIBIDO' ? <PackageCheck className="h-4 w-4" /> : c.estado === 'PENDIENTE' ? <Truck className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}</span>
                        <button type="button" onClick={() => alternar(c.id)} className="min-w-0 flex-1 text-left">
                          <p className="truncate text-sm font-bold text-tinta">{resumenCompra(c)}</p>
                          <p className="truncate text-[11px] text-tinta-300">{c.factura && <span className="font-mono text-lavanda-500">Fact. {c.factura} · </span>}{fechaCorta(fechaMs(c.fecha))}{c.proveedor && ` · ${c.proveedor}`}</p>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <p className={`font-display text-base font-bold ${totalCompra(c) < 0 ? 'text-menta-600' : 'text-tinta'}`}>{pesos(totalCompra(c))}</p>
                          <MenuPuntos acciones={[
                            c.estado === 'PENDIENTE' && { texto: 'Marcar recibida', icono: PackageCheck, tono: 'bg-menta-50 text-menta-600', onClick: () => marcarRecibida(c) },
                            { texto: 'Editar', icono: Pencil, onClick: () => setModal({ tipo: 'compra', dato: c }) },
                            c.estado !== 'CANCELADO' && { texto: 'Cancelar compra', icono: XCircle, onClick: () => cancelarCompra(c) },
                            esAdmin && !c.stockCargado && { separador: true },
                            esAdmin && !c.stockCargado && { texto: 'Eliminar', icono: Trash2, peligro: true, onClick: () => eliminar(COL_COMPRAS, c, 'La compra') },
                          ]} />
                        </div>
                      </div>
                      <button type="button" onClick={() => alternar(c.id)} className="block w-full min-w-0 px-3 pb-1.5 pl-[3.25rem] text-left">
                        {abierta ? (
                          <ul className="space-y-0.5 text-[11px] text-tinta-500">
                            {items.map((it, i) => <li key={i} className="flex gap-2"><span className="min-w-0 flex-1 truncate">{num(it.cantidad)} × {it.producto}</span><span className="shrink-0 text-tinta-300">{pesos(it.costoUnitario)} c/u</span></li>)}
                          </ul>
                        ) : (
                          <p className="flex items-center gap-1 text-[11px] text-tinta-500"><span className="min-w-0 flex-1 truncate">{items.map((it) => `${num(it.cantidad)}× ${it.producto}`).join(' · ')}</span>{items.length > 1 && <span className="shrink-0 font-bold text-lavanda-600">{items.length} productos</span>}<ChevronDown className="h-3.5 w-3.5 shrink-0 text-tinta-300" /></p>
                        )}
                        {c.estado === 'CANCELADO' && c.canceladoPor && <p className="mt-1 text-[11px] font-bold text-red-500">Cancelada · autorizó {c.canceladoPor}{c.motivoCancelacion ? ` · ${c.motivoCancelacion}` : ''}</p>}
                      </button>
                      <div className="flex min-w-0 flex-wrap gap-1 border-t border-tinta-50 px-3 py-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${tono}`}>{c.estado || 'SIN ESTADO'}</span>
                        {c.medioPago ? <ChipCuenta medio={c.medioPago} /> : <ChipCuenta medio={SIN_CUENTA} />}
                        {c.stockCargado && <span className="rounded-full bg-tinta-50 px-2 py-0.5 text-[10px] font-bold text-tinta-500">📦 En inventario</span>}
                        {c.importado && <span className="rounded-full bg-tinta-50 px-2 py-0.5 text-[10px] text-tinta-300">Del Excel</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {pestana === 'gastos' && (
          <>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {['todos', ...categoriasGasto].map((c) => (
                <button key={c} onClick={() => setFiltro(c)} className={`chip shrink-0 border py-1.5 text-xs ${filtro === c ? 'border-lavanda-500 bg-lavanda-500 text-white' : 'border-tinta-100 bg-white text-tinta-500'}`}>{c === 'todos' ? 'Todos' : c}</button>
              ))}
            </div>
            <p className="text-xs text-tinta-300">{gastosFiltrados.length} gastos · {pesos(gastosFiltrados.reduce((a, g) => a + num(g.valor), 0))}</p>
            {gastosFiltrados.length === 0 ? <Vacio emoji="🧾" titulo="Sin gastos" texto="Registra empaques, publicidad, envíos, impuestos…" /> : (
              <ul className="divide-y divide-tinta-50 overflow-hidden rounded-3xl border-2 border-tinta-50">
                {gastosFiltrados.map((g) => (
                  <li key={g.id} className="flex items-center gap-3 bg-white p-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lavanda-50 text-lavanda-600"><Receipt className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-tinta">{g.concepto}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-tinta-300">
                        <span>{fechaCorta(fechaMs(g.fecha))}</span>
                        <span className="rounded-full bg-papel-100 px-2 py-0.5 font-bold text-tinta-500">{g.categoria}</span>
                        {g.medioPago ? <ChipCuenta medio={g.medioPago} /> : <ChipCuenta medio={SIN_CUENTA} />}
                        {g.proveedor && <span>{g.proveedor}</span>}
                      </p>
                    </div>
                    <p className="font-display text-base font-bold text-tinta">{pesos(g.valor)}</p>
                    <MenuPuntos acciones={[
                      { texto: 'Editar', icono: Pencil, onClick: () => setModal({ tipo: 'gasto', dato: g }) },
                      { separador: true },
                      { texto: 'Eliminar', icono: Trash2, peligro: true, onClick: () => eliminar(COL_GASTOS, g, 'El gasto') },
                    ]} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {pestana === 'movimientos' && (
          <>
            <p className="text-xs text-tinta-300">Traslados de dinero entre cuentas (ej. consignar el efectivo en Nequi) y entre bolsillos, más entradas y retiros. No cuentan como ventas ni como gastos. Los préstamos están en su propia pestaña. Toca un movimiento para ver su detalle.</p>
            {traslados.length === 0 ? <Vacio emoji="⇄" titulo="Sin traslados" texto="Aquí verás lo que mueves entre cuentas y bolsillos." /> : (
              <ul className="divide-y divide-tinta-50 overflow-hidden rounded-3xl border-2 border-tinta-50">
                {traslados.filter((a) => !q || `${a.concepto} ${a.cuenta} ${a.cuentaDestino || ''} ${a.origen || ''} ${a.destino || ''}`.toLowerCase().includes(q)).map((a) => (
                  <li key={a.id} className="bg-white">
                    <div className="flex items-center gap-3 p-3">
                      <button type="button" onClick={() => alternar(a.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${a.tipo === 'egreso' ? 'bg-durazno-50 text-durazno-500' : a.tipo === 'ingreso' ? 'bg-menta-50 text-menta-600' : a.tipo === 'bolsillo' ? 'bg-chicle-50 text-chicle-500' : 'bg-lavanda-50 text-lavanda-600'}`}>{a.tipo === 'egreso' ? <TrendingDown className="h-5 w-5" /> : a.tipo === 'ingreso' ? <TrendingUp className="h-5 w-5" /> : a.tipo === 'bolsillo' ? <PiggyBank className="h-5 w-5" /> : <ArrowLeftRight className="h-5 w-5" />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-tinta">{a.concepto}</span>
                          <span className="block truncate text-[11px] text-tinta-300">{fechaCorta(fechaMs(a.fecha))} · {rutaAjuste(a)}</span>
                        </span>
                      </button>
                      <p className={`shrink-0 font-display text-base font-bold ${a.tipo === 'egreso' ? 'text-durazno-500' : a.tipo === 'ingreso' ? 'text-menta-600' : 'text-tinta'}`}>{a.tipo === 'egreso' ? '− ' : a.tipo === 'ingreso' ? '+ ' : ''}{pesos(a.valor)}</p>
                      <MenuPuntos acciones={[{ texto: 'Eliminar', icono: Trash2, peligro: true, onClick: () => eliminar(COL_AJUSTES, a, 'El movimiento') }]} />
                    </div>
                    {abiertos[a.id] && <DetalleMovimiento a={a} />}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {/* ═══════════ CIERRES DIARIOS ═══════════ */}
        {pestana === 'cierres' && <ListaCierres cierres={cierres} cargando={cargandoCierres} onVer={(c) => setModal({ tipo: 'verCierre', dato: c })} onNuevo={abrirCierre} />}

        {/* ═══════════ PRÉSTAMOS ═══════════ */}
        {pestana === 'prestamos' && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[['Prestado', arqueo.prestamos.reduce((t, x) => t + x.valor, 0), 'text-tinta'], ['Pagado', arqueo.prestamos.reduce((t, x) => t + x.pagado, 0), 'text-menta-600'], ['Por pagar', arqueo.deudaPrestamos, 'text-durazno-500']].map(([t, v, c]) => (
                <div key={t} className="rounded-3xl bg-papel p-3 text-center"><p className="text-[11px] font-bold uppercase text-tinta-300">{t}</p><p className={`font-display text-lg font-bold ${c}`}>{pesos(v)}</p></div>
              ))}
            </div>
            <p className="text-xs text-tinta-300">El préstamo suma a la cuenta donde entra, sin contar como venta. Cada pago sale de la cuenta que elijas y baja lo que falta. Toca un préstamo para ver todos sus movimientos.</p>
            {arqueo.prestamos.length === 0 ? <Vacio emoji="🏦" titulo="Sin préstamos" texto="Registra aquí la plata que te prestan y sus pagos." /> : (
              <ul className="space-y-2.5">
                {arqueo.prestamos.filter((x) => !q || `${x.prestamista} ${x.concepto}`.toLowerCase().includes(q)).map((x) => {
                  const abierto = abiertos[x.id];
                  return (
                    <li key={x.id} className={`overflow-hidden rounded-3xl border-2 ${x.pendiente > 0 ? 'border-tinta-50 bg-white' : 'border-menta-100 bg-menta-50/40'}`}>
                      <div className="flex items-start gap-2 p-3">
                        <button type="button" onClick={() => alternar(x.id)} className="min-w-0 flex-1 text-left">
                          <div className="flex items-center gap-2">
                            <p className="min-w-0 flex-1 truncate font-bold text-tinta">{x.prestamista || 'Préstamo'}</p>
                            {x.pendiente > 0 ? <span className="shrink-0 font-display text-lg font-bold text-tinta">{pesos(x.pendiente)}</span> : <span className="shrink-0 rounded-full bg-menta-100 px-2 py-0.5 text-[11px] font-bold text-menta-600">✓ Pagado</span>}
                          </div>
                          <p className="truncate text-[11px] text-tinta-300">{fechaCorta(fechaMs(x.fecha))} · {pesos(x.valor)} a {x.cuenta}{x.concepto ? ` · ${x.concepto}` : ''}</p>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-lavanda-50"><div className="h-full rounded-full bg-gradient-to-r from-menta-400 to-lavanda-400" style={{ width: `${x.valor ? Math.min(100, (x.pagado / x.valor) * 100) : 0}%` }} /></div>
                          <p className="mt-1 flex items-center gap-1 text-[11px] text-tinta-500">Pagado {pesos(x.pagado)}{x.abonos.length ? ` en ${x.abonos.length} ${x.abonos.length === 1 ? 'pago' : 'pagos'}` : ''} <ChevronDown className={`h-3.5 w-3.5 transition ${abierto ? 'rotate-180' : ''}`} /></p>
                        </button>
                        <MenuPuntos acciones={[{ texto: 'Eliminar préstamo', icono: Trash2, peligro: true, onClick: () => eliminarPrestamo(x) }]} />
                      </div>
                      {x.pendiente > 0 && (
                        <div className="px-3 pb-3">
                          <button type="button" onClick={() => setModal({ tipo: 'pagoPrestamo', dato: x })} className="btn-primario w-full py-2.5 text-sm"><Banknote className="h-4 w-4" /> Registrar pago</button>
                        </div>
                      )}
                      {abierto && (
                        <div className="border-t border-tinta-50 bg-papel/60 p-3">
                          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-tinta-300">Movimientos del préstamo</p>
                          <ol className="space-y-2">
                            <li className="rounded-2xl bg-white p-2.5 text-sm shadow-sm">
                              <div className="flex items-center gap-2"><ArrowDownCircle className="h-4 w-4 shrink-0 text-menta-500" /><strong className="flex-1">Entró el préstamo</strong><strong className="text-menta-600">+ {pesos(x.valor)}</strong></div>
                              <p className="mt-0.5 pl-6 text-xs text-tinta-500">{fechaCorta(fechaMs(x.fecha))} · a {x.cuenta}{x.concepto ? ` · ${x.concepto}` : ''}{x.registradoPor ? ` · registró ${x.registradoPor}` : ''}</p>
                            </li>
                            {x.abonos.map((ab, i) => {
                              const antes = x.valor - x.abonos.slice(0, i).reduce((t, y) => t + num(y.valor), 0);
                              return (
                                <li key={ab.id} className="rounded-2xl bg-white p-2.5 text-sm shadow-sm">
                                  <div className="flex items-center gap-2">
                                    <ArrowUpCircle className="h-4 w-4 shrink-0 text-durazno-400" /><strong className="flex-1">Pago {i + 1}</strong><strong className="text-durazno-500">− {pesos(ab.valor)}</strong>
                                    <MenuPuntos acciones={[{ texto: 'Eliminar pago', icono: Trash2, peligro: true, onClick: () => eliminar(COL_AJUSTES, ab, `El pago de ${pesos(ab.valor)}`) }]} />
                                  </div>
                                  <p className="mt-0.5 pl-6 text-xs text-tinta-500">{fechaCorta(fechaMs(ab.fecha))} · salió de {ab.cuenta} · debía {pesos(antes)} → quedó {pesos(Math.max(0, antes - num(ab.valor)))}{ab.registradoPor ? ` · registró ${ab.registradoPor}` : ''}</p>
                                  {ab.nota && <p className="mt-0.5 pl-6 text-xs italic text-tinta-400">“{ab.nota}”</p>}
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>

      {modal?.tipo === 'pagos' && <FormularioPagos venta={modal.dato} cuentas={cuentas} saldos={saldos} onClose={cerrar} />}
      {modal?.tipo === 'compra' && <FormularioCompra compra={modal.dato} inventario={inventario} categorias={categorias} cuentas={cuentas} bolsillos={arqueo.distribucion} onClose={cerrar} />}
      {autorizando && (
        <ModalAutorizacion titulo="Cancelar compra" textoConfirmar="Cancelar compra"
          mensaje={<>Compra de <strong>{resumenCompra(autorizando)}</strong> por <strong>{pesos(totalCompra(autorizando))}</strong>.{autorizando.stockCargado ? ' Las unidades que ya entraron al inventario se descontarán.' : ''}</>}
          onConfirmar={(datos) => ejecutarCancelacion(autorizando, datos)} onClose={() => setAutorizando(null)} />
      )}
      {modal?.tipo === 'gasto' && <FormularioGasto gasto={modal.dato} cuentas={cuentas} categorias={categoriasGasto} bolsillos={arqueo.distribucion} onClose={cerrar} />}
      {modal?.tipo === 'ajuste' && <FormularioAjuste cuentas={cuentas} tipoInicial={modal.dato || 'traslado'} quien={quien} onClose={cerrar} />}
      {modal?.tipo === 'pagoPrestamo' && <FormularioPagoPrestamo prestamo={modal.dato} cuentas={cuentas} saldos={Object.fromEntries(arqueo.cuentas.map((c) => [c.nombre, c.saldo]))} quien={quien} onClose={cerrar} />}
      {detalle && <DetalleCaja tipo={detalle} datos={datosCaja} onClose={() => setDetalle(null)} onIrAPedido={onIrAPedido ? (p) => { setDetalle(null); onIrAPedido(p); } : undefined} />}
      {modal?.tipo === 'cierre' && <FormularioCierre datos={datosCaja} arqueo={arqueo} cierres={cierres} favor={favor} quien={quien} uid={usuario?.uid} onClose={cerrar} onGuardado={(c) => setModal({ tipo: 'verCierre', dato: c })} />}
      {modal?.tipo === 'verCierre' && <DetalleCierre cierre={modal.dato} esAdmin={esAdmin} onClose={cerrar} />}
      {modal?.tipo === 'config' && <FormularioConfig config={config} bolsillos={arqueo.distribucion} onClose={cerrar} />}
      {modal?.tipo === 'bolsillo' && <FormularioBolsillo bolsillos={arqueo.distribucion} libre={arqueo.libre} inicial={modal.dato} onClose={cerrar} />}
    </div>
  );
}

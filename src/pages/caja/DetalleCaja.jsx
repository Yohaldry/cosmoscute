// Detalle de las tarjetas de Caja (ingresos, egresos, por cobrar) con rango de fechas.
import { useMemo, useState } from 'react';
import { TrendingUp, TrendingDown, Clock, ExternalLink, MessageCircle } from 'lucide-react';
import HojaModal from '../../components/ui/HojaModal';
import { calcularArqueo, pesos, num, fechaMs, totalCompra, subtotalPedido, SIN_CUENTA } from '../../lib/finanzas';
import { resumenCompra } from '../../lib/caja';
import { numeroDePedido } from '../../lib/numeroPedido';
import { infoEstado } from '../../lib/sociosComun';

const DIA = 86400000;
const aISO = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const desdeISO = (s) => (s ? new Date(`${s}T00:00:00`).getTime() : 0);
const hastaISO = (s) => (s ? new Date(`${s}T23:59:59.999`).getTime() : Infinity);
const fechaCorta = (ms) => (ms ? new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** Rangos rápidos: [desde, hasta] en ms. */
export function rangoRapido(id) {
  const h = new Date();
  if (id === 'mes') return [new Date(h.getFullYear(), h.getMonth(), 1).getTime(), Infinity];
  if (id === 'anterior') return [new Date(h.getFullYear(), h.getMonth() - 1, 1).getTime(), new Date(h.getFullYear(), h.getMonth(), 1).getTime() - 1];
  if (id === '30') return [new Date(h.getFullYear(), h.getMonth(), h.getDate()).getTime() - 29 * DIA, Infinity];
  if (id === 'anio') return [new Date(h.getFullYear(), 0, 1).getTime(), Infinity];
  return [0, Infinity];
}
const RANGOS = [['mes', 'Este mes'], ['anterior', 'Mes pasado'], ['30', 'Últimos 30 días'], ['anio', 'Este año'], ['todo', 'Todo'], ['rango', 'Fechas…']];

const TIPOS = {
  ingresos: { titulo: 'Ingresos', icono: TrendingUp, sub: 'Ventas cobradas, por cuenta' },
  egresos: { titulo: 'Egresos', icono: TrendingDown, sub: 'Compras y gastos pagados de las cuentas' },
  porcobrar: { titulo: 'Por cobrar', icono: Clock, sub: 'Pedidos que aún no se han cobrado' },
};

function Chip({ medio, valor }) {
  const sin = medio === SIN_CUENTA || !medio;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${sin ? 'bg-durazno-50 text-durazno-500' : 'bg-lavanda-50 text-lavanda-600'}`}>{sin ? 'Sin asignar' : medio}{valor !== undefined && ` · ${pesos(valor)}`}</span>;
}

const enlaceWhatsApp = (p) => {
  let t = String(p?.telefono || '').replace(/\D/g, '');
  if (t.length === 10 && t.startsWith('3')) t = `57${t}`;
  return t.length >= 10 ? `https://wa.me/${t}?text=${encodeURIComponent(`¡Hola ${p.nombre || ''}! 💜 Te escribimos de Cosmos Cute por tu pedido ${numeroDePedido(p)}.`)}` : '';
};

export default function DetalleCaja({ tipo, datos, onClose, onIrAPedido }) {
  const info = TIPOS[tipo];
  const [rango, setRango] = useState(tipo === 'porcobrar' ? 'todo' : 'mes');
  const [fechas, setFechas] = useState(() => ({ desde: aISO(rangoRapido('mes')[0]), hasta: aISO(Date.now()) }));
  const [desde, hasta] = rango === 'rango' ? [desdeISO(fechas.desde), hastaISO(fechas.hasta)] : rangoRapido(rango);
  const a = useMemo(() => calcularArqueo({ ...datos, desde, hasta }), [datos, desde, hasta]);

  const egresos = useMemo(() => {
    if (tipo !== 'egresos') return [];
    const enRango = (ms) => ms >= desde && ms <= hasta;
    const lista = [
      ...datos.compras.filter((c) => String(c.estado || '').toUpperCase() !== 'CANCELADO' && enRango(fechaMs(c.fecha)))
        .map((c) => ({ id: `c-${c.id}`, clase: 'Compra', texto: resumenCompra(c), detalle: c.proveedor || '', fecha: fechaMs(c.fecha), valor: totalCompra(c), medio: c.medioPago })),
      ...datos.gastos.filter((g) => enRango(fechaMs(g.fecha)))
        .map((g) => ({ id: `g-${g.id}`, clase: 'Gasto', texto: g.concepto || g.descripcion || 'Gasto', detalle: [g.categoria, g.proveedor].filter(Boolean).join(' · '), fecha: fechaMs(g.fecha), valor: num(g.valor), medio: g.medioPago })),
    ];
    return lista.sort((x, y) => y.fecha - x.fecha);
  }, [tipo, datos, desde, hasta]);

  const total = tipo === 'ingresos' ? a.ingresos : tipo === 'egresos' ? a.egresosCuentas : a.totalPorCobrar;
  const sinCuenta = egresos.filter((e) => !e.medio);

  return (
    <HojaModal titulo={info.titulo} subtitulo={info.sub} icono={info.icono} onClose={onClose} ancho="sm:max-w-2xl">
      <div className="space-y-4 p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-5">
        {/* Rango de fechas */}
        <div>
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {RANGOS.map(([id, t]) => (
              <button key={id} type="button" onClick={() => setRango(id)} className={`chip shrink-0 ${rango === id ? 'bg-lavanda-500 text-white' : 'bg-white text-tinta-500 ring-1 ring-tinta-100'}`}>{t}</button>
            ))}
          </div>
          {rango === 'rango' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="block"><span className="etiqueta">Desde</span><input type="date" value={fechas.desde} onChange={(e) => setFechas((f) => ({ ...f, desde: e.target.value }))} className="campo py-2" /></label>
              <label className="block"><span className="etiqueta">Hasta</span><input type="date" value={fechas.hasta} onChange={(e) => setFechas((f) => ({ ...f, hasta: e.target.value }))} className="campo py-2" /></label>
            </div>
          )}
        </div>

        {/* Total */}
        <div className="rounded-3xl bg-galaxia p-4 text-white">
          <p className="text-xs font-bold uppercase tracking-widest text-lavanda-200">Total</p>
          <p className="font-display text-3xl font-bold">{pesos(total)}</p>
          <p className="text-xs text-lavanda-100/80">
            {tipo === 'ingresos' && `${a.ventas.length} ventas cobradas${a.totalDomicilios ? ` · domicilios aparte: ${pesos(a.totalDomicilios)}` : ''}`}
            {tipo === 'egresos' && `Compras ${pesos(egresos.filter((e) => e.clase === 'Compra' && e.medio).reduce((s, e) => s + e.valor, 0))} · Gastos ${pesos(egresos.filter((e) => e.clase === 'Gasto' && e.medio).reduce((s, e) => s + e.valor, 0))}`}
            {tipo === 'porcobrar' && `${a.porCobrar.length} pedidos${rango !== 'todo' ? ' creados en estas fechas' : ''}`}
          </p>
        </div>

        {/* Por cuenta (ingresos y egresos) */}
        {tipo !== 'porcobrar' && (
          <div className="flex flex-wrap gap-1.5">
            {a.cuentas.filter((c) => (tipo === 'ingresos' ? c.ingresos : c.egresos) > 0).map((c) => <Chip key={c.nombre} medio={c.nombre} valor={tipo === 'ingresos' ? c.ingresos : c.egresos} />)}
          </div>
        )}

        {/* Lista */}
        {tipo === 'ingresos' && (
          a.ventas.length ? (
            <ul className="divide-y divide-tinta-50 rounded-3xl border-2 border-tinta-50">
              {a.ventas.map((v) => (
                <li key={v.id} className="flex items-start gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-tinta"><span className="font-mono text-xs text-lavanda-500">{numeroDePedido(v.pedido)}</span> {v.cliente}{v.interno && <span className="ml-1 text-[10px] text-tinta-300">· interno</span>}</p>
                    <p className="text-[11px] text-tinta-300">{fechaCorta(v.fecha)}</p>
                    <div className="mt-1 flex flex-wrap gap-1">{v.pagos.map((p, i) => <Chip key={i} medio={p.medio} />)}</div>
                  </div>
                  <p className="shrink-0 font-mono text-sm font-bold text-tinta">{pesos(v.subtotal)}</p>
                </li>
              ))}
            </ul>
          ) : <Vacio />
        )}

        {tipo === 'egresos' && (
          egresos.length ? (
            <>
              <ul className="divide-y divide-tinta-50 rounded-3xl border-2 border-tinta-50">
                {egresos.map((e) => (
                  <li key={e.id} className={`flex items-start gap-3 p-3 ${e.medio ? '' : 'opacity-60'}`}>
                    <span className={`mt-0.5 shrink-0 rounded-lg px-1.5 py-0.5 text-[10px] font-extrabold ${e.clase === 'Compra' ? 'bg-cielo-100 text-cielo-400' : 'bg-durazno-100 text-durazno-500'}`}>{e.clase}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-tinta">{e.texto}</p>
                      <p className="truncate text-[11px] text-tinta-300">{fechaCorta(e.fecha)}{e.detalle ? ` · ${e.detalle}` : ''}</p>
                      <div className="mt-1">{e.medio ? <Chip medio={String(e.medio).toUpperCase()} /> : <span className="text-[11px] text-tinta-300">Sin cuenta: no sale del saldo</span>}</div>
                    </div>
                    <p className="shrink-0 font-mono text-sm font-bold text-tinta">{pesos(e.valor)}</p>
                  </li>
                ))}
              </ul>
              {sinCuenta.length > 0 && <p className="text-[11px] text-tinta-300">{sinCuenta.length} sin cuenta asignada ({pesos(sinCuenta.reduce((s, e) => s + e.valor, 0))}) no se suman al total porque no salieron de ninguna cuenta.</p>}
            </>
          ) : <Vacio />
        )}

        {tipo === 'porcobrar' && (
          a.porCobrar.length ? (
            <ul className="divide-y divide-tinta-50 rounded-3xl border-2 border-tinta-50">
              {[...a.porCobrar].sort((x, y) => (fechaMs(y.fechaCreacion) || fechaMs(y.fecha)) - (fechaMs(x.fechaCreacion) || fechaMs(x.fecha))).map((p) => {
                const est = infoEstado(p.estado);
                const wa = enlaceWhatsApp(p);
                return (
                  <li key={p.firebaseId} className="p-3">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-tinta"><span className="font-mono text-xs text-lavanda-500">{numeroDePedido(p)}</span> {p.nombre} {p.apellido}</p>
                        <p className="text-[11px] text-tinta-300">{fechaCorta(fechaMs(p.fechaCreacion) || fechaMs(p.fecha))}{p.tipoEntrega === 'nacional' ? ' · envío nacional' : ''}</p>
                        {String(p.estado).toLowerCase() === 'por_aprobar'
                          ? <span className="mt-1 inline-flex rounded-full bg-limon-200 px-2 py-0.5 text-[11px] font-bold text-tinta">🕒 Por aprobar</span>
                          : est && <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${est.clase}`}>{est.texto}</span>}
                      </div>
                      <p className="shrink-0 font-mono text-sm font-bold text-tinta">{pesos(subtotalPedido(p))}</p>
                    </div>
                    <div className="mt-2 flex gap-2">
                      {onIrAPedido && <button type="button" onClick={() => onIrAPedido(p)} className="btn-suave flex-1 py-1.5 text-xs"><ExternalLink className="h-3.5 w-3.5" /> Ver pedido</button>}
                      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn flex-1 bg-[#25D366] py-1.5 text-xs text-white"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <Vacio texto="No hay pedidos por cobrar en estas fechas 🎉" />
        )}
      </div>
    </HojaModal>
  );
}

function Vacio({ texto = 'No hay movimientos en estas fechas.' }) {
  return <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-6 text-center text-sm text-tinta-400">{texto}</p>;
}

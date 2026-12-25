// Resumen del dropshipper: sus números en una sola vista, explicados en palabras sencillas.
import { useEffect, useMemo, useState } from 'react';
import { Wallet, Eye, ShoppingCart, ShoppingBag, TrendingUp, ChevronRight, Share2 } from 'lucide-react';
import { useAvisosSocio, textoEvento } from './AvisosSocio';
import { leerEventosDrop } from '../../lib/eventosDrop';
import { leerPagosDrop, gananciaPedido, grupoEstado, fechaDe, infoEstado } from '../../lib/socios';
import { numeroDePedido } from '../../lib/numeroPedido';
import { formatearPrecio } from '../../lib/tienda';

const DIA = 86_400_000;
const PERIODOS = [['hoy', 'Hoy'], ['7', '7 días'], ['30', '30 días'], ['todo', 'Todo']];
const inicioDe = (periodo) => {
  if (periodo === 'todo') return 0;
  if (periodo === 'hoy') { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  return Date.now() - Number(periodo) * DIA;
};

const GRUPOS = [
  { id: 'recibido', icono: '🆕', titulo: 'Nuevos', ayuda: 'Cosmos los está preparando', clase: 'bg-cielo-50 border-cielo-200' },
  { id: 'enviado', icono: '🚚', titulo: 'En camino', ayuda: 'Ya salieron hacia tu cliente', clase: 'bg-lavanda-50 border-lavanda-200' },
  { id: 'entregado', icono: '✅', titulo: 'Entregados', ayuda: 'Tu ganancia ya es tuya', clase: 'bg-menta-50 border-menta-200' },
  { id: 'cancelado', icono: '❌', titulo: 'Cancelados', ayuda: 'No generan ganancia', clase: 'bg-chicle-50 border-chicle-200' },
];
const grupoDe = (p) => { const g = grupoEstado(p.estado); return g === 'devuelto' ? 'cancelado' : g; };

function hace(ms) {
  const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (min < 1) return 'Ahora';
  if (min < 60) return `Hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.round(h / 24);
  return d < 7 ? `Hace ${d} ${d === 1 ? 'día' : 'días'}` : new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}

function Numero({ icono: Icono, tono, valor, titulo, ayuda }) {
  return (
    <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
      <span className={`grid h-10 w-10 place-items-center rounded-2xl ${tono}`}><Icono className="h-5 w-5" /></span>
      <p className="mt-2 font-display text-2xl font-bold leading-none text-tinta">{valor}</p>
      <p className="mt-1 text-sm font-bold text-tinta-600">{titulo}</p>
      <p className="text-[11px] leading-snug text-tinta-300">{ayuda}</p>
    </div>
  );
}

export default function ResumenDrop({ uid, perfil, precios, bono = 0, onIr, onCompartir }) {
  const { pedidos: todos } = useAvisosSocio();
  const [eventos, setEventos] = useState(null);
  const [pagos, setPagos] = useState([]);
  const [periodo, setPeriodo] = useState('7');
  const [grupoVer, setGrupoVer] = useState(null);

  useEffect(() => {
    leerEventosDrop(uid, 500).then(setEventos).catch(() => setEventos([]));
    leerPagosDrop(uid).then(setPagos).catch(() => {});
  }, [uid]);

  const pedidos = useMemo(() => (todos || []).filter((p) => p._rol === 'dropshipping')
    .map((p) => ({ ...p, _g: gananciaPedido(p, precios, bono).monto, _ms: fechaDe(p) })), [todos, precios, bono]);

  const desde = inicioDe(periodo);
  const enPeriodo = pedidos.filter((p) => p._ms >= desde);
  const evPeriodo = (eventos || []).filter((e) => e.ms >= desde);
  const visitas = evPeriodo.filter((e) => e.tipo === 'visita').length;
  const carritos = new Set(evPeriodo.filter((e) => e.tipo === 'carrito').map((e) => e.sesion || e.id)).size;
  const validos = enPeriodo.filter((p) => grupoDe(p) !== 'cancelado');
  const vendido = validos.reduce((s, p) => s + (Number(p.precio) || 0), 0);
  const gananciaPeriodo = validos.reduce((s, p) => s + p._g, 0);

  // Dinero (siempre total, no depende del período)
  const ganado = pedidos.filter((p) => grupoDe(p) === 'entregado').reduce((s, p) => s + p._g, 0);
  const porCobrar = pedidos.filter((p) => ['recibido', 'enviado'].includes(grupoDe(p))).reduce((s, p) => s + p._g, 0);
  const recibido = pagos.reduce((s, x) => s + (Number(x.monto) || 0), 0);
  const disponible = Math.max(0, ganado - recibido);

  const conteo = Object.fromEntries(GRUPOS.map((g) => [g.id, enPeriodo.filter((p) => grupoDe(p) === g.id).length]));

  // Ganancia de los últimos 7 días, día por día
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i));
    const ini = d.getTime(); const fin = ini + DIA;
    const del = pedidos.filter((p) => p._ms >= ini && p._ms < fin && grupoDe(p) !== 'cancelado');
    return { etiqueta: d.toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', ''), monto: del.reduce((s, p) => s + p._g, 0), n: del.length, hoy: i === 6 };
  }), [pedidos]);
  const maxDia = Math.max(1, ...dias.map((d) => d.monto));

  const top = useMemo(() => {
    const m = new Map();
    validos.forEach((p) => (p.productos || []).forEach((it) => {
      if (typeof it === 'string') return;
      const n = it.name || it.nombre || 'Producto';
      m.set(n, (m.get(n) || 0) + (Number(it.quantity) || 1));
    }));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [validos]);

  const actividad = useMemo(() => [
    ...(eventos || []).slice(0, 15).map((e) => ({ id: `e${e.id}`, ms: e.ms, ...textoEvento(e) })),
    ...pedidos.slice(0, 10).map((p) => ({ id: `p${p.firebaseId}`, ms: p._ms, icono: '🛍️', titulo: `Pedido ${numeroDePedido(p)} · ${infoEstado(p.estado).texto}`, texto: `${p.nombre || 'Cliente'} · ${formatearPrecio(p.precio)} · tu ganancia ${formatearPrecio(p._g)}` })),
  ].sort((a, b) => b.ms - a.ms).slice(0, 10), [eventos, pedidos]);

  const nombre = perfil?.nombre ? perfil.nombre.charAt(0) + perfil.nombre.slice(1).toLowerCase() : '';
  const tasa = visitas ? Math.round((validos.length / visitas) * 100) : 0;
  const listaGrupo = grupoVer ? enPeriodo.filter((p) => grupoDe(p) === grupoVer) : [];

  return (
    <div className="space-y-4">
      {/* Saludo y período */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-display text-2xl font-bold text-tinta">Hola{nombre ? `, ${nombre}` : ''} 👋</p>
          <p className="text-sm text-tinta-500">Así va tu tienda</p>
        </div>
        <div className="flex rounded-2xl border-2 border-tinta-50 bg-white p-1">
          {PERIODOS.map(([id, t]) => (
            <button key={id} onClick={() => setPeriodo(id)} className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${periodo === id ? 'bg-lavanda-500 text-white' : 'text-tinta-500'}`}>{t}</button>
          ))}
        </div>
      </div>

      {/* Tu dinero */}
      <div className="bg-galaxia rounded-3xl border-2 border-tinta p-5 text-white shadow-sticker">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lavanda-200"><Wallet className="h-4 w-4" /> Listo para retirar</p>
        <p className="mt-1 font-display text-4xl font-bold">{formatearPrecio(disponible)}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-[11px] text-white/70">⏳ Por cobrar</p><p className="font-display text-lg font-bold">{formatearPrecio(porCobrar)}</p><p className="text-[10px] text-white/60">De pedidos que aún no se entregan</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-[11px] text-white/70">✅ Ya te pagamos</p><p className="font-display text-lg font-bold">{formatearPrecio(recibido)}</p><p className="text-[10px] text-white/60">Total consignado a tu cuenta</p></div>
        </div>
        <button onClick={() => onIr('billetera')} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-tinta bg-limon-300 px-4 py-2.5 font-display text-sm font-bold text-tinta shadow-sticker">
          Ir a mi billetera <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Números del período */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero icono={Eye} tono="bg-cielo-100 text-cielo-400" valor={eventos === null ? '…' : visitas} titulo="Visitas" ayuda="Veces que abrieron tu link" />
        <Numero icono={ShoppingCart} tono="bg-limon-100 text-durazno-500" valor={eventos === null ? '…' : carritos} titulo="Carritos" ayuda="Clientes que agregaron algo" />
        <Numero icono={ShoppingBag} tono="bg-lavanda-100 text-lavanda-600" valor={validos.length} titulo="Ventas" ayuda={`Vendiste ${formatearPrecio(vendido)}`} />
        <Numero icono={TrendingUp} tono="bg-menta-100 text-menta-600" valor={formatearPrecio(gananciaPeriodo)} titulo="Ganancia" ayuda="Lo que te queda de esas ventas" />
      </div>

      {/* Embudo en palabras */}
      {visitas > 0 && (
        <div className="rounded-3xl border-2 border-lavanda-100 bg-lavanda-50 p-4 text-sm text-tinta-600">
          <p className="font-display font-bold text-tinta">💡 ¿Cómo te fue?</p>
          <p className="mt-1">De <strong>{visitas}</strong> {visitas === 1 ? 'persona que entró' : 'personas que entraron'} a tu tienda, <strong>{carritos}</strong> {carritos === 1 ? 'agregó' : 'agregaron'} algo al carrito y <strong>{validos.length}</strong> {validos.length === 1 ? 'compró' : 'compraron'}{tasa ? ` (${tasa}% de las visitas)` : ''}.</p>
          {validos.length === 0 && <p className="mt-1 text-xs text-tinta-500">Tip: comparte tu link en tus estados y grupos con una foto del producto y su precio 📸</p>}
        </div>
      )}

      {/* Pedidos por estado */}
      <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
        <p className="font-display font-bold text-tinta">📦 Pedidos de tus clientes</p>
        <p className="mb-3 text-xs text-tinta-400">Toca uno para ver los pedidos</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {GRUPOS.map((g) => (
            <button key={g.id} onClick={() => setGrupoVer(grupoVer === g.id ? null : g.id)}
              className={`rounded-2xl border-2 p-3 text-left transition ${g.clase} ${grupoVer === g.id ? 'ring-2 ring-lavanda-400' : ''}`}>
              <p className="flex items-center justify-between"><span className="text-xl">{g.icono}</span><span className="font-display text-2xl font-bold text-tinta">{conteo[g.id]}</span></p>
              <p className="mt-1 text-sm font-bold text-tinta">{g.titulo}</p>
              <p className="text-[11px] leading-snug text-tinta-500">{g.ayuda}</p>
            </button>
          ))}
        </div>
        {grupoVer && (
          <ul className="mt-3 divide-y divide-tinta-50">
            {listaGrupo.length === 0 && <li className="py-4 text-center text-sm text-tinta-300">No hay pedidos aquí en este período.</li>}
            {listaGrupo.map((p) => (
              <li key={p.firebaseId} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-tinta">{numeroDePedido(p)} · {p.nombre || 'Cliente'}</p>
                  <p className="truncate text-xs text-tinta-400">{new Date(p._ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · {(p.productos || []).length} producto{(p.productos || []).length === 1 ? '' : 's'} · {formatearPrecio(p.precio)}</p>
                </div>
                <span className="shrink-0 rounded-xl bg-menta-50 px-2 py-1 text-xs font-bold text-menta-600">+{formatearPrecio(p._g)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Ganancia de la semana */}
      <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
        <p className="font-display font-bold text-tinta">📈 Tu ganancia de los últimos 7 días</p>
        <div className="mt-4 flex h-36 items-end gap-2">
          {dias.map((d) => (
            <div key={d.etiqueta + d.hoy} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-tinta-500">{d.monto ? `$${Math.round(d.monto / 1000)}k` : ''}</span>
              <div className={`w-full rounded-t-xl transition-all ${d.hoy ? 'bg-chicle-400' : 'bg-lavanda-300'}`} style={{ height: `${Math.max(4, (d.monto / maxDia) * 100)}px` }} title={`${d.n} ventas`} />
              <span className={`text-[11px] font-bold capitalize ${d.hoy ? 'text-chicle-600' : 'text-tinta-400'}`}>{d.hoy ? 'Hoy' : d.etiqueta}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Lo más vendido */}
        <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
          <p className="mb-2 font-display font-bold text-tinta">🏆 Lo que más vendes</p>
          {top.length === 0 ? <p className="py-4 text-center text-sm text-tinta-300">Aquí verás tus productos estrella.</p> : (
            <ol className="space-y-2">
              {top.map(([n, c], i) => (
                <li key={n} className="flex items-center gap-2 text-sm"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-limon-100 font-bold">{['🥇', '🥈', '🥉', '4', '5'][i]}</span><span className="min-w-0 flex-1 truncate font-semibold text-tinta">{n}</span><span className="shrink-0 font-bold text-tinta-500">{c} und.</span></li>
              ))}
            </ol>
          )}
        </div>

        {/* Actividad reciente */}
        <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
          <p className="mb-2 font-display font-bold text-tinta">🔔 Lo último en tu tienda</p>
          {actividad.length === 0 ? (
            <div className="py-4 text-center">
              <p className="text-sm text-tinta-300">Todavía no hay movimientos.</p>
              {onCompartir && <button onClick={onCompartir} className="btn-primario mt-3 text-sm"><Share2 className="h-4 w-4" /> Compartir mi tienda</button>}
            </div>
          ) : (
            <ul className="space-y-2">
              {actividad.map((a) => (
                <li key={a.id} className="flex gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lavanda-100 text-base">{a.icono}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-tinta">{a.titulo}</p>
                    <p className="truncate text-xs text-tinta-500">{a.texto}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-tinta-300">{hace(a.ms)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

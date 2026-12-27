// Resumen del panel mayorista: lo que va por recibir, cuánto ha comprado y ahorrado,
// sus pedidos por estado, lo que más compra (con "volver a pedir") y lo último que pasó.
import { useMemo, useState } from 'react';
import { Package, ShoppingBag, PiggyBank, Boxes, ChevronRight, RotateCcw } from 'lucide-react';
import { useAvisosSocio } from './AvisosSocio';
import { grupoEstado, fechaDe, infoEstado } from '../../lib/socios';
import { numeroDePedido } from '../../lib/numeroPedido';
import { formatearPrecio, precioProducto } from '../../lib/tienda';

const DIA = 86_400_000;
const PERIODOS = [['30', '30 días'], ['90', '3 meses'], ['365', 'Año'], ['todo', 'Todo']];
const inicioDe = (periodo) => (periodo === 'todo' ? 0 : Date.now() - Number(periodo) * DIA);

const GRUPOS = [
  { id: 'recibido', icono: '🆕', titulo: 'Recibidos', ayuda: 'Cosmos está alistando tu pedido', clase: 'bg-cielo-50 border-cielo-200' },
  { id: 'enviado', icono: '🚚', titulo: 'En camino', ayuda: 'Ya salió hacia ti', clase: 'bg-lavanda-50 border-lavanda-200' },
  { id: 'entregado', icono: '✅', titulo: 'Entregados', ayuda: 'Ya los tienes en tu negocio', clase: 'bg-menta-50 border-menta-200' },
  { id: 'cancelado', icono: '❌', titulo: 'Cancelados', ayuda: 'No se cobraron', clase: 'bg-chicle-50 border-chicle-200' },
];
const grupoDe = (p) => { const g = grupoEstado(p.estado); return g === 'devuelto' ? 'cancelado' : g; };
const lineasDe = (p) => (p.productos || []).filter((l) => l && typeof l === 'object');
const unidadesPedido = (p) => lineasDe(p).reduce((s, l) => s + (Number(l.quantity) || 1), 0);

function hace(ms) {
  const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (min < 60) return min < 1 ? 'Ahora' : `Hace ${min} min`;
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

/**
 * @param productos catálogo mayorista (con precioSocio) para calcular el ahorro y volver a pedir
 * @param onIr(vista) cambia de pestaña · onRepetir(pedido) pasa los productos del pedido al carrito
 */
export default function ResumenMayorista({ perfil, productos = [], minimo = 200000, enCarrito = 0, onIr, onRepetir }) {
  const { pedidos: todos } = useAvisosSocio();
  const [periodo, setPeriodo] = useState('90');
  const [grupoVer, setGrupoVer] = useState(null);

  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const pedidos = useMemo(() => (todos || []).filter((p) => p._rol === 'mayorista').map((p) => ({ ...p, _ms: fechaDe(p) })).sort((a, b) => b._ms - a._ms), [todos]);

  // Lo que ahorró frente al precio de la tienda web
  const ahorroDe = (p) => lineasDe(p).reduce((s, l) => {
    const id = l.tipo === 'combo' ? `combo-${l.comboId}` : l.inventarioId;
    const prod = porId.get(id);
    if (!prod) return s;
    return s + Math.max(0, precioProducto(prod).precio - (Number(l.price) || 0)) * (Number(l.quantity) || 1);
  }, 0);

  const desde = inicioDe(periodo);
  const validos = pedidos.filter((p) => p._ms >= desde && grupoDe(p) !== 'cancelado');
  const comprado = validos.reduce((s, p) => s + (Number(p.precio) || 0), 0);
  const ahorro = validos.reduce((s, p) => s + ahorroDe(p), 0);
  const unidades = validos.reduce((s, p) => s + unidadesPedido(p), 0);
  const conteo = Object.fromEntries(GRUPOS.map((g) => [g.id, pedidos.filter((p) => p._ms >= desde && grupoDe(p) === g.id).length]));
  const porRecibir = pedidos.filter((p) => ['recibido', 'enviado'].includes(grupoDe(p)));
  const listaGrupo = grupoVer ? pedidos.filter((p) => p._ms >= desde && grupoDe(p) === grupoVer) : [];

  // Compras de los últimos 6 meses
  const meses = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - (5 - i));
    const ini = d.getTime(); const f = new Date(d); f.setMonth(f.getMonth() + 1);
    const del = pedidos.filter((p) => p._ms >= ini && p._ms < f.getTime() && grupoDe(p) !== 'cancelado');
    return { etiqueta: d.toLocaleDateString('es-CO', { month: 'short' }).replace('.', ''), monto: del.reduce((s, p) => s + (Number(p.precio) || 0), 0), n: del.length, actual: i === 5 };
  }), [pedidos]);
  const maxMes = Math.max(1, ...meses.map((m) => m.monto));

  const top = useMemo(() => {
    const m = new Map();
    validos.forEach((p) => lineasDe(p).forEach((l) => {
      const n = l.name || l.nombre || 'Producto';
      m.set(n, (m.get(n) || 0) + (Number(l.quantity) || 1));
    }));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [validos]);

  const nombre = perfil?.nombre ? perfil.nombre.charAt(0) + perfil.nombre.slice(1).toLowerCase() : '';
  const ultimo = pedidos.find((p) => grupoDe(p) !== 'cancelado');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-display text-2xl font-bold text-tinta">Hola{nombre ? `, ${nombre}` : ''} 👋</p>
          <p className="text-sm text-tinta-500">Así van tus compras al por mayor</p>
        </div>
        <div className="flex rounded-2xl border-2 border-tinta-50 bg-white p-1">
          {PERIODOS.map(([id, t]) => (
            <button key={id} onClick={() => setPeriodo(id)} className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${periodo === id ? 'bg-lavanda-500 text-white' : 'text-tinta-500'}`}>{t}</button>
          ))}
        </div>
      </div>

      {/* Por recibir + pedido en curso */}
      <div className="bg-galaxia rounded-3xl border-2 border-tinta p-5 text-white shadow-sticker">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lavanda-200"><Package className="h-4 w-4" /> Por recibir</p>
        <p className="mt-1 font-display text-4xl font-bold">{porRecibir.length} {porRecibir.length === 1 ? 'pedido' : 'pedidos'}</p>
        <p className="text-sm text-white/70">{porRecibir.length ? `Por ${formatearPrecio(porRecibir.reduce((s, p) => s + (Number(p.precio) || 0), 0))} · ${porRecibir.filter((p) => grupoDe(p) === 'enviado').length} ya en camino` : 'No tienes pedidos pendientes'}</p>
        <div className="mt-4 rounded-2xl bg-white/10 p-3">
          <p className="text-[11px] text-white/70">🛒 Tu próximo pedido</p>
          <p className="font-display text-lg font-bold">{formatearPrecio(enCarrito)} <span className="text-xs font-normal text-white/60">de {formatearPrecio(minimo)} mínimo</span></p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gradient-to-r from-limon-300 to-chicle-300" style={{ width: `${Math.min(100, (enCarrito / minimo) * 100)}%` }} /></div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={() => onIr('catalogo')} className="inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-tinta bg-limon-300 px-3 py-2.5 font-display text-sm font-bold text-tinta shadow-sticker">{enCarrito ? 'Seguir pidiendo' : 'Hacer pedido'} <ChevronRight className="h-4 w-4" /></button>
          <button onClick={() => onIr('pedidos')} className="inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-white/30 px-3 py-2.5 text-sm font-bold">Mis pedidos</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero icono={ShoppingBag} tono="bg-lavanda-100 text-lavanda-600" valor={validos.length} titulo="Pedidos" ayuda="Hechos en este período" />
        <Numero icono={Package} tono="bg-cielo-100 text-cielo-400" valor={formatearPrecio(comprado)} titulo="Comprado" ayuda="Total de esos pedidos" />
        <Numero icono={PiggyBank} tono="bg-menta-100 text-menta-600" valor={formatearPrecio(ahorro)} titulo="Ahorraste" ayuda="Frente al precio de la tienda" />
        <Numero icono={Boxes} tono="bg-limon-100 text-durazno-500" valor={unidades} titulo="Unidades" ayuda="Productos que compraste" />
      </div>

      {ahorro > 0 && (
        <div className="rounded-3xl border-2 border-menta-100 bg-menta-50 p-4 text-sm text-tinta-600">
          <p className="font-display font-bold text-tinta">💡 Tu precio mayorista</p>
          <p className="mt-1">Si hubieras comprado esto en la tienda habrías pagado <strong>{formatearPrecio(comprado + ahorro)}</strong>. Con tu precio pagaste <strong>{formatearPrecio(comprado)}</strong>: ese ahorro es tu margen para revender.</p>
        </div>
      )}

      {/* Pedidos por estado */}
      <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
        <p className="font-display font-bold text-tinta">📦 Tus pedidos</p>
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
                  <p className="truncate text-sm font-bold text-tinta">{numeroDePedido(p)}</p>
                  <p className="truncate text-xs text-tinta-400">{new Date(p._ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · {unidadesPedido(p)} unidades · {formatearPrecio(p.precio)}</p>
                </div>
                {grupoDe(p) !== 'cancelado' && <button onClick={() => onRepetir(p)} className="shrink-0 rounded-xl bg-lavanda-50 px-2.5 py-1.5 text-xs font-bold text-lavanda-600"><RotateCcw className="mr-1 inline h-3 w-3" />Repetir</button>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Compras por mes */}
      <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
        <p className="font-display font-bold text-tinta">📈 Tus compras de los últimos 6 meses</p>
        <div className="mt-4 flex h-36 items-end gap-2">
          {meses.map((m) => (
            <div key={m.etiqueta} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-tinta-500">{m.monto ? `$${Math.round(m.monto / 1000)}k` : ''}</span>
              <div className={`w-full rounded-t-xl ${m.actual ? 'bg-chicle-400' : 'bg-lavanda-300'}`} style={{ height: `${Math.max(4, (m.monto / maxMes) * 100)}px` }} title={`${m.n} pedidos`} />
              <span className={`text-[11px] font-bold capitalize ${m.actual ? 'text-chicle-600' : 'text-tinta-400'}`}>{m.etiqueta}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
          <p className="mb-2 font-display font-bold text-tinta">🏆 Lo que más compras</p>
          {top.length === 0 ? <p className="py-4 text-center text-sm text-tinta-300">Aquí verás tus productos favoritos.</p> : (
            <ol className="space-y-2">
              {top.map(([n, c], i) => (
                <li key={n} className="flex items-center gap-2 text-sm"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-limon-100 font-bold">{['🥇', '🥈', '🥉', '4', '5'][i]}</span><span className="min-w-0 flex-1 truncate font-semibold text-tinta">{n}</span><span className="shrink-0 font-bold text-tinta-500">{c} und.</span></li>
              ))}
            </ol>
          )}
          {ultimo && (
            <button onClick={() => onRepetir(ultimo)} className="btn-suave mt-3 w-full text-sm"><RotateCcw className="h-4 w-4" /> Volver a pedir lo mismo que en {numeroDePedido(ultimo)}</button>
          )}
        </div>

        <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
          <p className="mb-2 font-display font-bold text-tinta">🔔 Lo último</p>
          {pedidos.length === 0 ? (
            <div className="py-4 text-center">
              <p className="text-sm text-tinta-300">Aún no has hecho pedidos mayoristas.</p>
              <button onClick={() => onIr('catalogo')} className="btn-primario mt-3 text-sm">Ver catálogo mayorista</button>
            </div>
          ) : (
            <ul className="space-y-2">
              {pedidos.slice(0, 8).map((p) => (
                <li key={p.firebaseId} className="flex gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lavanda-100 text-base">{GRUPOS.find((g) => g.id === grupoDe(p))?.icono || '📦'}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-tinta">Pedido {numeroDePedido(p)} · {infoEstado(p.estado).texto}</p>
                    <p className="truncate text-xs text-tinta-500">{unidadesPedido(p)} unidades · {formatearPrecio(p.precio)}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-tinta-300">{hace(p._ms)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

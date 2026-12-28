// Simulador de combos: arma un combo personalizado con productos del inventario y mira al instante
// costo, precio normal, descuento, precio final, ganancia, margen y cuántos alcanzan con el stock.
// Sirve para cotizar rápido por WhatsApp y, si el cliente acepta, guardarlo como combo.
import { useEffect, useMemo, useState } from 'react';
import { Calculator, Search, Plus, Minus, Trash2, X, Copy, MessageCircle, Gift, Package, Sparkles, AlertTriangle, RotateCcw } from 'lucide-react';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';
import { precioProducto, coloresDe, estaActivo } from '../../lib/tienda';
import { notificar, confirmar } from '../../components/ui/Notificaciones';

const CLAVE = 'cosmos_simulador_combos_v1';
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0);
const pesos = (v) => `$${Math.round(num(v)).toLocaleString('es-CO')}`;
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const stockDe = (p, color) => {
  if (color) return num(coloresDe(p).find((c) => c.nombre === color)?.udisponibles);
  return num(p?.udisponibles ?? p?.stock);
};
const INICIAL = { lineas: [], extras: [], cantidadCombos: 1, modo: 'descuento', descuento: 10, precioManual: '', cliente: '', nombre: '' };
const leer = () => { try { return { ...INICIAL, ...(JSON.parse(localStorage.getItem(CLAVE) || 'null') || {}) }; } catch { return INICIAL; } };

function Contador({ valor, onCambiar, max }) {
  return (
    <div className="flex items-center rounded-xl border-2 border-tinta-100 bg-white">
      <button type="button" onClick={() => onCambiar(Math.max(1, valor - 1))} className="grid h-8 w-8 place-items-center hover:bg-tinta-50" aria-label="Menos"><Minus className="h-3.5 w-3.5" /></button>
      <input value={valor} onChange={(e) => onCambiar(Math.max(1, parseInt(e.target.value.replace(/\D/g, ''), 10) || 1))} inputMode="numeric" className={`w-9 bg-transparent text-center text-sm font-black ${max !== undefined && valor > max ? 'text-rose-500' : 'text-tinta'}`} aria-label="Cantidad" />
      <button type="button" onClick={() => onCambiar(valor + 1)} className="grid h-8 w-8 place-items-center hover:bg-tinta-50" aria-label="Más"><Plus className="h-3.5 w-3.5" /></button>
    </div>
  );
}

/** Lista de todo el inventario para elegir productos. */
function Selector({ inventario, esAdmin, onElegir, enCombo }) {
  const [q, setQ] = useState('');
  const [categoria, setCategoria] = useState('');
  const [soloStock, setSoloStock] = useState(true);
  const categorias = useMemo(() => [...new Set(inventario.map((p) => p.categoria).filter(Boolean))].sort(), [inventario]);
  const busca = normalizar(q.trim());
  const lista = useMemo(() => inventario
    .filter((p) => (!soloStock || stockDe(p) > 0) && (!categoria || p.categoria === categoria))
    .filter((p) => !busca || normalizar(`${p.nombre} ${p.codigo} ${p.categoria}`).includes(busca))
    .sort((a, b) => (stockDe(b) > 0) - (stockDe(a) > 0) || String(a.nombre).localeCompare(String(b.nombre))), [inventario, soloStock, categoria, busca]);
  return (
    <div className="flex min-h-0 flex-col rounded-3xl border-2 border-tinta-50 bg-white">
      <div className="space-y-2 border-b border-tinta-50 p-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto, código o categoría…" className="campo rounded-full py-2.5 pl-10 pr-10 text-sm" />
          {q && <button type="button" onClick={() => setQ('')} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-tinta-300 hover:bg-tinta-50" aria-label="Borrar búsqueda"><X className="h-4 w-4" /></button>}
        </label>
        <div className="scroll-suave -mx-1 flex gap-1.5 overflow-x-auto px-1">
          <button onClick={() => setSoloStock((v) => !v)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${soloStock ? 'bg-menta-500 text-white' : 'bg-tinta-50 text-tinta-500'}`}>{soloStock ? '✓ Con existencia' : 'Todos'}</button>
          <button onClick={() => setCategoria('')} className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${!categoria ? 'bg-tinta text-white' : 'bg-tinta-50 text-tinta-500'}`}>Todas</button>
          {categorias.map((c) => <button key={c} onClick={() => setCategoria(c === categoria ? '' : c)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold capitalize ${categoria === c ? 'bg-lavanda-500 text-white' : 'bg-tinta-50 text-tinta-500'}`}>{c.toLowerCase()}</button>)}
        </div>
        <p className="text-[11px] text-tinta-300">{lista.length} productos</p>
      </div>
      <ul className="scroll-suave max-h-[28rem] min-h-0 flex-1 divide-y divide-tinta-50 overflow-y-auto lg:max-h-none">
        {lista.map((p) => {
          const stock = stockDe(p);
          const { precio, precioAntes } = precioProducto(p);
          const veces = enCombo(p.id);
          return (
            <li key={p.id}>
              <button type="button" onClick={() => onElegir(p)} className="flex w-full items-center gap-3 p-2.5 text-left transition hover:bg-lavanda-50">
                <img src={optimizarImg(p.img || IMAGEN_POR_DEFECTO, 80)} alt="" loading="lazy" className={`h-11 w-11 shrink-0 rounded-xl object-cover ${stock ? '' : 'grayscale opacity-50'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-tinta">{p.nombre}</span>
                  <span className="block truncate text-[11px] text-tinta-400">
                    <span className="font-mono text-lavanda-500">{p.codigo || 'Sin código'}</span> · <span className={stock ? 'text-menta-600' : 'text-rose-500'}>{stock} und.</span>
                    {' · '}{precioAntes ? <><s>{pesos(precioAntes)}</s> </> : ''}<strong className="text-tinta-600">{pesos(precio)}</strong>
                    {esAdmin && <> · costo {pesos(p.costo)}</>}
                    {coloresDe(p).length > 0 && ` · ${coloresDe(p).length} colores`}
                    {!estaActivo(p) && ' · oculto en tienda'}
                  </span>
                </span>
                {veces > 0 && <span className="shrink-0 rounded-full bg-lavanda-100 px-2 py-0.5 text-[11px] font-black text-lavanda-600">×{veces}</span>}
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-lavanda-500 text-white"><Plus className="h-4 w-4" /></span>
              </button>
            </li>
          );
        })}
        {lista.length === 0 && <li className="p-8 text-center text-sm text-tinta-300">No hay productos con ese filtro.</li>}
      </ul>
    </div>
  );
}

export default function SimuladorCombos({ inventario = [], esAdmin = false, onGuardarCombo }) {
  const [s, setS] = useState(leer);
  useEffect(() => { try { localStorage.setItem(CLAVE, JSON.stringify(s)); } catch { /* sin espacio */ } }, [s]);
  const cambiar = (campo, valor) => setS((x) => ({ ...x, [campo]: valor }));
  const porId = useMemo(() => new Map(inventario.map((p) => [p.id, p])), [inventario]);

  // Líneas con todos sus datos calculados
  const lineas = s.lineas.map((l) => {
    const p = porId.get(l.id);
    if (!p) return { ...l, perdido: true };
    const { precio, precioAntes } = precioProducto(p);
    const costo = num(p.costo);
    const stock = stockDe(p, l.color);
    return { ...l, p, precio, precioAntes, costo, stock, subCosto: costo * l.cantidad, subPrecio: precio * l.cantidad, alcanza: Math.floor(stock / l.cantidad) };
  });
  const validas = lineas.filter((l) => !l.perdido);
  const extras = s.extras.map((e) => ({ ...e, costo: num(e.costo), precio: num(e.precio) }));

  const unidades = validas.reduce((t, l) => t + l.cantidad, 0);
  const costoProductos = validas.reduce((t, l) => t + l.subCosto, 0);
  const costoExtras = extras.reduce((t, e) => t + e.costo, 0);
  const costo = costoProductos + costoExtras;
  const precioNormal = validas.reduce((t, l) => t + l.subPrecio, 0) + extras.reduce((t, e) => t + e.precio, 0);
  const precioFinal = s.modo === 'manual' ? num(s.precioManual) : Math.round((precioNormal * (1 - num(s.descuento) / 100)) / 100) * 100;
  const ganancia = precioFinal - costo;
  const margen = precioFinal > 0 ? (ganancia / precioFinal) * 100 : 0;
  const ahorroCliente = Math.max(0, precioNormal - precioFinal);
  const descuentoReal = precioNormal > 0 ? (ahorroCliente / precioNormal) * 100 : 0;
  const alcanzan = validas.length ? Math.min(...validas.map((l) => l.alcanza)) : 0;
  const n = Math.max(1, num(s.cantidadCombos));
  const faltantes = validas.filter((l) => l.cantidad * n > l.stock);
  const sugeridos = [30, 40, 50].map((m) => ({ m, precio: costo > 0 ? Math.ceil(costo / (1 - m / 100) / 500) * 500 : 0 }));

  const agregar = (p) => {
    const colores = coloresDe(p).filter((c) => num(c.udisponibles) > 0);
    const color = colores[0]?.nombre || coloresDe(p)[0]?.nombre || '';
    setS((x) => {
      const i = x.lineas.findIndex((l) => l.id === p.id && (l.color || '') === color);
      if (i >= 0) return { ...x, lineas: x.lineas.map((l, j) => (j === i ? { ...l, cantidad: l.cantidad + 1 } : l)) };
      return { ...x, lineas: [...x.lineas, { clave: `${p.id}-${Date.now()}`, id: p.id, color, cantidad: 1 }] };
    });
    if (stockDe(p) <= 0) notificar.aviso(`${p.nombre} no tiene unidades en este momento.`);
  };
  const cambiarLinea = (clave, cambios) => setS((x) => ({ ...x, lineas: x.lineas.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)) }));
  const quitarLinea = (clave) => setS((x) => ({ ...x, lineas: x.lineas.filter((l) => l.clave !== clave) }));
  const enCombo = (id) => s.lineas.filter((l) => l.id === id).reduce((t, l) => t + l.cantidad, 0);
  const agregarExtra = (concepto = '') => setS((x) => ({ ...x, extras: [...x.extras, { clave: String(Date.now()), concepto, costo: '', precio: '' }] }));
  const cambiarExtra = (clave, campo, valor) => setS((x) => ({ ...x, extras: x.extras.map((e) => (e.clave === clave ? { ...e, [campo]: valor } : e)) }));
  const limpiar = async () => {
    if (s.lineas.length && !(await confirmar({ titulo: '¿Empezar una cotización nueva?', mensaje: 'Se borran los productos y extras del simulador.', textoConfirmar: 'Sí, empezar de cero' }))) return;
    setS(INICIAL);
  };

  // Texto para el cliente (sin costos ni ganancias)
  const textoCotizacion = () => {
    const titulo = s.nombre.trim() || 'Combo personalizado';
    const filas = validas.map((l) => `• ${l.cantidad} × ${l.p.nombre}${l.color ? ` (${l.color})` : ''}`);
    const filasExtra = extras.filter((e) => e.concepto.trim()).map((e) => `• ${e.concepto.trim()}`);
    return [
      `✨ *Cosmos Cute* · cotización${s.cliente.trim() ? ` para ${s.cliente.trim()}` : ''}`,
      '',
      `🎁 *${titulo}*`,
      ...filas, ...filasExtra,
      '',
      ahorroCliente > 0 ? `Precio normal: ~${pesos(precioNormal)}~` : null,
      `💜 *Precio del combo: ${pesos(precioFinal)}*${ahorroCliente > 0 ? ` (ahorras ${pesos(ahorroCliente)})` : ''}`,
      n > 1 ? `🛍️ ${n} combos: *${pesos(precioFinal * n)}*` : null,
      '',
      'Sujeto a disponibilidad. ¿Te lo apartamos? 🪐',
    ].filter((x) => x !== null).join('\n');
  };
  const copiar = async () => {
    if (!validas.length) return notificar.aviso('Agrega productos al combo primero.');
    try { await navigator.clipboard.writeText(textoCotizacion()); notificar.exito('Cotización copiada. Pégala en el chat del cliente 💬'); } catch { notificar.error('No se pudo copiar. Mantén presionado el texto para copiarlo.'); }
  };
  const whatsapp = () => {
    if (!validas.length) return notificar.aviso('Agrega productos al combo primero.');
    window.open(`https://wa.me/?text=${encodeURIComponent(textoCotizacion())}`, '_blank', 'noopener');
  };
  const guardarCombo = () => {
    if (!validas.length) return notificar.aviso('Agrega productos al combo primero.');
    if (validas.some((l) => l.color)) notificar.info('Los combos descuentan sin elegir color: al despacharse se toma del color con más unidades.');
    const productos = [];
    validas.forEach((l) => {
      const ya = productos.find((x) => x.id === l.id);
      if (ya) ya.cantidad += l.cantidad; else productos.push({ id: l.id, nombre: l.p.nombre, codigo: l.p.codigo || '', cantidad: l.cantidad });
    });
    onGuardarCombo?.({ nombre: (s.nombre || '').toUpperCase(), precio: precioFinal, descripcion: extras.filter((e) => e.concepto.trim()).map((e) => e.concepto.trim()).join(', '), productos });
  };

  return (
    <div className="scroll-suave flex flex-1 flex-col overflow-y-auto bg-white">
      <div className="relative shrink-0 overflow-hidden bg-galaxia px-4 pb-4 pt-5 text-white sm:px-6">
        <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lavanda-400/30 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-lavanda-200"><Sparkles className="h-3.5 w-3.5" /> Cosmos Cute · cotizaciones</p>
            <h2 className="mt-1 flex items-center gap-2 font-display text-2xl font-bold"><Calculator className="h-6 w-6" /> Simulador de combos</h2>
            <p className="text-sm text-lavanda-100/80">Arma un combo personalizado y dale el precio al cliente en segundos.</p>
          </div>
          <button onClick={limpiar} className="inline-flex items-center gap-1.5 rounded-2xl bg-white/15 px-3 py-2 text-sm font-bold hover:bg-white/25"><RotateCcw className="h-4 w-4" /> Nueva cotización</button>
        </div>
      </div>

      <div className="grid gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Productos del inventario */}
        <div className="lg:sticky lg:top-0 lg:flex lg:max-h-[calc(100vh-14rem)] lg:flex-col">
          <p className="mb-2 flex items-center gap-2 font-display font-bold text-tinta"><Package className="h-5 w-5 text-lavanda-500" /> Productos en inventario</p>
          <Selector inventario={inventario} esAdmin={esAdmin} onElegir={agregar} enCombo={enCombo} />
        </div>

        {/* Combo */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="etiqueta">Nombre del combo</span><input value={s.nombre} onChange={(e) => cambiar('nombre', e.target.value)} placeholder="Ej. Kit regreso a clases" className="campo" /></label>
            <label className="block"><span className="etiqueta">Cliente (opcional)</span><input value={s.cliente} onChange={(e) => cambiar('cliente', e.target.value)} placeholder="Ej. Laura" className="campo" /></label>
          </div>

          <div className="rounded-3xl border-2 border-tinta-50">
            <div className="flex items-center justify-between border-b border-tinta-50 px-4 py-3">
              <p className="font-display font-bold text-tinta">🎁 Tu combo</p>
              <p className="text-xs font-bold text-tinta-400">{validas.length} productos · {unidades} unidades</p>
            </div>
            {lineas.length === 0 ? (
              <p className="p-8 text-center text-sm text-tinta-300">Toca los productos de la lista para agregarlos al combo.</p>
            ) : (
              <ul className="divide-y divide-tinta-50">
                {lineas.map((l) => (l.perdido ? (
                  <li key={l.clave} className="flex items-center gap-2 p-3 text-sm text-rose-500"><AlertTriangle className="h-4 w-4" /> Un producto ya no existe en el inventario <button onClick={() => quitarLinea(l.clave)} className="ml-auto font-bold underline">Quitar</button></li>
                ) : (
                  <li key={l.clave} className="p-3">
                    <div className="flex gap-3">
                      <img src={optimizarImg(coloresDe(l.p).find((c) => c.nombre === l.color)?.img || l.p.img || IMAGEN_POR_DEFECTO, 120)} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-tinta">{l.p.nombre}</p>
                          <button onClick={() => quitarLinea(l.clave)} className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-tinta-300 hover:bg-rose-50 hover:text-rose-500" aria-label={`Quitar ${l.p.nombre}`}><Trash2 className="h-4 w-4" /></button>
                        </div>
                        <p className="text-[11px] text-tinta-400"><span className="font-mono text-lavanda-500">{l.p.codigo || 'Sin código'}</span> · {l.p.categoria} · <span className={l.cantidad > l.stock ? 'font-bold text-rose-500' : 'text-menta-600'}>{l.stock} en existencia{l.color ? ` (${l.color})` : ''}</span></p>
                        {coloresDe(l.p).length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {coloresDe(l.p).map((c) => (
                              <button key={c.nombre} type="button" onClick={() => cambiarLinea(l.clave, { color: c.nombre })} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${l.color === c.nombre ? 'border-tinta bg-lavanda-50 text-tinta' : 'border-tinta-100 text-tinta-500'} ${num(c.udisponibles) ? '' : 'opacity-40'}`}>
                                <span className="h-2.5 w-2.5 rounded-full border border-tinta/20" style={{ background: c.hex || '#c4b5fd' }} />{c.nombre} {num(c.udisponibles)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-[4.25rem]">
                      <Contador valor={l.cantidad} onCambiar={(v) => cambiarLinea(l.clave, { cantidad: v })} max={l.stock} />
                      <span className="text-xs text-tinta-500">× {l.precioAntes ? <s className="text-tinta-300">{pesos(l.precioAntes)}</s> : null} <strong className="text-tinta">{pesos(l.precio)}</strong></span>
                      <span className="ml-auto text-right">
                        <span className="block font-display text-base font-bold text-tinta">{pesos(l.subPrecio)}</span>
                        {esAdmin && <span className="block text-[11px] text-tinta-400">costo {pesos(l.subCosto)} · gana {pesos(l.subPrecio - l.subCosto)}</span>}
                      </span>
                    </div>
                  </li>
                )))}
              </ul>
            )}
            {/* Extras: empaque, decoración, personalización… */}
            <div className="border-t border-tinta-50 p-3">
              {extras.map((e) => (
                <div key={e.clave} className="mb-2 flex items-center gap-1.5">
                  <input value={e.concepto} onChange={(ev) => cambiarExtra(e.clave, 'concepto', ev.target.value)} placeholder="Ej. Caja y moño" className="campo min-w-0 flex-1 py-2 text-sm" aria-label="Extra" />
                  {esAdmin && <input value={s.extras.find((x) => x.clave === e.clave).costo} onChange={(ev) => cambiarExtra(e.clave, 'costo', ev.target.value)} inputMode="numeric" placeholder="Costo" className="campo w-20 px-2 py-2 text-sm" aria-label="Costo del extra" />}
                  <input value={s.extras.find((x) => x.clave === e.clave).precio} onChange={(ev) => cambiarExtra(e.clave, 'precio', ev.target.value)} inputMode="numeric" placeholder="Cobrar" className="campo w-20 px-2 py-2 text-sm" aria-label="Precio del extra" />
                  <button onClick={() => setS((x) => ({ ...x, extras: x.extras.filter((y) => y.clave !== e.clave) }))} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-tinta-300 hover:text-rose-500" aria-label="Quitar extra"><X className="h-4 w-4" /></button>
                </div>
              ))}
              <div className="flex flex-wrap gap-1.5">
                {['Caja de regalo', 'Bolsa y moño', 'Tarjeta personalizada', 'Otro extra'].map((t) => (
                  <button key={t} onClick={() => agregarExtra(t === 'Otro extra' ? '' : t)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-lavanda-300 px-2.5 py-1 text-xs font-bold text-lavanda-600"><Plus className="h-3 w-3" /> {t}</button>
                ))}
              </div>
            </div>
          </div>

          {/* Precio */}
          <div className="rounded-3xl border-2 border-lavanda-100 bg-lavanda-50/50 p-4">
            <div className="mb-3 flex rounded-2xl bg-white p-1">
              {[['descuento', 'Con descuento %'], ['manual', 'Precio a mano']].map(([id, t]) => (
                <button key={id} onClick={() => cambiar('modo', id)} className={`flex-1 rounded-xl py-2 text-sm font-bold ${s.modo === id ? 'bg-lavanda-500 text-white' : 'text-tinta-500'}`}>{t}</button>
              ))}
            </div>
            {s.modo === 'descuento' ? (
              <div>
                <div className="flex items-center justify-between"><span className="etiqueta mb-0">Descuento al cliente</span><strong className="font-display text-xl text-lavanda-600">{num(s.descuento)}%</strong></div>
                <input type="range" min="0" max="50" step="1" value={num(s.descuento)} onChange={(e) => cambiar('descuento', Number(e.target.value))} className="mt-1 w-full accent-lavanda-500" aria-label="Descuento" />
                <div className="mt-1 flex flex-wrap gap-1.5">{[0, 5, 10, 15, 20, 25].map((d) => <button key={d} onClick={() => cambiar('descuento', d)} className={`rounded-full px-2.5 py-1 text-xs font-bold ${num(s.descuento) === d ? 'bg-tinta text-white' : 'bg-white text-tinta-500'}`}>{d}%</button>)}</div>
              </div>
            ) : (
              <label className="block"><span className="etiqueta">Precio del combo</span><input value={s.precioManual} onChange={(e) => cambiar('precioManual', e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Ej. 45000" className="campo text-lg font-bold" /></label>
            )}
            {esAdmin && costo > 0 && (
              <div className="mt-3">
                <p className="mb-1 text-[11px] font-bold uppercase text-tinta-400">Precio sugerido según el margen que quieras</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {sugeridos.map((x) => (
                    <button key={x.m} onClick={() => setS((y) => ({ ...y, modo: 'manual', precioManual: String(x.precio) }))} className="rounded-2xl bg-white p-2 text-center shadow-sm hover:ring-2 hover:ring-lavanda-300">
                      <span className="block text-[11px] font-bold text-tinta-400">Ganar {x.m}%</span><span className="font-display font-bold text-tinta">{pesos(x.precio)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label className="mt-3 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-tinta">¿Cuántos combos quiere el cliente?</span>
              <Contador valor={n} onCambiar={(v) => cambiar('cantidadCombos', v)} />
            </label>
          </div>

          {/* Totales */}
          <div className="rounded-3xl border-2 border-tinta bg-white p-4 shadow-sticker">
            <dl className="space-y-1.5 text-sm">
              {esAdmin && <div className="flex justify-between"><dt className="text-tinta-500">Costo de los productos</dt><dd className="font-bold">{pesos(costoProductos)}</dd></div>}
              {esAdmin && costoExtras > 0 && <div className="flex justify-between"><dt className="text-tinta-500">Costo de los extras</dt><dd className="font-bold">{pesos(costoExtras)}</dd></div>}
              {esAdmin && <div className="flex justify-between border-b border-tinta-50 pb-1.5"><dt className="font-bold text-tinta">Costo total</dt><dd className="font-bold">{pesos(costo)}</dd></div>}
              <div className="flex justify-between"><dt className="text-tinta-500">Precio normal (por separado)</dt><dd className="font-bold">{pesos(precioNormal)}</dd></div>
              <div className="flex justify-between"><dt className="text-tinta-500">Descuento para el cliente</dt><dd className="font-bold text-menta-600">− {pesos(ahorroCliente)} ({descuentoReal.toFixed(0)}%)</dd></div>
            </dl>
            <div className="mt-3 flex items-end justify-between gap-3 rounded-2xl bg-lavanda-50 p-3">
              <div><p className="text-[11px] font-bold uppercase text-lavanda-600">Precio del combo</p><p className="font-display text-3xl font-bold text-tinta">{pesos(precioFinal)}</p></div>
              {n > 1 && <div className="text-right"><p className="text-[11px] font-bold uppercase text-tinta-400">{n} combos</p><p className="font-display text-xl font-bold text-tinta">{pesos(precioFinal * n)}</p></div>}
            </div>
            {esAdmin && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className={`rounded-2xl p-3 ${ganancia < 0 ? 'bg-rose-50' : 'bg-menta-50'}`}><p className="text-[11px] font-bold uppercase text-tinta-400">Ganancia{n > 1 ? ' por combo' : ''}</p><p className={`font-display text-xl font-bold ${ganancia < 0 ? 'text-rose-500' : 'text-menta-600'}`}>{pesos(ganancia)}</p>{n > 1 && <p className="text-[11px] text-tinta-500">Total {pesos(ganancia * n)}</p>}</div>
                <div className={`rounded-2xl p-3 ${margen < 20 ? 'bg-limon-100' : 'bg-menta-50'}`}><p className="text-[11px] font-bold uppercase text-tinta-400">Margen</p><p className={`font-display text-xl font-bold ${margen < 0 ? 'text-rose-500' : margen < 20 ? 'text-durazno-500' : 'text-menta-600'}`}>{margen.toFixed(1)}%</p><p className="text-[11px] text-tinta-500">sobre el precio de venta</p></div>
              </div>
            )}
            {esAdmin && ganancia < 0 && precioFinal > 0 && <p className="mt-2 flex items-center gap-1.5 rounded-2xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-500"><AlertTriangle className="h-4 w-4" /> Con este precio vendes por debajo del costo.</p>}
            {validas.length > 0 && (
              <p className={`mt-2 rounded-2xl px-3 py-2 text-xs font-bold ${faltantes.length ? 'bg-durazno-50 text-durazno-500' : 'bg-cielo-50 text-cielo-400'}`}>
                {faltantes.length ? `⚠️ No alcanza para ${n} ${n === 1 ? 'combo' : 'combos'}: falta ${faltantes.map((l) => `${l.p.nombre}${l.color ? ` (${l.color})` : ''}`).join(', ')}.` : `📦 Con lo que hay en existencia alcanzan ${alcanzan} ${alcanzan === 1 ? 'combo' : 'combos'}.`}
              </p>
            )}
          </div>

          {/* Acciones */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button onClick={copiar} className="btn-primario py-3"><Copy className="h-4 w-4" /> Copiar cotización</button>
            <button onClick={whatsapp} className="btn bg-menta-500 py-3 text-white hover:bg-menta-600"><MessageCircle className="h-4 w-4" /> Enviar por WhatsApp</button>
            {esAdmin && onGuardarCombo && <button onClick={guardarCombo} className="btn-suave col-span-2 py-3 sm:col-span-1"><Gift className="h-4 w-4" /> Guardar como combo</button>}
          </div>
          {validas.length > 0 && (
            <details className="rounded-3xl border-2 border-tinta-50 p-3">
              <summary className="cursor-pointer text-sm font-bold text-tinta-500">Ver el mensaje que le llega al cliente</summary>
              <pre className="mt-2 whitespace-pre-wrap rounded-2xl bg-papel p-3 font-sans text-xs text-tinta-700">{textoCotizacion()}</pre>
              <p className="mt-1 text-[11px] text-tinta-300">El mensaje no incluye costos ni ganancias.</p>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}

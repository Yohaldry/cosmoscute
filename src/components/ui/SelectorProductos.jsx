import { useMemo, useState } from 'react';
import { Search, Plus, Minus, PackagePlus, Check } from 'lucide-react';
import HojaModal from './HojaModal';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pesos = (v) => `$${Math.round(num(v)).toLocaleString('es-CO')}`;
const stockDe = (p) => num(p?.udisponibles ?? p?.stock);
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Las cajitas viejas creadas como producto en COMBOS quedaron en 0: ya no se venden
const esComboViejo = (p) => /combo/i.test(p.categoria || '') && stockDe(p) <= 0;

/**
 * Modal con todos los productos del inventario en tarjetas (foto, nombre, precio y unidades).
 * Se buscan por nombre o código, se tocan para sumar unidades y "Agregar" los devuelve:
 * onAgregar([{ producto, cantidad }]).
 */
export default function SelectorProductos({ inventario = [], onAgregar, onClose, zIndex = 'z-[70]' }) {
  const [q, setQ] = useState('');
  const [elegidos, setElegidos] = useState({}); // { id: cantidad }

  const lista = useMemo(() => {
    const t = sinTildes(q).trim();
    return inventario
      .filter((p) => !esComboViejo(p) && (!t || sinTildes(`${p.nombre || p.name} ${p.codigo} ${p.categoria}`).includes(t)))
      .sort((a, b) => (stockDe(b) > 0) - (stockDe(a) > 0) || String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'));
  }, [q, inventario]);

  const cambiar = (id, delta) => setElegidos((e) => {
    const n = Math.max(0, (e[id] || 0) + delta);
    const resto = { ...e };
    delete resto[id];
    return n ? { ...resto, [id]: n } : resto;
  });
  const porId = useMemo(() => new Map(inventario.map((p) => [p.id, p])), [inventario]);
  const totalUnidades = Object.values(elegidos).reduce((s, n) => s + n, 0);
  const totalPesos = Object.entries(elegidos).reduce((s, [id, n]) => s + num(porId.get(id)?.precio ?? porId.get(id)?.price) * n, 0);

  const agregar = () => {
    const items = Object.entries(elegidos).map(([id, cantidad]) => ({ producto: porId.get(id), cantidad })).filter((x) => x.producto);
    if (items.length) onAgregar(items);
    onClose();
  };

  return (
    <HojaModal titulo="Agregar productos" subtitulo="Toca un producto para agregarlo" icono={PackagePlus} onClose={onClose} ancho="sm:max-w-3xl" zIndex={zIndex}
      pie={
        <button type="button" onClick={agregar} disabled={!totalUnidades} className="btn-primario w-full py-3 text-base disabled:opacity-40">
          <Check className="h-4 w-4" /> {totalUnidades ? `Agregar ${totalUnidades} ${totalUnidades === 1 ? 'unidad' : 'unidades'} · ${pesos(totalPesos)}` : 'Elige productos'}
        </button>
      }>
      <div className="sticky top-0 z-10 bg-white/95 px-4 pb-2 pt-3 backdrop-blur sm:px-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o código…" className="campo rounded-full py-2.5 pl-11 text-sm" />
        </div>
        <p className="mt-1.5 px-1 text-[11px] text-tinta-400">{lista.length} {lista.length === 1 ? 'producto' : 'productos'}</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 px-4 pb-4 sm:grid-cols-3 sm:px-5 lg:grid-cols-4">
        {lista.map((p) => {
          const n = elegidos[p.id] || 0;
          const stock = stockDe(p);
          return (
            <div key={p.id} className={`relative flex flex-col overflow-hidden rounded-3xl border-2 bg-white transition ${n ? 'border-lavanda-500 shadow-sticker-sm' : 'border-tinta-100'} ${stock <= 0 ? 'opacity-70' : ''}`}>
              <button type="button" onClick={() => cambiar(p.id, 1)} className="text-left" aria-label={`Agregar ${p.nombre || p.name}`}>
                <div className="relative aspect-square bg-lavanda-50">
                  <img src={optimizarImg(p.img || IMAGEN_POR_DEFECTO, 300)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {n > 0 && <span className="absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-lavanda-600 px-1.5 text-sm font-bold text-white shadow">{n}</span>}
                  <span className={`absolute bottom-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${stock > 0 ? 'bg-white/90 text-tinta-700' : 'bg-chicle-100 text-chicle-600'}`}>
                    {stock > 0 ? `${stock} disp.` : 'Agotado'}
                  </span>
                </div>
                <div className="p-2.5 pb-1.5">
                  <p className="line-clamp-2 text-xs font-bold leading-tight text-tinta">{p.nombre || p.name}</p>
                  {p.codigo && <p className="mt-0.5 font-mono text-[10px] text-tinta-300">{p.codigo}</p>}
                  <p className="mt-1 font-display text-sm font-bold text-lavanda-600">{pesos(p.precio ?? p.price)}</p>
                </div>
              </button>
              <div className="mt-auto flex items-center justify-between gap-1 px-2.5 pb-2.5">
                {n > 0 ? (
                  <>
                    <button type="button" onClick={() => cambiar(p.id, -1)} className="grid h-8 w-8 place-items-center rounded-full bg-lavanda-50 text-tinta" aria-label="Menos"><Minus className="h-3.5 w-3.5" /></button>
                    <span className="font-display font-bold text-tinta">{n}</span>
                    <button type="button" onClick={() => cambiar(p.id, 1)} className="grid h-8 w-8 place-items-center rounded-full bg-lavanda-600 text-white" aria-label="Más"><Plus className="h-3.5 w-3.5" /></button>
                  </>
                ) : (
                  <button type="button" onClick={() => cambiar(p.id, 1)} className="btn-suave w-full py-1.5 text-xs"><Plus className="h-3.5 w-3.5" /> Agregar</button>
                )}
              </div>
            </div>
          );
        })}
        {!lista.length && <p className="col-span-full py-10 text-center text-sm text-tinta-400">No hay productos con «{q}».</p>}
      </div>
    </HojaModal>
  );
}

import { useMemo, useState } from 'react';
import { Search, Plus, Gift } from 'lucide-react';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pesos = (v) => `$${Math.round(num(v)).toLocaleString('es-CO')}`;
const stockDe = (p) => num(p?.udisponibles ?? p?.stock);

/* ─────────────────────────── Buscador de productos del inventario ─────────────────────────── */
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Las cajitas viejas que se crearon como producto en la categoría COMBOS quedaron con 0 unidades:
// ya no se venden, así que no salen en la búsqueda (los combos de ahora vienen de la sección Combos).
const esComboViejo = (p) => /combo/i.test(p.categoria || '') && stockDe(p) <= 0;

/** Busca productos del inventario y, si se pasan `combos` y `onElegirCombo`, también los combos actuales. */
export default function BuscadorInventario({ inventario, onElegir, combos = [], onElegirCombo, placeholder = 'Buscar producto por nombre o código…' }) {
  const [q, setQ] = useState('');
  const resultados = useMemo(() => {
    const t = sinTildes(q).trim();
    if (!t) return [];
    const productos = inventario
      .filter((p) => !esComboViejo(p) && sinTildes(`${p.nombre} ${p.codigo} ${p.categoria}`).includes(t))
      .map((p) => ({ tipo: 'producto', p }));
    const deCombos = onElegirCombo
      ? combos.filter((c) => sinTildes(`${c.nombre} combo`).includes(t)).map((c) => ({ tipo: 'combo', p: c }))
      : [];
    return [...deCombos, ...productos].slice(0, 10);
  }, [q, inventario, combos, onElegirCombo]);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="campo rounded-full py-2.5 pl-11 text-sm" />
      {resultados.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-72 overflow-y-auto rounded-3xl border-2 border-tinta bg-white p-1.5 shadow-flotante">
          {resultados.map(({ tipo, p }) => (
            <li key={`${tipo}-${p.id}`}>
              <button type="button" onClick={() => { (tipo === 'combo' ? onElegirCombo : onElegir)(p); setQ(''); }} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-lavanda-50">
                {tipo === 'combo'
                  ? <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lavanda-100 text-lavanda-600"><Gift className="h-5 w-5" /></span>
                  : <img src={optimizarImg(p.img || IMAGEN_POR_DEFECTO, 80)} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-tinta">{p.nombre}</span>
                  {tipo === 'combo'
                    ? <span className="block truncate text-[11px] text-tinta-300"><span className="font-bold text-lavanda-500">🎁 Combo</span> · {(p.productos || []).length} productos · {pesos(p.precio)}</span>
                    : <span className="block text-[11px] text-tinta-300"><span className="font-mono text-lavanda-500">{p.codigo || 'Sin código'}</span> · Stock {stockDe(p)} · {pesos(p.precio)}</span>}
                </span>
                <Plus className="h-4 w-4 shrink-0 text-lavanda-500" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}


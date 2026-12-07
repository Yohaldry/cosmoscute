import { useMemo, useState } from 'react';
import { Search, Plus } from 'lucide-react';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pesos = (v) => `$${Math.round(num(v)).toLocaleString('es-CO')}`;
const stockDe = (p) => num(p?.udisponibles ?? p?.stock);

/* ─────────────────────────── Buscador de productos del inventario ─────────────────────────── */
export default function BuscadorInventario({ inventario, onElegir, placeholder = 'Buscar producto por nombre o código…' }) {
  const [q, setQ] = useState('');
  const resultados = useMemo(() => {
    const t = q.toLowerCase().trim();
    if (!t) return [];
    return inventario
      .filter((p) => `${p.nombre || ''} ${p.codigo || ''} ${p.categoria || ''}`.toLowerCase().includes(t))
      .slice(0, 8);
  }, [q, inventario]);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="campo rounded-full py-2.5 pl-11 text-sm" />
      {resultados.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-72 overflow-y-auto rounded-3xl border-2 border-tinta bg-white p-1.5 shadow-flotante">
          {resultados.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => { onElegir(p); setQ(''); }} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-lavanda-50">
                <img src={optimizarImg(p.img || IMAGEN_POR_DEFECTO, 80)} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-tinta">{p.nombre}</span>
                  <span className="block text-[11px] text-tinta-300"><span className="font-mono text-lavanda-500">{p.codigo || 'Sin código'}</span> · Stock {stockDe(p)} · {pesos(p.precio)}</span>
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


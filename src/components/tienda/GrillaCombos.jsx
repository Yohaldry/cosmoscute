import { Plus } from 'lucide-react';
import { useCart } from '../cartcontent/CartContext';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';
import { formatearPrecio, comboParaCarrito } from '../../lib/tienda';

function FotoCombo({ c }) {
  if (c.imagen || c.fotos.length <= 1) {
    return <img src={optimizarImg(c.imagen || c.fotos[0] || IMAGEN_POR_DEFECTO, 640)} alt={c.titulo} loading="lazy" decoding="async" className="h-full w-full object-cover" />;
  }
  const fotos = c.fotos.slice(0, 4);
  return (
    <div className={`grid h-full w-full gap-0.5 bg-tinta/10 ${fotos.length === 2 ? 'grid-cols-2' : 'grid-cols-2 grid-rows-2'}`}>
      {fotos.map((f, i) => (
        <img key={i} src={optimizarImg(f, 360)} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${fotos.length === 3 && i === 0 ? 'row-span-2' : ''}`} />
      ))}
    </div>
  );
}

/**
 * Tarjetas de los combos creados en el panel (Inventario › Combos).
 * `carrusel`: en el celular se deslizan de lado (página principal).
 */
export default function GrillaCombos({ combos, carrusel = false }) {
  const { addToCart } = useCart();
  return (
    <div className={carrusel ? 'no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3' : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'}>
      {combos.map((c, i) => {
        const agotado = c.disponibles <= 0;
        return (
          <article key={c.id} className={`relative flex ${carrusel ? 'w-[82%] shrink-0 snap-start sm:w-auto' : ''} flex-col overflow-hidden rounded-4xl border-2 border-tinta bg-white shadow-sticker animate-fade-up ${agotado ? 'opacity-70 grayscale' : ''}`} style={{ animationDelay: `${i * 70}ms` }}>
            <div className="relative aspect-[16/10] overflow-hidden bg-lavanda-100">
              <FotoCombo c={c} />
              {c.ahorro > 0 && !agotado && (
                <span className="absolute right-3 top-3 rotate-6 rounded-2xl border-2 border-tinta bg-limon-300 px-3 py-1.5 text-center font-display text-xs font-bold leading-tight text-tinta shadow-sticker-sm">
                  Ahorras<br /><span className="text-base">{c.ahorro}%</span>
                </span>
              )}
              {agotado && (
                <span className="absolute left-3 top-3 rounded-2xl border-2 border-tinta bg-white px-3 py-1 font-display text-xs font-bold text-tinta shadow-sticker-sm">Agotado</span>
              )}
              {!agotado && c.disponibles <= 3 && (
                <span className="absolute left-3 top-3 rounded-2xl border-2 border-tinta bg-chicle-300 px-3 py-1 font-display text-xs font-bold text-tinta shadow-sticker-sm">¡{c.disponibles === 1 ? 'Queda 1' : `Quedan ${c.disponibles}`}!</span>
              )}
            </div>
            <div className="flex flex-1 flex-col p-4">
              <h3 className="font-display text-lg font-semibold text-tinta">{c.titulo}</h3>
              {c.descripcion && <p className="mt-1 text-sm text-tinta-400">{c.descripcion}</p>}
              {c.incluidos.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {c.incluidos.slice(0, 6).map((p, j) => <li key={j} className="chip bg-papel-100 text-tinta-500">✓ {p}</li>)}
                  {c.incluidos.length > 6 && <li className="chip bg-papel-100 text-tinta-300">+{c.incluidos.length - 6} más</li>}
                </ul>
              )}
              <div className="mt-auto flex items-center justify-between pt-4">
                <span className="font-display text-2xl font-bold text-tinta">{formatearPrecio(c.precio)}</span>
                {agotado ? (
                  <span className="rounded-2xl bg-papel-100 px-3 py-2 text-sm font-bold text-tinta-400">Agotado</span>
                ) : (
                  <button onClick={() => addToCart(comboParaCarrito(c))} className="btn-primario">
                    <Plus className="h-4 w-4" /> Agregar
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

import { useState } from 'react';
import { Plus, Eye, Gift } from 'lucide-react';
import HojaModal from '../ui/HojaModal';
import FotoZoom from '../ui/FotoZoom';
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

/** Detalle del combo: foto grande con zoom y todo lo que trae, producto por producto. */
function DetalleCombo({ c, onClose, onAgregar }) {
  const agotado = c.disponibles <= 0;
  const detalle = c.detalle || [];
  const unidades = detalle.reduce((t, x) => t + x.cantidad, 0);
  return (
    <HojaModal titulo={c.titulo} subtitulo={`${detalle.length} productos · ${unidades} unidades`} icono={Gift} onClose={onClose} ancho="sm:max-w-2xl"
      pie={(
        <div className="flex items-center justify-between gap-3">
          <div>
            {c.precioNormal > c.precio && <p className="text-xs text-tinta-300">Por separado <s>{formatearPrecio(c.precioNormal)}</s></p>}
            <p className="font-display text-2xl font-bold text-tinta">{formatearPrecio(c.precio)}</p>
          </div>
          {agotado
            ? <span className="rounded-2xl bg-papel-100 px-4 py-2.5 text-sm font-bold text-tinta-400">Agotado</span>
            : <button onClick={() => { onAgregar(); onClose(); }} className="btn-primario px-5 py-3"><Plus className="h-4 w-4" /> Agregar combo</button>}
        </div>
      )}>
      <div className="space-y-4 p-4 sm:p-5">
        <div className="overflow-hidden rounded-3xl border-2 border-tinta/10 bg-lavanda-50">
          {c.imagen
            ? <FotoZoom src={optimizarImg(c.imagen, 1200)} alt={c.titulo} imgClassName="w-full object-contain" />
            : <div className="aspect-[16/10]"><FotoCombo c={c} /></div>}
        </div>
        {c.ahorro > 0 && !agotado && (
          <p className="rounded-2xl bg-limon-100 px-4 py-2.5 text-sm font-bold text-tinta">🎉 Ahorras {c.ahorro}% ({formatearPrecio(c.precioNormal - c.precio)}) frente a comprar todo por separado.</p>
        )}
        {c.descripcion && <p className="text-sm text-tinta-500">{c.descripcion}</p>}
        <div>
          <p className="mb-2 font-display font-bold text-tinta">🎁 Este combo trae</p>
          <ul className="divide-y divide-tinta-50 rounded-3xl border-2 border-tinta-50">
            {detalle.map((x, j) => (
              <li key={`${x.id}-${j}`} className="flex items-center gap-3 p-2.5">
                <img src={optimizarImg(x.img || IMAGEN_POR_DEFECTO, 160)} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
                <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-tinta">{x.nombre}</p>
                <span className="shrink-0 rounded-full bg-lavanda-100 px-2.5 py-1 text-sm font-black text-lavanda-600">×{x.cantidad}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </HojaModal>
  );
}

/**
 * Tarjetas de los combos creados en el panel (Inventario › Combos).
 * `carrusel`: en el celular se deslizan de lado (página principal).
 */
export default function GrillaCombos({ combos, carrusel = false }) {
  const { addToCart } = useCart();
  const [viendo, setViendo] = useState(null);
  return (
    <>
    {/* En el celular: 3 columnas compactas; en pantallas grandes, tarjetas completas */}
    <div className={`grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 ${carrusel ? 'pb-2' : ''}`}>
      {combos.map((c, i) => {
        const agotado = c.disponibles <= 0;
        return (
          <article key={c.id} className={`relative flex min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-tinta bg-white shadow-sticker-sm animate-fade-up sm:rounded-4xl sm:shadow-sticker ${agotado ? 'opacity-70 grayscale' : ''}`} style={{ animationDelay: `${i * 70}ms` }}>
            <button type="button" onClick={() => setViendo(c)} className="relative block aspect-square overflow-hidden bg-lavanda-100 text-left sm:aspect-[16/10]" aria-label={`Ver todo lo que trae ${c.titulo}`}>
              <FotoCombo c={c} />
              {c.ahorro > 0 && !agotado && (
                <span className="absolute right-1 top-1 rotate-6 rounded-lg border border-tinta bg-limon-300 px-1 py-0.5 text-center font-display text-[9px] font-bold leading-tight text-tinta sm:right-3 sm:top-3 sm:rounded-2xl sm:border-2 sm:px-3 sm:py-1.5 sm:text-xs sm:shadow-sticker-sm">
                  <span className="hidden sm:inline">Ahorras<br /></span><span className="sm:text-base">-{c.ahorro}%</span>
                </span>
              )}
              {agotado && (
                <span className="absolute left-1 top-1 rounded-lg border border-tinta bg-white px-1.5 py-0.5 font-display text-[9px] font-bold text-tinta sm:left-3 sm:top-3 sm:rounded-2xl sm:border-2 sm:px-3 sm:py-1 sm:text-xs sm:shadow-sticker-sm">Agotado</span>
              )}
              {!agotado && c.disponibles <= 3 && (
                <span className="absolute left-1 top-1 rounded-lg border border-tinta bg-chicle-300 px-1.5 py-0.5 font-display text-[9px] font-bold text-tinta sm:left-3 sm:top-3 sm:rounded-2xl sm:border-2 sm:px-3 sm:py-1 sm:text-xs sm:shadow-sticker-sm">¡{c.disponibles === 1 ? 'Queda 1' : `Quedan ${c.disponibles}`}!</span>
              )}
            </button>
            <div className="flex flex-1 flex-col p-2 sm:p-4">
              <h3 className="line-clamp-2 font-display text-[11px] font-semibold leading-tight text-tinta sm:line-clamp-none sm:text-lg">{c.titulo}</h3>
              {c.descripcion && <p className="mt-0.5 line-clamp-1 text-[10px] leading-tight text-tinta-400 sm:mt-1 sm:line-clamp-none sm:text-sm">{c.descripcion}</p>}
              {c.incluidos.length > 0 && (
                <ul className="mt-2 hidden flex-wrap gap-1.5 sm:flex">
                  {c.incluidos.slice(0, 6).map((p, j) => <li key={j} className="chip bg-papel-100 text-tinta-500">✓ {p}</li>)}
                  {c.incluidos.length > 6 && <li><button type="button" onClick={() => setViendo(c)} className="chip bg-lavanda-100 font-bold text-lavanda-600">+{c.incluidos.length - 6} más</button></li>}
                </ul>
              )}
              <button type="button" onClick={() => setViendo(c)} className="mt-1 inline-flex items-center gap-1 self-start text-[10px] font-bold text-lavanda-600 underline-offset-2 hover:underline sm:mt-3 sm:gap-1.5 sm:text-sm"><Eye className="h-3 w-3 sm:h-4 sm:w-4" /> <span className="sm:hidden">Ver qué trae</span><span className="hidden sm:inline">Ver todo lo que trae</span></button>
              <div className="mt-auto flex flex-col gap-1.5 pt-2 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:pt-4">
                <span className="font-display text-sm font-bold text-tinta sm:text-2xl">{formatearPrecio(c.precio)}</span>
                {agotado ? (
                  <span className="rounded-xl bg-papel-100 px-2 py-1 text-center text-[10px] font-bold text-tinta-400 sm:rounded-2xl sm:px-3 sm:py-2 sm:text-sm">Agotado</span>
                ) : (
                  <button onClick={() => addToCart(comboParaCarrito(c))} className="btn-primario gap-1 px-2 py-1.5 text-[11px] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm" aria-label={`Agregar ${c.titulo}`}>
                    <Plus className="h-3 w-3 sm:h-4 sm:w-4" /> Agregar
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
    {viendo && <DetalleCombo c={viendo} onClose={() => setViendo(null)} onAgregar={() => addToCart(comboParaCarrito(viendo))} />}
    </>
  );
}

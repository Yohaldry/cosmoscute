import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Check } from 'lucide-react';
import { useCart } from '../cartcontent/CartContext';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';
import { precioProducto, paraCarrito, formatearPrecio, esPromocion, TONOS, disponiblesDe, tieneColores } from '../../lib/tienda';
import { PuntosColores } from './SelectorColores';

export function EsqueletoProductos({ cantidad = 8 }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
      {Array.from({ length: cantidad }, (_, i) => (
        <div key={i} className="space-y-2.5 rounded-3xl border border-tinta-50 bg-white p-2.5">
          <div className="esqueleto aspect-square" />
          <div className="esqueleto h-3 w-3/4" />
          <div className="esqueleto h-4 w-1/3" />
        </div>
      ))}
    </div>
  );
}

/** Tarjeta de producto reutilizada en inicio, categorías y búsqueda. */
export default function TarjetaProducto({ producto, indice = 0 }) {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [agregado, setAgregado] = useState(false);
  const { precio, precioAntes, porcentaje } = precioProducto(producto);
  const tono = TONOS[indice % TONOS.length];
  const disponibles = disponiblesDe(producto);
  const agotado = disponibles <= 0;

  const agregar = (e) => {
    e.stopPropagation();
    if (agotado) return;
    // Con colores hay que elegir uno: se abre el detalle
    if (tieneColores(producto)) { abrir(); return; }
    addToCart(paraCarrito(producto));
    setAgregado(true);
    setTimeout(() => setAgregado(false), 1400);
  };

  const abrir = () => navigate(`/producto/${producto.id}`, { state: { producto } });

  return (
    <article
      onClick={abrir}
      onKeyDown={(e) => e.key === 'Enter' && abrir()}
      tabIndex={0}
      role="link"
      aria-label={agotado ? `${producto.nombre} (agotado)` : producto.nombre}
      className={`group relative flex cursor-pointer flex-col rounded-3xl border border-tinta-100 p-2 transition-all duration-300 animate-fade-up sm:p-2.5 ${agotado ? 'bg-tinta-50/60' : 'bg-white shadow-papel hover:-translate-y-1 hover:border-tinta hover:shadow-sticker focus-visible:-translate-y-1'}`}
      style={{ animationDelay: `${Math.min(indice, 12) * 40}ms` }}
    >
      <div className={`relative aspect-square overflow-hidden rounded-2xl ${tono.fondo}`}>
        <img
          src={optimizarImg(producto.img || IMAGEN_POR_DEFECTO, 420)}
          alt={producto.nombre || 'Producto'}
          loading="lazy"
          decoding="async"
          className={`h-full w-full object-cover transition-transform duration-500 ${agotado ? 'opacity-60 grayscale' : 'group-hover:scale-105'}`}
        />
        {agotado && (
          <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 -rotate-6 bg-tinta/85 py-1.5 text-center font-display text-sm font-bold uppercase tracking-widest text-white">Agotado</span>
        )}
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {!agotado && disponibles <= 3 && <span className="chip bg-durazno-400 text-white">{disponibles === 1 ? '¡Queda 1!' : `¡Quedan ${disponibles}!`}</span>}
          {porcentaje > 0 && <span className="chip rotate-[-4deg] border-2 border-tinta bg-limon-300 text-tinta shadow-sticker-sm">-{porcentaje}%</span>}
          {esPromocion(producto) && !porcentaje && <span className="chip bg-chicle-500 text-white">Promo</span>}
        </div>
      </div>

      <div className={`flex flex-1 flex-col px-1 pb-0.5 pt-2.5 ${agotado ? 'opacity-60' : ''}`}>
        <span className={`font-display text-[10px] font-semibold uppercase tracking-wider ${tono.texto}`}>{producto.categoria || 'Cosmos Cute'}</span>
        <h3 className="mt-0.5 line-clamp-2 text-[13px] font-bold leading-snug text-tinta sm:text-sm">{producto.nombre || 'Producto'}</h3>
        <PuntosColores producto={producto} className="mt-1" />
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="leading-none">
            {precioAntes && <span className="block text-[11px] font-semibold text-tinta-300 line-through">{formatearPrecio(precioAntes)}</span>}
            <span className="font-display text-base font-bold text-tinta sm:text-lg">{formatearPrecio(precio)}</span>
          </div>
          {agotado ? (
            <span className="shrink-0 rounded-xl bg-tinta-100 px-2 py-1.5 text-[11px] font-bold uppercase text-tinta-400">Agotado</span>
          ) : (
          <button
            onClick={agregar}
            aria-label={`Agregar ${producto.nombre} al carrito`}
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-tinta transition-all duration-200 active:scale-90 disabled:opacity-40 sm:h-10 sm:w-10 ${agregado ? 'bg-menta-300 text-tinta' : 'bg-lavanda-500 text-white hover:bg-lavanda-600'} shadow-sticker-sm`}
          >
            {agregado ? <Check className="h-4 w-4 animate-pop" /> : <Plus className="h-4 w-4" />}
          </button>
          )}
        </div>
      </div>
    </article>
  );
}

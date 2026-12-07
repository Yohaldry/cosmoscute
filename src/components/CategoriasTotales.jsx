import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Sparkles, ArrowRight, Flame } from 'lucide-react';
import { obtenerCategorias, leerCache } from '../firebaseTienda';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../lib/cloudinary';
import { TONOS, emojiCategoria } from '../lib/tienda';

const esPromo = (cat) => (cat.nombre || cat.idpersonalizado || '').toUpperCase().includes('PROMOCION');

export default function CategoriasTotales() {
  // Si las categorías ya se cargaron en esta sesión se pintan al instante
  const [cats, setCats] = useState(() => leerCache('categorias') || []);
  const [loading, setLoading] = useState(() => !leerCache('categorias'));
  const [busqueda, setBusqueda] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let activo = true;
    obtenerCategorias()
      .then((lista) => { if (activo) setCats(lista); })
      .catch((error) => console.error('Error cargando categorías de Firebase:', error))
      .finally(() => { if (activo) setLoading(false); });
    return () => { activo = false; };
  }, []);

  const filtradas = cats.filter((cat) => (cat.nombre || '').toLowerCase().includes(busqueda.toLowerCase().trim()));
  const promos = filtradas.filter(esPromo);
  const resto = filtradas.filter((c) => !esPromo(c));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12">
      {/* Encabezado */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="chip border border-lavanda-200 bg-lavanda-50 text-lavanda-600"><Sparkles className="h-3 w-3" /> Catálogo completo</span>
          <h1 className="mt-2 text-3xl font-bold text-tinta sm:text-5xl">Todas las <span className="text-lavanda-500">categorías</span> 🗂️</h1>
          <p className="mt-2 text-tinta-500">Encuentra justo lo que buscas, organizado como en tu cartuchera favorita.</p>
        </div>
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar categoría…" className="campo rounded-full pl-11" aria-label="Buscar categoría" />
        </div>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="esqueleto aspect-[4/5]" />)}
        </div>
      ) : filtradas.length === 0 ? (
        <div className="mt-10 rounded-4xl border-2 border-dashed border-tinta-100 bg-white p-10 text-center">
          <p className="text-4xl">🔍</p>
          <p className="mt-2 font-display text-lg font-semibold text-tinta">No encontramos “{busqueda}”</p>
          <p className="text-sm text-tinta-300">Prueba con otra palabra.</p>
        </div>
      ) : (
        <>
          {/* Póster de promociones */}
          {promos.map((cat) => (
            <button
              key={cat.id}
              onClick={() => navigate(`/categoria/${encodeURIComponent(cat.nombre || 'PROMOCIONES')}`)}
              className="group relative mt-8 flex w-full flex-col items-start gap-4 overflow-hidden rounded-4xl border-2 border-tinta bg-galaxia p-6 text-left text-white shadow-sticker transition hover:-translate-y-1 sm:flex-row sm:items-center sm:justify-between sm:p-8 animate-fade-up"
            >
              <span className="bg-puntos absolute inset-0 opacity-40 [filter:invert(1)]" aria-hidden="true" />
              <span className="absolute -right-6 -top-8 text-[120px] opacity-20 transition group-hover:rotate-12" aria-hidden="true">🏷️</span>
              <div className="relative">
                <span className="chip bg-white/20 text-white"><Flame className="h-3 w-3" /> Sección especial</span>
                <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{cat.nombre} ✨</h2>
                <p className="mt-1 max-w-lg text-white/85">Productos con precios especiales por tiempo limitado. ¡Corre antes de que se agoten! 💖</p>
              </div>
              <span className="btn relative shrink-0 border-2 border-tinta bg-white text-tinta shadow-sticker-sm">Ver descuentos <ArrowRight className="h-4 w-4" /></span>
            </button>
          ))}

          {/* Cuadrícula de categorías */}
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
            {resto.map((cat, i) => {
              const tono = TONOS[i % TONOS.length];
              return (
                <button
                  key={cat.id || i}
                  onClick={() => navigate(`/categoria/${encodeURIComponent(cat.nombre)}`)}
                  className="group relative rounded-4xl border-2 border-tinta bg-white p-2.5 text-left shadow-sticker-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-sticker animate-fade-up"
                  style={{ animationDelay: `${Math.min(i, 12) * 45}ms` }}
                >
                  <span className={`washi ${tono.washi} -top-3 left-1/2 -translate-x-1/2 ${i % 2 ? 'rotate-3' : '-rotate-3'}`} />
                  <div className={`aspect-square overflow-hidden rounded-3xl ${tono.fondo}`}>
                    <img src={optimizarImg(cat.image || IMAGEN_POR_DEFECTO, 400)} alt={cat.nombre} loading={i < 4 ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-1.5 pb-1 pt-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-semibold capitalize text-tinta sm:text-lg">{emojiCategoria(cat.nombre)} {(cat.nombre || '').toLowerCase()}</h3>
                      <p className="truncate text-xs text-tinta-300">{cat.subtitle || 'Colección exclusiva'}</p>
                    </div>
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tono.fondo} ${tono.texto} transition group-hover:translate-x-0.5`}><ArrowRight className="h-4 w-4" /></span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

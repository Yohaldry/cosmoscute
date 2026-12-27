// Selector de colores de un producto: bolita del color + nombre. Los colores agotados se ven
// tachados y no se pueden elegir. Se usa en la tienda, en la tienda del dropshipper y con mayoristas.
import { coloresDe, disponiblesColor } from '../../lib/tienda';

export const COLOR_POR_DEFECTO = '#c4b5fd';

/** Bolitas pequeñas con los colores del producto (para las tarjetas). */
export function PuntosColores({ producto, max = 5, className = '' }) {
  const colores = coloresDe(producto);
  if (!colores.length) return null;
  return (
    <span className={`flex items-center gap-1 ${className}`} title={colores.map((c) => c.nombre).join(', ')}>
      {colores.slice(0, max).map((c) => (
        <span key={c.nombre} className={`h-3 w-3 rounded-full border border-tinta/20 ${disponiblesColor(producto, c.nombre) ? '' : 'opacity-30'}`} style={{ background: c.hex || COLOR_POR_DEFECTO }} />
      ))}
      {colores.length > max && <span className="text-[10px] font-bold text-tinta-400">+{colores.length - max}</span>}
      <span className="sr-only">{colores.length} colores</span>
    </span>
  );
}

export default function SelectorColores({ producto, elegido, onElegir, mostrarUnidades = false }) {
  const colores = coloresDe(producto);
  if (!colores.length) return null;
  const actual = colores.find((c) => c.nombre === elegido);
  return (
    <div>
      <p className="mb-2 text-sm font-bold text-tinta">
        Color: <span className="font-extrabold text-lavanda-600">{actual ? actual.nombre : 'elige uno'}</span>
      </p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colores disponibles">
        {colores.map((c) => {
          const disp = disponiblesColor(producto, c.nombre);
          const activo = c.nombre === elegido;
          return (
            <button key={c.nombre} type="button" role="radio" aria-checked={activo} disabled={!disp} onClick={() => onElegir(c.nombre)}
              aria-label={`${c.nombre}${disp ? '' : ' (agotado)'}`}
              className={`flex items-center gap-2 rounded-2xl border-2 py-1.5 pl-1.5 pr-3 text-sm font-bold transition active:scale-95 ${activo ? 'border-tinta bg-lavanda-50 text-tinta shadow-sticker-sm' : 'border-tinta-100 bg-white text-tinta-600 hover:border-lavanda-300'} ${disp ? '' : 'cursor-not-allowed opacity-50'}`}>
              <span className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full border-2 border-white shadow ring-1 ring-tinta/10" style={{ background: c.hex || COLOR_POR_DEFECTO }}>
                {!disp && <span className="absolute left-1/2 top-1/2 h-0.5 w-9 -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-chicle-500" />}
              </span>
              <span className={disp ? '' : 'line-through'}>{c.nombre}</span>
              {!disp ? <span className="text-[10px] font-extrabold uppercase text-chicle-600">Agotado</span>
                : mostrarUnidades ? <span className="text-[11px] text-tinta-400">{disp}</span>
                : disp <= 3 ? <span className="text-[10px] font-extrabold text-durazno-500">¡{disp === 1 ? 'Queda 1' : `Quedan ${disp}`}!</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

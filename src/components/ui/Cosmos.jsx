// Elementos decorativos "cosmos cute": planetas con carita, estrellitas y cielos estrellados.
// Son SVG livianos (no descargan imágenes) y se ocultan a los lectores de pantalla.

/** Planeta con anillo y carita tierna. */
export function Planeta({ className = 'h-16 w-16', color = '#C2A9FF', anillo = '#FF9EC1', carita = true }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <ellipse cx="60" cy="66" rx="56" ry="15" fill="none" stroke={anillo} strokeWidth="7" opacity=".55" transform="rotate(-14 60 66)" />
      <circle cx="60" cy="60" r="34" fill={color} stroke="#3A2A4D" strokeWidth="3" />
      <circle cx="47" cy="46" r="6" fill="#fff" opacity=".45" />
      <circle cx="74" cy="74" r="4" fill="#3A2A4D" opacity=".12" />
      {carita && (
        <g>
          <circle cx="50" cy="61" r="3.2" fill="#3A2A4D" />
          <circle cx="70" cy="61" r="3.2" fill="#3A2A4D" />
          <path d="M55 68 Q60 73 65 68" fill="none" stroke="#3A2A4D" strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="44" cy="68" rx="4.5" ry="2.6" fill="#FF74A6" opacity=".5" />
          <ellipse cx="76" cy="68" rx="4.5" ry="2.6" fill="#FF74A6" opacity=".5" />
        </g>
      )}
      <path d="M8 74 Q60 100 112 58" fill="none" stroke={anillo} strokeWidth="7" strokeLinecap="round" transform="rotate(-6 60 66)" />
    </svg>
  );
}

/** Estrella de cuatro puntas (destello). */
export function Destello({ className = 'h-5 w-5', color = '#FFE066' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z" fill={color} />
    </svg>
  );
}

/** Estrellita de cinco puntas con carita. */
export function Estrellita({ className = 'h-8 w-8', color = '#FFE066' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M32 4 L40 22 L60 24 L45 37 L50 57 L32 47 L14 57 L19 37 L4 24 L24 22 Z" fill={color} stroke="#3A2A4D" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="26" cy="32" r="2.2" fill="#3A2A4D" />
      <circle cx="38" cy="32" r="2.2" fill="#3A2A4D" />
      <path d="M28.5 37 Q32 40 35.5 37" fill="none" stroke="#3A2A4D" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Luna creciente tierna. */
export function Luna({ className = 'h-10 w-10', color = '#FFEC94' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M40 6 A26 26 0 1 0 58 44 A21 21 0 1 1 40 6Z" fill={color} stroke="#3A2A4D" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="27" cy="36" r="2" fill="#3A2A4D" />
      <path d="M22 42 Q26 45 30 42" fill="none" stroke="#3A2A4D" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// Posiciones fijas (no aleatorias) para que el cielo se vea igual en cada visita.
const ESTRELLAS = [
  [6, 12, 10, 0], [18, 70, 7, 0.6], [27, 28, 12, 1.2], [38, 84, 8, 0.3], [47, 8, 9, 1.8],
  [58, 52, 6, 0.9], [66, 20, 11, 2.2], [74, 76, 8, 1.5], [83, 40, 10, 0.4], [92, 10, 7, 2.6],
  [12, 46, 6, 2], [52, 92, 9, 1.1], [88, 88, 6, 0.7], [34, 56, 5, 2.4], [96, 60, 8, 1.3],
];

/** Capa de estrellitas que titilan. Va dentro de un contenedor con position: relative. */
export function CieloEstrellado({ color = '#FFFFFF', cantidad = ESTRELLAS.length, className = '' }) {
  return (
    <span className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {ESTRELLAS.slice(0, cantidad).map(([x, y, t, d], i) => (
        <span key={i} className="absolute block animate-titilar" style={{ left: `${x}%`, top: `${y}%`, width: t, height: t, animationDelay: `${d}s` }}>
          <Destello className="h-full w-full" color={i % 4 === 0 ? '#FFE066' : color} />
        </span>
      ))}
    </span>
  );
}

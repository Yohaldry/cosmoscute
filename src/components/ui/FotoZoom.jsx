import { useEffect, useRef, useState } from 'react';
import { ZoomIn } from 'lucide-react';

/**
 * Foto que se puede acercar sola, sin mover la página:
 *  - Celular: pellizcar con dos dedos, arrastrar con un dedo cuando está acercada, doble toque para acercar/alejar.
 *  - Computador: doble clic o la rueda del mouse.
 * El zoom queda dentro del marco de la foto (la página nunca se agranda).
 */
const MAX = 4;

export default function FotoZoom({ src, alt = '', className = '', imgClassName = '', pista = true, children }) {
  const marco = useRef(null);
  const [vista, setVista] = useState({ s: 1, x: 0, y: 0 });
  const estado = useRef({ s: 1, x: 0, y: 0 });
  const gesto = useRef(null);
  const ultimoToque = useRef(0);

  // Al cambiar de foto vuelve a su tamaño normal
  useEffect(() => { estado.current = { s: 1, x: 0, y: 0 }; setVista(estado.current); }, [src]);

  const aplicar = (s, x, y) => {
    const el = marco.current; if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    s = Math.min(MAX, Math.max(1, s));
    // La foto siempre cubre el marco: no se puede arrastrar fuera de él
    x = Math.min(0, Math.max(w - w * s, x));
    y = Math.min(0, Math.max(h - h * s, y));
    if (s <= 1.01) { s = 1; x = 0; y = 0; }
    estado.current = { s, x, y };
    setVista(estado.current);
  };

  const punto = (t) => { const r = marco.current.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; };
  const acercarEn = (p, s) => {
    const { s: s0, x: x0, y: y0 } = estado.current;
    const ix = (p.x - x0) / s0, iy = (p.y - y0) / s0; // punto de la foto bajo el dedo
    aplicar(s, p.x - ix * s, p.y - iy * s);
  };

  useEffect(() => {
    const el = marco.current; if (!el) return undefined;
    const inicio = (e) => {
      if (e.touches.length === 2) {
        const a = punto(e.touches[0]), b = punto(e.touches[1]);
        gesto.current = { tipo: 'pinza', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ...estado.current };
        e.preventDefault();
      } else if (e.touches.length === 1) {
        const p = punto(e.touches[0]);
        const ahora = Date.now();
        if (ahora - ultimoToque.current < 280) {
          // Doble toque: acerca donde tocó, o vuelve al tamaño normal
          e.preventDefault();
          if (estado.current.s > 1) aplicar(1, 0, 0); else acercarEn(p, 2.5);
          ultimoToque.current = 0; gesto.current = null; return;
        }
        ultimoToque.current = ahora;
        gesto.current = estado.current.s > 1 ? { tipo: 'mover', p0: p, ...estado.current } : null;
      }
    };
    const mover = (e) => {
      const g = gesto.current; if (!g) return;
      if (g.tipo === 'pinza' && e.touches.length === 2) {
        e.preventDefault();
        const a = punto(e.touches[0]), b = punto(e.touches[1]);
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const s = Math.min(MAX, Math.max(1, g.s * (Math.hypot(a.x - b.x, a.y - b.y) / g.d0)));
        const ix = (g.m0.x - g.x) / g.s, iy = (g.m0.y - g.y) / g.s;
        aplicar(s, m.x - ix * s, m.y - iy * s);
      } else if (g.tipo === 'mover' && e.touches.length === 1) {
        e.preventDefault();
        const p = punto(e.touches[0]);
        aplicar(g.s, g.x + p.x - g.p0.x, g.y + p.y - g.p0.y);
      }
    };
    const fin = (e) => {
      if (e.touches.length === 0) gesto.current = null;
      else if (e.touches.length === 1 && estado.current.s > 1) gesto.current = { tipo: 'mover', p0: punto(e.touches[0]), ...estado.current };
    };
    const rueda = (e) => {
      if (!e.ctrlKey && estado.current.s === 1 && e.deltaY > 0) return; // deja bajar la página normal
      e.preventDefault();
      acercarEn(punto(e), estado.current.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    };
    el.addEventListener('touchstart', inicio, { passive: false });
    el.addEventListener('touchmove', mover, { passive: false });
    el.addEventListener('touchend', fin);
    el.addEventListener('touchcancel', fin);
    el.addEventListener('wheel', rueda, { passive: false });
    return () => {
      el.removeEventListener('touchstart', inicio);
      el.removeEventListener('touchmove', mover);
      el.removeEventListener('touchend', fin);
      el.removeEventListener('touchcancel', fin);
      el.removeEventListener('wheel', rueda);
    };
  }, []);

  const acercada = vista.s > 1;
  return (
    <div ref={marco} data-foto-zoom
      onDoubleClick={(e) => { if (estado.current.s > 1) aplicar(1, 0, 0); else acercarEn(punto(e), 2.5); }}
      className={`relative select-none overflow-hidden ${acercada ? 'cursor-grab' : 'cursor-zoom-in'} ${className}`}
      style={{ touchAction: acercada ? 'none' : 'pan-y' }}>
      <img src={src} alt={alt} draggable={false} decoding="async"
        className={`h-full w-full origin-top-left object-cover ${gesto.current ? '' : 'transition-transform duration-150'} ${imgClassName}`}
        style={{ transform: `translate3d(${vista.x}px, ${vista.y}px, 0) scale(${vista.s})` }} />
      {children}
      {pista && (
        <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-tinta shadow">
          <ZoomIn className="h-3.5 w-3.5" /> {acercada ? 'Doble toque para alejar' : 'Pellizca para acercar'}
        </span>
      )}
    </div>
  );
}

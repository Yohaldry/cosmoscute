import { useState, useRef, useLayoutEffect } from 'react';
import { MoreVertical } from 'lucide-react';

/**
 * Botón de tres puntitos que despliega un menú de acciones.
 * El menú se posiciona "fixed" junto al botón para que ninguna tabla con scroll lo recorte.
 * acciones: [{ texto, icono, onClick, tono?, peligro?, separador? }]
 */
export default function MenuPuntos({ acciones, etiqueta = 'Más acciones', className = '' }) {
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState(null);
  const boton = useRef(null);
  const menu = useRef(null);

  useLayoutEffect(() => {
    if (!abierto || !boton.current) return;
    const ubicar = () => {
      const r = boton.current.getBoundingClientRect();
      const alto = menu.current?.offsetHeight || 260;
      const ancho = 224;
      const abajo = r.bottom + 6 + alto < window.innerHeight;
      setPos({
        top: abajo ? r.bottom + 6 : Math.max(8, r.top - alto - 6),
        left: Math.min(Math.max(8, r.right - ancho), window.innerWidth - ancho - 8),
      });
    };
    ubicar();
    window.addEventListener('resize', ubicar);
    window.addEventListener('scroll', ubicar, true);
    return () => { window.removeEventListener('resize', ubicar); window.removeEventListener('scroll', ubicar, true); };
  }, [abierto]);

  return (
    <>
      <button
        ref={boton}
        type="button"
        onClick={(e) => { e.stopPropagation(); setAbierto((v) => !v); }}
        className={`grid h-9 w-9 place-items-center rounded-xl border-2 transition ${abierto ? 'border-lavanda-400 bg-lavanda-100 text-lavanda-600' : 'border-tinta-100 bg-white text-tinta-500 hover:border-lavanda-300 hover:text-lavanda-600'} ${className}`}
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {abierto && (
        <>
          <button type="button" className="fixed inset-0 z-[70] cursor-default" onClick={() => setAbierto(false)} aria-label="Cerrar menú" />
          <div
            ref={menu}
            role="menu"
            style={pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' }}
            className="fixed z-[71] w-56 overflow-hidden rounded-3xl border-2 border-tinta bg-white p-1.5 shadow-flotante animate-zoom-in"
          >
            {acciones.filter(Boolean).map((a, i) => a.separador ? (
              <div key={`s${i}`} className="my-1 h-px bg-tinta-50" />
            ) : (
              <button
                key={a.texto}
                type="button"
                role="menuitem"
                onClick={() => { setAbierto(false); a.onClick(); }}
                className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-bold transition ${a.peligro ? 'text-rose-500 hover:bg-rose-50' : 'text-tinta-700 hover:bg-lavanda-50'}`}
              >
                {a.icono && <span className={`grid h-7 w-7 place-items-center rounded-lg ${a.tono || (a.peligro ? 'bg-rose-50' : 'bg-lavanda-50 text-lavanda-600')}`}><a.icono className="h-4 w-4" /></span>}
                {a.texto}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

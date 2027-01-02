// Botón ⋮ de cada pedido: abre una hoja con todas las acciones, con entrada y salida suaves.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, X } from 'lucide-react';

const TONOS = {
  normal: 'bg-white hover:bg-lavanda-50 text-tinta border-tinta-100',
  destacado: 'bg-gradient-to-r from-rose-500 to-lavanda-500 text-white border-transparent shadow-brillo',
  exito: 'bg-gradient-to-r from-menta-500 to-menta-600 text-white border-transparent',
  peligro: 'bg-red-50 hover:bg-red-100 text-red-600 border-red-200',
  eliminar: 'bg-red-600 hover:bg-red-700 text-white border-transparent',
};

/**
 * opciones: [{ id, icono, texto, ayuda?, tono?, onClick?, href? }]
 * titulo / subtitulo: se muestran arriba de la hoja (número y cliente).
 */
export default function MenuPedido({ opciones, titulo, subtitulo, compacto = false }) {
  const [abierto, setAbierto] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const cerrar = () => {
    setSaliendo(true);
    setTimeout(() => { setAbierto(false); setSaliendo(false); }, 220);
  };

  useEffect(() => {
    if (!abierto) return undefined;
    const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [abierto]);

  const elegir = (op) => {
    cerrar();
    // Se espera a que la hoja se cierre para abrir la siguiente ventana sin saltos
    if (op.onClick) setTimeout(op.onClick, 230);
  };

  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); setAbierto(true); }}
        className={`${compacto ? 'h-7 w-7' : 'h-9 w-9'} grid shrink-0 place-items-center rounded-xl border border-lavanda-100 bg-lavanda-50 text-lavanda-600 shadow-2xs transition hover:bg-lavanda-100 active:scale-90`}
        aria-label="Opciones del pedido" title="Opciones del pedido">
        <MoreVertical className={compacto ? 'h-4 w-4' : 'h-5 w-5'} />
      </button>

      {abierto && createPortal(
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Opciones del pedido">
          <button type="button" onClick={cerrar} aria-label="Cerrar"
            className={`absolute inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-200 ${saliendo ? 'opacity-0' : 'animate-fade-in'}`} />
          <div className={`relative w-full max-w-sm rounded-t-4xl bg-white px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl transition-all duration-200 sm:rounded-4xl sm:pb-4
            ${saliendo ? 'translate-y-full opacity-0 sm:translate-y-0 sm:scale-95' : 'animate-slide-up sm:animate-zoom-in'}`}>
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-tinta-100 sm:hidden" />
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold text-lavanda-500">{titulo}</p>
                <p className="truncate font-display text-base font-bold text-tinta">{subtitulo}</p>
              </div>
              <button type="button" onClick={cerrar} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tinta-50 text-tinta-400 hover:bg-tinta-100" aria-label="Cerrar"><X className="h-4 w-4" /></button>
            </div>
            <ul className="space-y-2">
              {opciones.map((op, i) => {
                const clase = `flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left text-sm font-extrabold transition active:scale-[.98] ${TONOS[op.tono || 'normal']}`;
                const contenido = (
                  <>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/70 text-base shadow-2xs">{op.icono}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{op.texto}</span>
                      {op.ayuda && <span className="block truncate text-[11px] font-semibold opacity-70">{op.ayuda}</span>}
                    </span>
                  </>
                );
                return (
                  <li key={op.id} className="animate-fade-up" style={{ animationDelay: `${60 + i * 45}ms` }}>
                    {op.href
                      ? <a href={op.href} target="_blank" rel="noopener noreferrer" onClick={cerrar} className={clase}>{contenido}</a>
                      : <button type="button" onClick={() => elegir(op)} className={clase}>{contenido}</button>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

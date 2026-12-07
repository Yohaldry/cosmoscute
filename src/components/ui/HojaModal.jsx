import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** Ventana del panel: hoja que sube desde abajo en el teléfono y ventana centrada en la computadora. */
export default function HojaModal({ titulo, subtitulo, icono: Icono, tono = 'bg-lavanda-100 text-lavanda-600', onClose, children, pie, ancho = 'sm:max-w-lg', zIndex = 'z-50', cabecera }) {
  useEffect(() => {
    const alTeclear = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', alTeclear);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', alTeclear); document.body.style.overflow = overflowAnterior; };
  }, [onClose]);

  // Se monta en <body> para quedar siempre por encima de la barra del panel
  return createPortal(
    <div className={`fixed inset-0 ${zIndex} flex items-end justify-center sm:items-center sm:p-4`} role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-noche/50 backdrop-blur-sm animate-fade-in" onClick={onClose} aria-label="Cerrar" />
      <div className={`relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-4xl border-2 border-tinta bg-white shadow-flotante animate-slide-up sm:max-h-[90dvh] sm:rounded-4xl sm:animate-zoom-in ${ancho}`}>
        <span className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-tinta-100 sm:hidden" aria-hidden="true" />
        {cabecera || (titulo && (
          <div className="flex shrink-0 items-center gap-3 border-b border-tinta-50 px-5 py-4">
            {Icono && <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${tono}`}><Icono className="h-5 w-5" /></span>}
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-xl font-bold text-tinta">{titulo}</h3>
              {subtitulo && <p className="truncate text-xs text-tinta-300">{subtitulo}</p>}
            </div>
            <button onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-tinta-50 text-tinta-500 transition hover:bg-tinta-100" aria-label="Cerrar"><X className="h-4 w-4" /></button>
          </div>
        ))}
        <div className="scroll-suave flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
        {pie && <div className="shrink-0 border-t border-tinta-50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{pie}</div>}
      </div>
    </div>,
    document.body
  );
}

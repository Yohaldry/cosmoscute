import { createPortal } from 'react-dom';

/**
 * Fondo oscuro de las ventanas antiguas del panel. Se monta en <body> para quedar por encima
 * de la barra de abajo, y respeta la muesca y la barra de inicio del celular.
 */
export default function CapaModal({ children, fondo = 'bg-black/60' }) {
  return createPortal(
    <div className={`fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto ${fondo} px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur-xs animate-fade-in`}>
      {children}
    </div>,
    document.body,
  );
}

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { X, UserRound, Package, Rocket, LogOut, ChevronRight, Handshake } from 'lucide-react';
import { useSesionCliente } from './SesionCliente';
import { Avatar } from './PerfilCliente';
import { useAvisosSocio, Contador } from '../socios/AvisosSocio';

/** Menú lateral (hamburguesa) de los socios: perfil, paneles y postulaciones. */
export default function MenuCliente({ abierto: pedido, onClose }) {
  // La primera vez se monta cerrado y abre en el siguiente cuadro, para que se vea la transición
  const [montado, setMontado] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setMontado(true))); return () => cancelAnimationFrame(id); }, []);
  const abierto = pedido && montado;
  const { usuario, perfil, abrirPerfil, salir, esMayorista, esDropshipper } = useSesionCliente();
  const { avisos } = useAvisosSocio();
  const nAvisos = (rol) => avisos.filter((a) => a.pedido._rol === rol).length;

  useEffect(() => {
    if (!abierto) return undefined;
    const tecla = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [abierto, onClose]);

  const Opcion = ({ icono: Icono, titulo, sub, onClick, to, avisos: n = 0 }) => {
    const contenido = (
      <>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lavanda-100 text-lavanda-600"><Icono className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-sm font-semibold text-tinta">{titulo}</span>
          {sub && <span className="block text-xs text-tinta-300">{sub}</span>}
        </span>
        <Contador n={n} />
        <ChevronRight className="h-4 w-4 text-tinta-300" />
      </>
    );
    const clase = 'flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-lavanda-50';
    return to ? <Link to={to} onClick={onClose} className={clase}>{contenido}</Link> : <button type="button" onClick={onClick} className={clase}>{contenido}</button>;
  };

  if (!usuario) return null;
  return createPortal(
    <div className={`fixed inset-0 z-[60] ${abierto ? 'pointer-events-auto' : 'pointer-events-none'}`} aria-hidden={!abierto}>
      <div onClick={onClose} className={`absolute inset-0 bg-tinta-900/40 backdrop-blur-sm transition-opacity duration-300 ${abierto ? 'opacity-100' : 'opacity-0'}`} />
      <aside role="dialog" aria-modal="true" aria-label="Menú de mi cuenta"
        className={`absolute inset-y-0 right-0 flex w-[88vw] max-w-sm flex-col border-l-2 border-tinta bg-papel shadow-flotante transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] ${abierto ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="bg-galaxia relative overflow-hidden px-5 pb-5 pt-[calc(1.25rem+env(safe-area-inset-top))] text-white">
          <button onClick={onClose} className="absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] grid h-9 w-9 place-items-center rounded-xl bg-white/10 hover:bg-white/20" aria-label="Cerrar menú"><X className="h-4 w-4" /></button>
          <div className="flex items-center gap-3">
            <Avatar perfil={perfil} className="h-14 w-14" texto="text-lg" />
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-bold">Hola, {perfil?.nombre ? perfil.nombre.charAt(0) + perfil.nombre.slice(1).toLowerCase() : 'socia'} 👋</p>
              <p className="truncate text-xs text-white/70">{perfil?.correo || usuario.email}</p>
              <div className="mt-1 flex gap-1">
                {esMayorista && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">📦 Mayorista</span>}
                {esDropshipper && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">🚀 Dropshipper</span>}
              </div>
            </div>
          </div>
        </div>

        <nav className="scroll-suave flex-1 space-y-1 overflow-y-auto p-3">
          {esMayorista && <Opcion icono={Package} titulo="Panel mayorista" sub="Precios al por mayor y tus pedidos" to="/mayorista" avisos={nAvisos('mayorista')} />}
          {esDropshipper && <Opcion icono={Rocket} titulo="Panel dropshipping" sub="Tu tienda, tu link y tu billetera" to="/dropshipping" avisos={nAvisos('dropshipping')} />}
          <Opcion icono={UserRound} titulo="Mi perfil" sub="Datos, foto y direcciones" onClick={() => { onClose(); abrirPerfil(); }} />
          {(!esMayorista || !esDropshipper) && <Opcion icono={Handshake} titulo="Trabaja con nosotros" sub="Postulaciones a mayorista y dropshipping" to="/trabaja-con-nosotros" />}
        </nav>

        <div className="border-t border-tinta-100 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <button onClick={() => { onClose(); salir(); }} className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold text-chicle-600 hover:bg-chicle-50"><LogOut className="h-4 w-4" /> Cerrar sesión</button>
        </div>
      </aside>
    </div>,
    document.body
  );
}

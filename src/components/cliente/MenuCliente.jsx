import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { X, UserRound, ShoppingBag, Package, Rocket, LogOut, ChevronRight, Clock, CheckCircle2, XCircle, FileText } from 'lucide-react';
import HojaModal from '../ui/HojaModal';
import { notificar } from '../ui/Notificaciones';
import { useSesionCliente } from './SesionCliente';
import { Avatar } from './PerfilCliente';
import { leerSolicitudes, leerConfigSocios, postular, TIPOS_SOCIO, MINIMO_MAYORISTA } from '../../lib/socios';
import { formatearPrecio } from '../../lib/tienda';

const QUE_ES = {
  mayorista: `Compra al por mayor con precios especiales para revender. Pedido mínimo de ${formatearPrecio(MINIMO_MAYORISTA)}.`,
  dropshipping: 'Arma tu propio catálogo con los productos de Cosmos, ponle tus precios y comparte tu link: nosotros despachamos y tú ganas la diferencia.',
};

function Postulacion({ tipo, perfil, uid, onClose, onEnviada }) {
  const [config, setConfig] = useState(null);
  const [acepto, setAcepto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const t = TIPOS_SOCIO[tipo];

  useEffect(() => { leerConfigSocios().then(setConfig); }, []);
  const terminos = config ? (tipo === 'mayorista' ? config.terminosMayorista : config.terminosDropshipping) : '';

  const enviar = async (e) => {
    e.preventDefault();
    if (!acepto) return notificar.aviso('Debes aceptar los términos y condiciones.');
    setEnviando(true);
    try {
      await postular(uid, perfil, tipo, { motivo: motivo.trim() });
      notificar.exito('¡Postulación enviada! Te avisaremos por WhatsApp cuando la revisemos. 💜');
      onEnviada();
    } catch {
      notificar.error('No se pudo enviar. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <HojaModal titulo={`Postularme a ${t.titulo.toLowerCase()}`} subtitulo={QUE_ES[tipo]} icono={tipo === 'mayorista' ? Package : Rocket} onClose={onClose} zIndex="z-[80]"
      pie={<button type="submit" form="postulacion" disabled={enviando || !acepto} className="btn-primario w-full py-3.5">{enviando ? 'Enviando…' : 'Enviar postulación'}</button>}>
      <form id="postulacion" onSubmit={enviar} className="space-y-4 p-5">
        <div className="flex items-center gap-3 rounded-3xl bg-lavanda-50 p-3">
          <Avatar perfil={perfil} />
          <div className="min-w-0 text-sm">
            <p className="truncate font-bold text-tinta">{perfil.nombre} {perfil.apellido}</p>
            <p className="truncate text-xs text-tinta-500">{perfil.tipoDocumento} {perfil.documento} · {perfil.telefono}</p>
          </div>
        </div>
        <label className="block"><span className="etiqueta">Cuéntanos por qué quieres ser {t.titulo.toLowerCase()} (opcional)</span>
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} className="campo" placeholder={tipo === 'mayorista' ? 'Ej. Tengo una papelería en mi barrio…' : 'Ej. Vendo por Instagram y quiero ofrecer sus productos…'} />
        </label>
        <div>
          <p className="etiqueta flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> Términos y condiciones</p>
          <div className="max-h-48 overflow-y-auto whitespace-pre-line rounded-2xl border border-tinta-100 bg-papel p-3 text-xs leading-relaxed text-tinta-700">
            {config === null ? 'Cargando…' : terminos || 'Cosmos Cute revisará tu solicitud y te contactará para explicarte las condiciones.'}
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm text-tinta-700">
          <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} className="mt-0.5 h-5 w-5 accent-lavanda-500" />
          Leí y acepto los términos y condiciones.
        </label>
      </form>
    </HojaModal>
  );
}

function EstadoSolicitud({ solicitud }) {
  if (!solicitud) return null;
  const e = { pendiente: [Clock, 'En revisión', 'text-durazno-500'], aprobada: [CheckCircle2, 'Aprobada', 'text-menta-600'], rechazada: [XCircle, 'No aprobada', 'text-chicle-600'] }[solicitud.estado] || [Clock, solicitud.estado, 'text-tinta-300'];
  const [Icono, texto, clase] = e;
  return <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${clase}`}><Icono className="h-3.5 w-3.5" />{texto}</span>;
}

/** Menú lateral del cliente (hamburguesa): perfil, pedidos, paneles y postulaciones. */
export default function MenuCliente({ abierto: pedido, onClose }) {
  // La primera vez se monta cerrado y abre en el siguiente cuadro, para que se vea la transición
  const [montado, setMontado] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setMontado(true))); return () => cancelAnimationFrame(id); }, []);
  const abierto = pedido && montado;
  const { usuario, perfil, abrirAcceso, abrirPerfil, requerirSocio, salir, esMayorista, esDropshipper } = useSesionCliente();
  const [solicitudes, setSolicitudes] = useState({});
  const [postulando, setPostulando] = useState(null);

  useEffect(() => {
    if (abierto && usuario) leerSolicitudes(usuario.uid).then(setSolicitudes).catch(() => {});
  }, [abierto, usuario]);

  useEffect(() => {
    if (!abierto) return undefined;
    const tecla = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [abierto, onClose]);

  const iniciarPostulacion = async (tipo) => {
    onClose();
    const p = await requerirSocio();
    if (p) setPostulando({ tipo, perfil: p });
  };

  const Opcion = ({ icono: Icono, titulo, sub, onClick, to, extra }) => {
    const contenido = (
      <>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lavanda-100 text-lavanda-600"><Icono className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-sm font-semibold text-tinta">{titulo}</span>
          {sub && <span className="block text-xs text-tinta-300">{sub}</span>}
          {extra}
        </span>
        <ChevronRight className="h-4 w-4 text-tinta-300" />
      </>
    );
    const clase = 'flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-lavanda-50';
    return to ? <Link to={to} onClick={onClose} className={clase}>{contenido}</Link> : <button type="button" onClick={onClick} className={clase}>{contenido}</button>;
  };

  return createPortal(
    <>
      <div className={`fixed inset-0 z-[60] ${abierto ? 'pointer-events-auto' : 'pointer-events-none'}`} aria-hidden={!abierto}>
        <div onClick={onClose} className={`absolute inset-0 bg-tinta-900/40 backdrop-blur-sm transition-opacity duration-300 ${abierto ? 'opacity-100' : 'opacity-0'}`} />
        <aside role="dialog" aria-modal="true" aria-label="Menú de mi cuenta"
          className={`absolute inset-y-0 right-0 flex w-[88vw] max-w-sm flex-col border-l-2 border-tinta bg-papel shadow-flotante transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] ${abierto ? 'translate-x-0' : 'translate-x-full'}`}>
          <div className="bg-galaxia relative overflow-hidden px-5 pb-5 pt-[calc(1.25rem+env(safe-area-inset-top))] text-white">
            <button onClick={onClose} className="absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] grid h-9 w-9 place-items-center rounded-xl bg-white/10 hover:bg-white/20" aria-label="Cerrar menú"><X className="h-4 w-4" /></button>
            {usuario ? (
              <div className="flex items-center gap-3">
                <Avatar perfil={perfil} className="h-14 w-14" texto="text-lg" />
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-bold">Hola, {perfil?.nombre ? perfil.nombre.charAt(0) + perfil.nombre.slice(1).toLowerCase() : 'cosmonauta'} 👋</p>
                  <p className="truncate text-xs text-white/70">{perfil?.correo || usuario.email}</p>
                  <div className="mt-1 flex gap-1">
                    {esMayorista && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">📦 Mayorista</span>}
                    {esDropshipper && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">🚀 Dropshipper</span>}
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <p className="font-display text-xl font-bold">¡Hola, cosmonauta! 🪐</p>
                <p className="mt-1 text-sm text-white/75">Inicia sesión para comprar, ver tus pedidos y más.</p>
                <button onClick={() => { onClose(); abrirAcceso(); }} className="mt-3 w-full rounded-2xl bg-white py-2.5 font-display font-bold text-lavanda-600">Iniciar sesión o registrarme</button>
              </div>
            )}
          </div>

          <nav className="scroll-suave flex-1 space-y-1 overflow-y-auto p-3">
            {usuario && (
              <>
                <Opcion icono={UserRound} titulo="Mi perfil" sub="Datos, foto y direcciones" onClick={() => { onClose(); abrirPerfil(); }} />
                <Opcion icono={ShoppingBag} titulo="Mis pedidos" sub="Estado de tus compras" to="/cuenta/pedidos" />
                {esMayorista && <Opcion icono={Package} titulo="Panel mayorista" sub="Precios al por mayor y tus pedidos" to="/mayorista" />}
                {esDropshipper && <Opcion icono={Rocket} titulo="Panel dropshipping" sub="Tu catálogo, tu link y tu billetera" to="/dropshipping" />}
              </>
            )}

            {(!esMayorista || !esDropshipper) && <p className="px-2.5 pb-1 pt-4 text-[11px] font-bold uppercase tracking-widest text-tinta-300">Trabaja con Cosmos</p>}
            {!esMayorista && (
              <Opcion icono={Package} titulo="Postularme a mayorista" sub={QUE_ES.mayorista} extra={<EstadoSolicitud solicitud={solicitudes.mayorista} />}
                onClick={() => (solicitudes.mayorista?.estado === 'pendiente' ? notificar.info('Tu postulación está en revisión. Te avisaremos pronto 💜') : iniciarPostulacion('mayorista'))} />
            )}
            {!esDropshipper && (
              <Opcion icono={Rocket} titulo="Postularme a dropshipping" sub={QUE_ES.dropshipping} extra={<EstadoSolicitud solicitud={solicitudes.dropshipping} />}
                onClick={() => (solicitudes.dropshipping?.estado === 'pendiente' ? notificar.info('Tu postulación está en revisión. Te avisaremos pronto 💜') : iniciarPostulacion('dropshipping'))} />
            )}
          </nav>

          {usuario && (
            <div className="border-t border-tinta-100 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <button onClick={() => { onClose(); salir(); }} className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold text-chicle-600 hover:bg-chicle-50"><LogOut className="h-4 w-4" /> Cerrar sesión</button>
            </div>
          )}
        </aside>
      </div>
      {postulando && usuario && (
        <Postulacion tipo={postulando.tipo} perfil={postulando.perfil} uid={usuario.uid} onClose={() => setPostulando(null)}
          onEnviada={() => { setPostulando(null); leerSolicitudes(usuario.uid).then(setSolicitudes).catch(() => {}); }} />
      )}
    </>,
    document.body
  );
}

import { useEffect, useState } from 'react';
import { correosNuevaPostulacion } from '../../lib/correos';
import { Package, Rocket, FileText } from 'lucide-react';
import HojaModal from '../ui/HojaModal';
import { notificar } from '../ui/Notificaciones';
import { Avatar } from './PerfilCliente';
import { leerConfigSocios, postular, TIPOS_SOCIO, MINIMO_MAYORISTA } from '../../lib/socios';
import { formatearPrecio } from '../../lib/tienda';

export const QUE_ES = {
  mayorista: `Compra al por mayor con precios especiales para revender. Pedido mínimo de ${formatearPrecio(MINIMO_MAYORISTA)}.`,
  dropshipping: 'Arma tu propio catálogo con los productos de Cosmos, ponle tus precios y comparte tu link: nosotros despachamos y tú ganas la diferencia.',
};

export default function Postulacion({ tipo, perfil, uid, onClose, onEnviada }) {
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
      correosNuevaPostulacion(tipo, {
        nombre: `${perfil.nombre || ''} ${perfil.apellido || ''}`.trim(), telefono: perfil.telefono, correo: perfil.correo,
        tipoDocumento: perfil.tipoDocumento, documento: perfil.documento,
        ciudad: (perfil.direcciones || [])[perfil.direccionPrincipal || 0]?.ciudad || '', motivo: motivo.trim(),
      });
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


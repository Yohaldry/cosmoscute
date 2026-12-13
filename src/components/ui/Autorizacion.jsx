// Autorización con la clave de siempre (la antigua clave de acceso al panel) para acciones delicadas:
// eliminar productos con unidades, cancelar compras, etc.
import { useState } from 'react';
import { KeyRound, Eye, EyeOff } from 'lucide-react';
import HojaModal from './HojaModal';

const CLAVE = import.meta.env.VITE_ADMIN_ACCESS_CODE;

/** true si la clave coincide con la clave de autorización configurada. */
export const claveValida = (clave) => Boolean(CLAVE) && String(clave) === String(CLAVE);

/**
 * Ventana que pide clave, quién autoriza y el motivo.
 * onConfirmar({ autorizadoPor, motivo }) se llama solo si la clave es correcta.
 */
export default function ModalAutorizacion({ titulo, mensaje, textoConfirmar = 'Autorizar', onConfirmar, onClose, conAutorizado = true, peligro = true }) {
  const [clave, setClave] = useState('');
  const [ver, setVer] = useState(false);
  const [autorizadoPor, setAutorizadoPor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (!CLAVE) return setError('La clave de autorización no está configurada en el servidor.');
    if (!claveValida(clave)) { setError('Clave incorrecta.'); setClave(''); return; }
    if (conAutorizado && !autorizadoPor.trim()) return setError('Escribe quién autoriza.');
    if (!motivo.trim()) return setError('Escribe el motivo.');
    setEnviando(true);
    try {
      await onConfirmar({ autorizadoPor: autorizadoPor.trim(), motivo: motivo.trim() });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <HojaModal titulo={titulo} subtitulo="Requiere la clave de autorización" icono={KeyRound} tono="bg-durazno-100 text-durazno-500" onClose={onClose} ancho="sm:max-w-md" zIndex="z-[70]"
      pie={(
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="btn-suave flex-1">Cancelar</button>
          <button type="submit" form="form-autorizacion" disabled={enviando} className={`btn flex-[2] text-white disabled:opacity-60 ${peligro ? 'bg-red-500 hover:bg-red-600' : 'bg-lavanda-500 hover:bg-lavanda-600'}`}>
            {enviando ? 'Procesando…' : textoConfirmar}
          </button>
        </div>
      )}>
      <form id="form-autorizacion" onSubmit={enviar} className="space-y-3 p-5">
        {mensaje && <div className="rounded-2xl bg-durazno-50 px-3 py-2.5 text-sm text-tinta-700">{mensaje}</div>}
        <div>
          <label className="etiqueta">Clave de autorización *</label>
          <div className="relative">
            <input type={ver ? 'text' : 'password'} value={clave} onChange={(e) => { setClave(e.target.value); setError(''); }} className="campo pr-11" autoComplete="off" autoFocus required />
            <button type="button" onClick={() => setVer((v) => !v)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-xl text-tinta-300 hover:bg-tinta-50" aria-label={ver ? 'Ocultar clave' : 'Mostrar clave'}>
              {ver ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {conAutorizado && (
          <div>
            <label className="etiqueta">¿Quién autoriza? *</label>
            <input value={autorizadoPor} onChange={(e) => { setAutorizadoPor(e.target.value); setError(''); }} className="campo" placeholder="Nombre de quien autoriza" required />
          </div>
        )}
        <div>
          <label className="etiqueta">Motivo *</label>
          <textarea value={motivo} onChange={(e) => { setMotivo(e.target.value); setError(''); }} rows={2} className="campo resize-none" placeholder="Explica por qué" required />
        </div>
        {error && <p className="text-center text-sm font-bold text-red-500 animate-fade-in">{error}</p>}
      </form>
    </HojaModal>
  );
}

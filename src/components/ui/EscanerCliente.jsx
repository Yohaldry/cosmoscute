import { useRef, useState } from 'react';
import { ScanText, Camera, ClipboardPaste, X, Loader2, CheckCircle2 } from 'lucide-react';
import { notificar } from './Notificaciones';

const CAMPOS = [['nombre', 'Nombre'], ['apellido', 'Apellido'], ['telefono', 'Teléfono'], ['correo', 'Correo'], ['direccion', 'Dirección'], ['barrio', 'Barrio'], ['ciudad', 'Ciudad']];

/**
 * Escáner de datos del cliente: sube (o pega) la captura del mensaje del cliente, o pega el texto,
 * y llena el formulario solo. Todo se lee en el mismo dispositivo, sin enviar la imagen a ningún lado.
 */
export default function EscanerCliente({ onDatos }) {
  const entrada = useRef(null);
  const [progreso, setProgreso] = useState(null); // { valor, texto }
  const [modoTexto, setModoTexto] = useState(false);
  const [texto, setTexto] = useState('');
  const [encontrados, setEncontrados] = useState(null);
  const [foto, setFoto] = useState('');

  const aplicar = async (textoLeido) => {
    const { extraerDatosCliente } = await import('../../lib/escanerCliente');
    const datos = extraerDatosCliente(textoLeido);
    const llenos = CAMPOS.filter(([k]) => datos[k]);
    setEncontrados(llenos.map(([k, t]) => ({ k, t, v: datos[k] })));
    if (!llenos.length) return notificar.aviso('No encontramos datos del cliente. Prueba con una captura más clara o pega el texto del mensaje.');
    onDatos(datos);
    notificar.exito(`Llenamos ${llenos.length} ${llenos.length === 1 ? 'dato' : 'datos'}. Revísalos antes de crear el pedido ✨`, { titulo: '📸 Datos escaneados' });
  };

  const escanear = async (archivo) => {
    if (!archivo || !archivo.type?.startsWith('image/')) return notificar.aviso('Elige una foto o captura de pantalla.');
    setEncontrados(null);
    setFoto(URL.createObjectURL(archivo));
    setProgreso({ valor: 0.02, texto: 'Preparando…' });
    try {
      const { leerTextoDeImagen } = await import('../../lib/escanerCliente');
      const leido = await leerTextoDeImagen(archivo, (valor, t) => setProgreso({ valor, texto: t }));
      await aplicar(leido);
    } catch (e) {
      console.error('No se pudo leer la imagen:', e);
      notificar.error('No pudimos leer la imagen. Revisa tu conexión la primera vez o pega el texto del mensaje.');
    } finally {
      setProgreso(null);
    }
  };

  // En el computador también se puede pegar la captura con Ctrl+V sobre el recuadro
  const alPegar = (e) => {
    const img = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (img) { e.preventDefault(); escanear(img.getAsFile()); }
  };

  return (
    <div onPaste={alPegar} className="rounded-3xl border-2 border-dashed border-lavanda-300 bg-gradient-to-br from-lavanda-50 to-chicle-50 p-3">
      <div className="flex items-center gap-2.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lavanda-500 text-white"><ScanText className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-display font-bold leading-tight text-tinta">Escáner de datos</p>
          <p className="text-[11px] leading-tight text-tinta-400">Sube la captura del mensaje del cliente y llenamos el formulario por ti.</p>
        </div>
      </div>

      {progreso ? (
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white p-2.5">
          {foto && <img src={foto} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-bold text-tinta"><Loader2 className="h-3.5 w-3.5 animate-spin text-lavanda-500" /> {progreso.texto}</p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-lavanda-100"><div className="h-full rounded-full bg-gradient-to-r from-lavanda-500 to-chicle-400 transition-all" style={{ width: `${Math.round(progreso.valor * 100)}%` }} /></div>
          </div>
        </div>
      ) : modoTexto ? (
        <div className="mt-3 space-y-2">
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={5} autoFocus placeholder={'Pega aquí el mensaje del cliente, por ejemplo:\nLaura Pérez\n300 123 4567\nCalle 23 # 23-09, Rosales, Bogotá'} className="campo text-sm" />
          <div className="flex gap-2">
            <button type="button" onClick={() => { setModoTexto(false); setTexto(''); }} className="btn-suave flex-1 py-2 text-sm"><X className="h-4 w-4" /> Cancelar</button>
            <button type="button" disabled={!texto.trim()} onClick={() => { aplicar(texto); setModoTexto(false); setTexto(''); }} className="btn-primario flex-1 py-2 text-sm disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /> Llenar datos</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => entrada.current?.click()} className="btn-primario py-2.5 text-sm"><Camera className="h-4 w-4" /> Subir foto</button>
          <button type="button" onClick={() => setModoTexto(true)} className="btn-suave py-2.5 text-sm"><ClipboardPaste className="h-4 w-4" /> Pegar texto</button>
          <input ref={entrada} type="file" accept="image/*" className="hidden" onChange={(e) => { escanear(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      )}

      {encontrados && !progreso && (
        <div className="mt-2.5 rounded-2xl bg-white p-2.5">
          {encontrados.length ? (
            <>
              <p className="mb-1.5 text-[11px] font-bold uppercase text-menta-600">✓ Encontramos</p>
              <div className="flex flex-wrap gap-1">
                {encontrados.map((x) => <span key={x.k} className="max-w-full truncate rounded-full bg-menta-50 px-2 py-0.5 text-[11px] text-tinta-600"><b>{x.t}:</b> {x.v}</span>)}
              </div>
              {encontrados.length < CAMPOS.length && <p className="mt-1.5 text-[11px] text-tinta-400">Falta: {CAMPOS.filter(([k]) => !encontrados.some((x) => x.k === k)).map(([, t]) => t.toLowerCase()).join(', ')}. Escríbelo abajo si lo necesitas.</p>}
            </>
          ) : <p className="text-xs text-tinta-400">No encontramos datos en esa imagen.</p>}
        </div>
      )}
      <p className="mt-2 text-[10px] text-tinta-300">La foto se lee en este dispositivo y no se guarda. En el computador también puedes pegarla con Ctrl+V aquí.</p>
    </div>
  );
}

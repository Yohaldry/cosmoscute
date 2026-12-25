import { useEffect, useState } from 'react';
import { Landmark, FileText, Upload, ShieldCheck, Eye } from 'lucide-react';
import { notificar } from '../ui/Notificaciones';
import { leerDatosBancarios, guardarDatosBancarios, datosBancariosCompletos, listoParaRetirar, TIPOS_CUENTA } from '../../lib/socios';
import { abrirArchivo } from '../../lib/sociosComun';
import { comprimirImagen } from '../../lib/cloudinary';

// El certificado se guarda dentro del documento privado (máx. ~1 MB por documento en Firestore)
const MAX_PDF = 700 * 1024;

const leerComoDataUrl = (archivo) => new Promise((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = mal;
  r.readAsDataURL(archivo);
});

/** Hook: datos bancarios del dropshipper y si ya están completos. */
export function useDatosBancarios(uid) {
  const [datos, setDatos] = useState(undefined);
  const recargar = () => leerDatosBancarios(uid).then(setDatos).catch(() => setDatos(null));
  useEffect(() => { if (uid) recargar(); }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return { datos, cargando: datos === undefined, completos: datosBancariosCompletos(datos), conCertificado: listoParaRetirar(datos), recargar };
}

/** Aviso cuando faltan los datos bancarios: sin ellos no se crea ni se comparte la tienda. */
export function AvisoDatosBancarios({ onCompletar }) {
  return (
    <div className="rounded-3xl border-2 border-durazno-300 bg-durazno-50 p-5">
      <p className="flex items-center gap-2 font-display text-lg font-bold text-tinta"><Landmark className="h-5 w-5 text-durazno-500" /> Primero, tus datos bancarios</p>
      <p className="mt-2 text-sm text-tinta-600">
        Para <strong>pagarte tus ganancias</strong> necesitamos saber a qué cuenta consignarte. Mientras no completes tus datos bancarios
        no puedes crear tu tienda ni compartir tu link. El certificado bancario lo puedes subir después, cuando vayas a retirar tus ganancias.
      </p>
      <button onClick={onCompletar} className="btn-primario mt-4"><Landmark className="h-4 w-4" /> Completar mis datos bancarios</button>
    </div>
  );
}

/** Formulario de datos bancarios del dropshipper. */
export default function DatosBancarios({ uid, perfil, inicial, onGuardado }) {
  const [f, setF] = useState(() => ({
    banco: inicial?.banco || '',
    tipoCuenta: inicial?.tipoCuenta || '',
    numero: inicial?.numero || '',
    titular: inicial?.titular || [perfil?.nombre, perfil?.apellido].filter(Boolean).join(' '),
    tipoDocumento: inicial?.tipoDocumento || perfil?.tipoDocumento || 'CC',
    documento: inicial?.documento || perfil?.documento || '',
    certificado: inicial?.certificado || null,
  }));
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const cambiar = (campo) => (e) => setF((x) => ({ ...x, [campo]: e.target.value }));

  const elegirArchivo = async (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setSubiendo(true);
    try {
      if (archivo.type === 'application/pdf') {
        if (archivo.size > MAX_PDF) { notificar.aviso('El PDF pesa más de 700 KB. Descarga una versión más liviana o sube una foto clara del certificado.'); return; }
        setF((x) => ({ ...x, certificado: { nombre: archivo.name, tipo: 'pdf', datos: '' } }));
        const datos = await leerComoDataUrl(archivo);
        setF((x) => ({ ...x, certificado: { nombre: archivo.name, tipo: 'pdf', datos } }));
      } else if (archivo.type.startsWith('image/')) {
        const datos = await comprimirImagen(archivo, 1600);
        setF((x) => ({ ...x, certificado: { nombre: archivo.name, tipo: 'imagen', datos } }));
      } else {
        notificar.aviso('Sube el certificado en PDF o como foto.');
      }
    } catch {
      notificar.error('No se pudo leer el archivo.');
    } finally {
      setSubiendo(false);
    }
  };

  const guardar = async (e) => {
    e.preventDefault();
    const datos = { ...f, banco: f.banco.trim(), numero: String(f.numero).replace(/\s/g, ''), titular: f.titular.trim(), documento: String(f.documento).trim() };
    if (!datosBancariosCompletos(datos)) return notificar.aviso('Completa todos los campos de tu cuenta.');
    setGuardando(true);
    try {
      await guardarDatosBancarios(uid, datos);
      notificar.exito(listoParaRetirar(datos) ? 'Datos bancarios guardados. Ya puedes retirar tus ganancias 💜' : 'Datos bancarios guardados 💜 Recuerda subir tu certificado antes de retirar tus ganancias.');
      onGuardado?.();
    } catch {
      notificar.error('No se pudieron guardar. Si el certificado es muy pesado, sube una foto.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={guardar} className="space-y-4 rounded-3xl border-2 border-lavanda-200 bg-white p-5">
      <div>
        <p className="flex items-center gap-2 font-display text-lg font-bold text-tinta"><Landmark className="h-5 w-5 text-lavanda-500" /> Datos para pagarte tus ganancias</p>
        <p className="mt-1 text-sm text-tinta-500">Aquí te consignamos lo que ganes con tu tienda. Los campos con * son obligatorios.</p>
        <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-menta-600"><ShieldCheck className="h-4 w-4" /> Solo tú y el equipo de Cosmos Cute pueden ver esta información.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="etiqueta">Banco o billetera *</span><input value={f.banco} onChange={cambiar('banco')} className="campo" placeholder="Ej. Bancolombia" required maxLength={40} /></label>
        <label className="block"><span className="etiqueta">Tipo de cuenta *</span>
          <select value={f.tipoCuenta} onChange={cambiar('tipoCuenta')} className="campo" required>
            <option value="" disabled>Elige…</option>
            {TIPOS_CUENTA.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="block sm:col-span-2"><span className="etiqueta">Número de cuenta *</span><input value={f.numero} onChange={(e) => setF((x) => ({ ...x, numero: e.target.value.replace(/[^\d-\s]/g, '') }))} inputMode="numeric" className="campo" placeholder="Número completo" required maxLength={30} /></label>
        <label className="block sm:col-span-2"><span className="etiqueta">Titular de la cuenta *</span><input value={f.titular} onChange={cambiar('titular')} className="campo" required maxLength={80} /></label>
        <label className="block"><span className="etiqueta">Tipo de documento *</span>
          <select value={f.tipoDocumento} onChange={cambiar('tipoDocumento')} className="campo">
            {['CC', 'CE', 'NIT', 'PPT', 'Pasaporte'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="block"><span className="etiqueta">Documento del titular *</span><input value={f.documento} onChange={cambiar('documento')} inputMode="numeric" className="campo" required maxLength={20} /></label>
      </div>

      <div className="rounded-2xl border-2 border-dashed border-tinta-100 p-4">
        <p className="etiqueta">Certificado bancario <span className="font-normal normal-case text-tinta-300">(lo pedimos para retirar ganancias)</span></p>
        <p className="mb-3 text-xs text-tinta-400">Puedes subirlo ahora o después. Lo necesitas el día que quieras retirar tus ganancias. Descárgalo de la app de tu banco, en PDF (máx. 700 KB) o como foto clara.</p>
        {f.certificado?.datos ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-w-0 items-center gap-2 rounded-xl bg-menta-50 px-3 py-2 text-sm font-bold text-menta-600"><FileText className="h-4 w-4 shrink-0" /> <span className="truncate">{f.certificado.nombre || 'Certificado'}</span></span>
            <button type="button" onClick={() => abrirArchivo(f.certificado.datos)} className="btn-fantasma text-xs"><Eye className="h-3.5 w-3.5" /> Ver</button>
            <label className="btn-fantasma cursor-pointer text-xs"><Upload className="h-3.5 w-3.5" /> Cambiar<input type="file" accept="application/pdf,image/*" onChange={elegirArchivo} className="hidden" /></label>
          </div>
        ) : (
          <label className={`btn-secundario cursor-pointer ${subiendo ? 'opacity-60' : ''}`}><Upload className="h-4 w-4" /> {subiendo ? 'Cargando…' : 'Subir certificado'}<input type="file" accept="application/pdf,image/*" onChange={elegirArchivo} className="hidden" disabled={subiendo} /></label>
        )}
      </div>
      <button disabled={guardando || subiendo} className="btn-primario w-full py-3">{guardando ? 'Guardando…' : 'Guardar datos bancarios'}</button>
    </form>
  );
}

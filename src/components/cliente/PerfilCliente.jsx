import { useState } from 'react';
import { UserRound, Camera, MapPin, Plus, Trash2, Star } from 'lucide-react';
import HojaModal from '../ui/HojaModal';
import CampoDireccion from '../ui/CampoDireccion';
import { notificar } from '../ui/Notificaciones';
import { comprimirImagen, subirImagen, optimizarImg } from '../../lib/cloudinary';
import { guardarPerfil, faltantesCompra, faltantesSocio, telefonoValido } from '../../lib/clientes';

const DIRECCION_VACIA = { alias: '', direccion: '', barrio: '', ciudad: '', indicaciones: '' };
const TIPOS_DOCUMENTO = [['CC', 'Cédula de ciudadanía'], ['CE', 'Cédula de extranjería'], ['TI', 'Tarjeta de identidad'], ['PPT', 'Permiso por protección temporal'], ['PA', 'Pasaporte'], ['NIT', 'NIT']];
const MAX_DIRECCIONES = 2;

export function Avatar({ perfil, className = 'h-12 w-12', texto = 'text-base' }) {
  const iniciales = `${perfil?.nombre?.[0] || ''}${perfil?.apellido?.[0] || ''}`.toUpperCase() || '🪐';
  return perfil?.foto
    ? <img src={optimizarImg(perfil.foto, 160)} alt="" className={`${className} shrink-0 rounded-full border-2 border-white object-cover shadow`} />
    : <span className={`${className} ${texto} grid shrink-0 place-items-center rounded-full border-2 border-white bg-lavanda-200 font-display font-bold text-lavanda-700 shadow`}>{iniciales}</span>;
}

/** Perfil del cliente. Con `requisito` marca lo que falta para comprar ('compra') o postularse ('socio'). */
export default function PerfilCliente({ uid, perfil, requisito, conDireccion = true, mensaje, onGuardado, onClose }) {
  const [f, setF] = useState(() => ({
    nombre: perfil?.nombre || '',
    apellido: perfil?.apellido || '',
    telefono: perfil?.telefono || '',
    correo: perfil?.correo || '',
    foto: perfil?.foto || '',
    tipoDocumento: perfil?.tipoDocumento || '',
    documento: perfil?.documento || '',
    fechaNacimiento: perfil?.fechaNacimiento || '',
    direcciones: perfil?.direcciones?.length ? perfil.direcciones.map((d) => ({ ...DIRECCION_VACIA, ...d })) : [{ ...DIRECCION_VACIA, alias: 'CASA' }],
    direccionPrincipal: perfil?.direccionPrincipal ?? 0,
  }));
  const [guardando, setGuardando] = useState(false);
  const pideSocio = requisito === 'socio';

  const cambiar = (campo, mayus = true) => (e) => setF((x) => ({ ...x, [campo]: mayus ? e.target.value.toUpperCase() : e.target.value }));
  const cambiarDireccion = (i, cambios) => setF((x) => ({ ...x, direcciones: x.direcciones.map((d, j) => (j === i ? { ...d, ...cambios } : d)) }));
  const quitarDireccion = (i) => setF((x) => {
    const direcciones = x.direcciones.filter((_, j) => j !== i);
    return { ...x, direcciones: direcciones.length ? direcciones : [{ ...DIRECCION_VACIA }], direccionPrincipal: 0 };
  });

  const elegirFoto = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    try { setF((x) => ({ ...x, foto: '' })); const comprimida = await comprimirImagen(archivo, 500); setF((x) => ({ ...x, foto: comprimida })); }
    catch { notificar.error('No se pudo leer la foto'); }
  };

  const guardar = async (e) => {
    e.preventDefault();
    if (!telefonoValido(f.telefono)) return notificar.error('El celular debe tener 10 dígitos y empezar por 3.');
    const direcciones = f.direcciones.filter((d) => d.direccion.trim()).map((d) => ({ ...d, alias: d.alias || 'DIRECCIÓN' }));
    const borrador = { ...f, direcciones, direccionPrincipal: Math.min(f.direccionPrincipal, Math.max(0, direcciones.length - 1)) };
    const falta = requisito === 'socio' ? faltantesSocio(borrador) : requisito === 'compra' ? faltantesCompra(borrador, { conDireccion }) : [];
    if (falta.length) return notificar.aviso(`Te falta: ${falta.join(', ')}.`);
    setGuardando(true);
    try {
      const foto = f.foto.startsWith('data:') ? await subirImagen(f.foto) : f.foto;
      await guardarPerfil(uid, perfil, { ...borrador, foto });
      notificar.exito('Tus datos quedaron guardados ✨');
      onGuardado();
    } catch (err) {
      notificar.error(err.message || 'No se pudo guardar. Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const marca = (cond) => (cond ? ' *' : '');

  return (
    <HojaModal titulo="Mi perfil" subtitulo={perfil?.correo} icono={UserRound} onClose={onClose} zIndex="z-[80]" ancho="sm:max-w-xl"
      pie={
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="btn-secundario flex-1 py-3">Cancelar</button>
          <button type="submit" form="perfil-cliente" disabled={guardando} className="btn-primario flex-[2] py-3">
            {guardando ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : requisito ? 'Guardar y continuar' : 'Guardar'}
          </button>
        </div>
      }>
      <form id="perfil-cliente" onSubmit={guardar} className="space-y-5 p-5">
        {mensaje && <p className="rounded-2xl border border-limon-200 bg-limon-50 p-3 text-sm font-semibold text-tinta-700">{mensaje}</p>}

        <div className="flex items-center gap-4">
          <label className="relative cursor-pointer">
            <Avatar perfil={{ ...perfil, ...f }} className="h-20 w-20" texto="text-2xl" />
            <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-lavanda-500 text-white shadow"><Camera className="h-4 w-4" /></span>
            <input type="file" accept="image/*" onChange={elegirFoto} className="sr-only" />
          </label>
          <div className="text-sm">
            <p className="font-bold text-tinta">Foto de perfil *</p>
            <p className="text-xs text-tinta-300">Una foto donde se vea tu cara. La necesitamos para tus pedidos.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="etiqueta">Nombre *</span><input value={f.nombre} onChange={cambiar('nombre')} className="campo" required /></label>
          <label className="block"><span className="etiqueta">Apellido *</span><input value={f.apellido} onChange={cambiar('apellido')} className="campo" required /></label>
          <label className="block"><span className="etiqueta">Celular / WhatsApp *</span><input type="tel" inputMode="numeric" value={f.telefono} onChange={cambiar('telefono', false)} className="campo" required /></label>
          <label className="block"><span className="etiqueta">Correo</span><input value={f.correo} readOnly className="campo bg-tinta-50 text-tinta-500" title="El correo es con el que entras: no se puede cambiar aquí" /></label>
        </div>

        <fieldset className={`rounded-3xl border-2 p-4 ${pideSocio ? 'border-lavanda-200 bg-lavanda-50/50' : 'border-tinta-50'}`}>
          <legend className="px-1 text-xs font-bold uppercase tracking-wider text-tinta-500">Documento {pideSocio ? '(obligatorio para mayoristas y dropshipping)' : '(opcional)'}</legend>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
            <label className="block"><span className="etiqueta">Tipo{marca(pideSocio)}</span>
              <select value={f.tipoDocumento} onChange={cambiar('tipoDocumento', false)} className="campo" required={pideSocio}>
                <option value="">Selecciona…</option>
                {TIPOS_DOCUMENTO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
            <label className="block"><span className="etiqueta">Número{marca(pideSocio)}</span><input value={f.documento} onChange={cambiar('documento')} inputMode="numeric" className="campo" required={pideSocio} /></label>
            <label className="block sm:col-span-2"><span className="etiqueta">Fecha de nacimiento{marca(pideSocio)}</span><input type="date" value={f.fechaNacimiento} onChange={cambiar('fechaNacimiento', false)} className="campo" required={pideSocio} /></label>
          </div>
        </fieldset>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-sm font-bold text-tinta"><MapPin className="h-4 w-4 text-lavanda-500" /> Mis direcciones{marca(conDireccion && requisito)}</p>
            {f.direcciones.length < MAX_DIRECCIONES && (
              <button type="button" onClick={() => setF((x) => ({ ...x, direcciones: [...x.direcciones, { ...DIRECCION_VACIA, alias: 'TRABAJO' }] }))} className="inline-flex items-center gap-1 text-xs font-bold text-lavanda-600"><Plus className="h-3.5 w-3.5" /> Agregar otra</button>
            )}
          </div>
          <div className="space-y-3">
            {f.direcciones.map((d, i) => (
              <div key={i} className={`rounded-3xl border-2 p-4 ${f.direccionPrincipal === i ? 'border-lavanda-300 bg-lavanda-50/40' : 'border-tinta-50'}`}>
                <div className="mb-3 flex items-center gap-2">
                  <input value={d.alias} onChange={(e) => cambiarDireccion(i, { alias: e.target.value.toUpperCase() })} className="campo flex-1 py-2 text-sm font-bold" placeholder="Nombre: CASA, TRABAJO…" aria-label="Nombre de la dirección" />
                  <button type="button" onClick={() => setF((x) => ({ ...x, direccionPrincipal: i }))} className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold ${f.direccionPrincipal === i ? 'bg-lavanda-500 text-white' : 'bg-tinta-50 text-tinta-500'}`}>
                    <Star className="h-3.5 w-3.5" /> {f.direccionPrincipal === i ? 'Principal' : 'Usar como principal'}
                  </button>
                  {f.direcciones.length > 1 && <button type="button" onClick={() => quitarDireccion(i)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-tinta-300 hover:bg-chicle-50 hover:text-chicle-600" aria-label="Quitar dirección"><Trash2 className="h-4 w-4" /></button>}
                </div>
                <CampoDireccion etiqueta="Dirección" value={d.direccion} ciudad={d.ciudad} name={`direccion-${i}`} placeholder="Ej. Calle 23 #23-09"
                  onChange={(e) => cambiarDireccion(i, { direccion: e.target.value.toUpperCase() })}
                  onElegir={(x) => cambiarDireccion(i, { direccion: x.direccion, barrio: x.barrio || d.barrio, ciudad: x.ciudad || d.ciudad })} />
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="block"><span className="etiqueta">Barrio</span><input value={d.barrio} onChange={(e) => cambiarDireccion(i, { barrio: e.target.value.toUpperCase() })} className="campo" /></label>
                  <label className="block"><span className="etiqueta">Ciudad</span><input value={d.ciudad} onChange={(e) => cambiarDireccion(i, { ciudad: e.target.value.toUpperCase() })} className="campo" /></label>
                  <label className="col-span-2 block"><span className="etiqueta">Indicaciones (opcional)</span><input value={d.indicaciones} onChange={(e) => cambiarDireccion(i, { indicaciones: e.target.value })} className="campo" placeholder="Torre, apto, punto de referencia…" /></label>
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>
    </HojaModal>
  );
}

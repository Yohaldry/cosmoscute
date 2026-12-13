import { useState } from 'react';
import { UserRound, Eye, EyeOff, ArrowLeft, Mail, Phone, Lock, Package, Rocket } from 'lucide-react';
import HojaModal from '../ui/HojaModal';
import { notificar } from '../ui/Notificaciones';
import { identificar, iniciarSesion, registrarCliente, recuperarClaveCliente, mensajeErrorCliente, esCorreo, telefonoValido, normalizarTelefono } from '../../lib/clientes';

function CampoClave({ valor, onCambiar, etiqueta = 'Contraseña', autoComplete = 'current-password', autoFocus }) {
  const [ver, setVer] = useState(false);
  return (
    <label className="block">
      <span className="etiqueta">{etiqueta}</span>
      <div className="relative">
        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
        <input type={ver ? 'text' : 'password'} value={valor} onChange={(e) => onCambiar(e.target.value)} className="campo pl-10 pr-11" autoComplete={autoComplete} required minLength={6} autoFocus={autoFocus} />
        <button type="button" onClick={() => setVer((v) => !v)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-tinta-300 hover:text-tinta" aria-label={ver ? 'Ocultar contraseña' : 'Ver contraseña'}>
          {ver ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </label>
  );
}

/**
 * Inicio de sesión de clientes: primero pide correo o celular.
 * Si el celular no está registrado, pasa al registro; al registrarse queda con sesión iniciada.
 */
export default function AccesoCliente({ motivo, tipoInicial = null, onListo, onClose }) {
  const [tipo, setTipo] = useState(tipoInicial);
  const [paso, setPaso] = useState('identificar'); // identificar | clave | registro
  const [identificador, setIdentificador] = useState('');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [registro, setRegistro] = useState({ nombre: '', apellido: '', telefono: '', correo: '', clave: '', clave2: '' });
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState('');

  const continuar = async (e) => {
    e.preventDefault();
    setError(''); setTrabajando(true);
    try {
      const r = await identificar(identificador);
      if (r.registrado === false) {
        setRegistro((f) => ({ ...f, telefono: r.telefono }));
        setPaso('registro');
      } else {
        setCorreo(r.correo);
        setPaso('clave');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setTrabajando(false);
    }
  };

  const entrar = async (e) => {
    e.preventDefault();
    setError(''); setTrabajando(true);
    try {
      await iniciarSesion(correo, clave);
      notificar.exito('¡Hola de nuevo! 💜', { titulo: 'Sesión iniciada' });
      onListo();
    } catch (err) {
      setError(mensajeErrorCliente(err));
    } finally {
      setTrabajando(false);
    }
  };

  const recuperar = async () => {
    setError(''); setTrabajando(true);
    try {
      await recuperarClaveCliente(correo);
      notificar.exito(`Te enviamos un enlace a ${correo} para crear una contraseña nueva. Revisa también la carpeta de spam.`);
    } catch (err) {
      setError(mensajeErrorCliente(err));
    } finally {
      setTrabajando(false);
    }
  };

  const registrar = async (e) => {
    e.preventDefault();
    setError('');
    if (!telefonoValido(registro.telefono)) return setError('El celular debe tener 10 dígitos y empezar por 3.');
    if (!esCorreo(registro.correo)) return setError('Escribe un correo válido.');
    if (registro.clave.length < 6) return setError('La contraseña debe tener al menos 6 caracteres.');
    if (registro.clave !== registro.clave2) return setError('Las contraseñas no coinciden.');
    if (!tipo) return setError('Elige si quieres ser mayorista o hacer dropshipping.');
    setTrabajando(true);
    try {
      await registrarCliente(registro);
      notificar.exito('Tu cuenta quedó creada. Ahora completa tu perfil para enviar tu postulación. 🪐', { titulo: 'Cuenta creada' });
      onListo(tipo);
    } catch (err) {
      setError(mensajeErrorCliente(err));
    } finally {
      setTrabajando(false);
    }
  };

  const cambiarRegistro = (campo) => (e) => setRegistro((f) => ({ ...f, [campo]: e.target.value }));
  const volver = paso !== 'identificar' && (
    <button type="button" onClick={() => { setPaso('identificar'); setError(''); setClave(''); }} className="mb-3 inline-flex items-center gap-1 text-xs font-bold text-lavanda-600"><ArrowLeft className="h-3.5 w-3.5" /> Usar otro correo o celular</button>
  );

  const titulos = {
    identificar: ['Cuenta de socio', motivo || 'Mayoristas y dropshipping · entra con tu correo o celular'],
    clave: ['Escribe tu contraseña', correo],
    registro: ['Crea tu cuenta de socio', 'Para mayoristas y dropshippers'],
  };

  return (
    <HojaModal titulo={titulos[paso][0]} subtitulo={titulos[paso][1]} icono={UserRound} onClose={onClose} zIndex="z-[80]"
      pie={
        <button type="submit" form="acceso-cliente" disabled={trabajando} className="btn-primario w-full py-3.5 text-base">
          {trabajando ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : paso === 'identificar' ? 'Continuar' : paso === 'clave' ? 'Entrar' : 'Crear mi cuenta'}
        </button>
      }>
      <form id="acceso-cliente" onSubmit={paso === 'identificar' ? continuar : paso === 'clave' ? entrar : registrar} className="space-y-4 p-5">
        {volver}
        {paso === 'identificar' && (
          <>
            <label className="block">
              <span className="etiqueta">Correo o celular</span>
              <div className="relative">
                {esCorreo(identificador) || /[a-z@]/i.test(identificador)
                  ? <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
                  : <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />}
                <input value={identificador} onChange={(e) => setIdentificador(e.target.value)} className="campo pl-10" placeholder="3001234567 o tucorreo@gmail.com" autoComplete="username" required autoFocus />
              </div>
            </label>
            <p className="text-xs text-tinta-300">Esta cuenta es solo para mayoristas y dropshippers. Para comprar en la tienda no necesitas cuenta.</p>
            <button type="button" onClick={() => { setRegistro((f) => ({ ...f, telefono: telefonoValido(identificador) ? normalizarTelefono(identificador) : f.telefono, correo: esCorreo(identificador) ? identificador.trim() : f.correo })); setPaso('registro'); setError(''); }}
              className="w-full rounded-2xl border-2 border-dashed border-lavanda-200 py-3 text-sm font-bold text-lavanda-600 transition hover:bg-lavanda-50">
              ¿Primera vez? Crear cuenta
            </button>
          </>
        )}

        {paso === 'clave' && (
          <>
            <CampoClave valor={clave} onCambiar={setClave} autoFocus />
            <button type="button" onClick={recuperar} disabled={trabajando} className="text-xs font-bold text-lavanda-600 underline">Olvidé mi contraseña</button>
          </>
        )}

        {paso === 'registro' && (
          <>
            <div>
              <span className="etiqueta">¿Cómo quieres trabajar con Cosmos? *</span>
              <div className="grid grid-cols-2 gap-2" role="radiogroup">
                {[['mayorista', Package, 'Mayorista', 'Compro por cantidad para revender'], ['dropshipping', Rocket, 'Dropshipping', 'Vendo con mi tienda y mi link']].map(([id, Icono, t, d]) => (
                  <button key={id} type="button" role="radio" aria-checked={tipo === id} onClick={() => setTipo(id)}
                    className={`rounded-2xl border-2 p-3 text-left transition ${tipo === id ? 'border-tinta bg-lavanda-50 shadow-sticker-sm' : 'border-tinta-100 bg-white hover:border-tinta-300'}`}>
                    <Icono className="h-5 w-5 text-lavanda-500" />
                    <span className="mt-1 block font-display text-sm font-bold text-tinta">{t}</span>
                    <span className="block text-[11px] leading-snug text-tinta-500">{d}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="etiqueta">Nombre *</span><input value={registro.nombre} onChange={cambiarRegistro('nombre')} className="campo" required autoComplete="given-name" placeholder="Ej. Laura" /></label>
              <label className="block"><span className="etiqueta">Apellido *</span><input value={registro.apellido} onChange={cambiarRegistro('apellido')} className="campo" required autoComplete="family-name" placeholder="Ej. Pérez" /></label>
            </div>
            <label className="block"><span className="etiqueta">Celular / WhatsApp *</span><input type="tel" inputMode="numeric" value={registro.telefono} onChange={cambiarRegistro('telefono')} className="campo" required autoComplete="tel" placeholder="3001234567" /></label>
            <label className="block"><span className="etiqueta">Correo *</span><input type="email" value={registro.correo} onChange={cambiarRegistro('correo')} className="campo" required autoComplete="email" placeholder="tucorreo@gmail.com" /></label>
            <CampoClave valor={registro.clave} onCambiar={(v) => setRegistro((f) => ({ ...f, clave: v }))} etiqueta="Crea una contraseña (mínimo 6) *" autoComplete="new-password" />
            <CampoClave valor={registro.clave2} onCambiar={(v) => setRegistro((f) => ({ ...f, clave2: v }))} etiqueta="Repite la contraseña *" autoComplete="new-password" />
            <p className="text-xs text-tinta-300">Podrás entrar con tu celular o tu correo y esta contraseña.</p>
          </>
        )}

        {error && <p className="rounded-2xl border border-chicle-200 bg-chicle-50 p-3 text-sm font-semibold text-chicle-700">{error}</p>}
      </form>
    </HojaModal>
  );
}

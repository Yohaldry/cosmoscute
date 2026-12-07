// Pantalla de inicio de sesión del panel: correo + contraseña y recuperación de contraseña.
import { useState } from 'react';
import { Lock, Mail, KeyRound, Eye, EyeOff, ArrowLeft, Send, AlertTriangle } from 'lucide-react';
import Logo from '../../components/ui/Logo';
import { CieloEstrellado, Planeta, Luna } from '../../components/ui/Cosmos';
import { iniciarSesion, recuperarClave, mensajeError } from '../../lib/auth';

export default function PantallaAcceso({ aviso = '' }) {
  const [modo, setModo] = useState('entrar'); // 'entrar' | 'recuperar'
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const entrar = async (e) => {
    e.preventDefault();
    setEnviando(true); setError('');
    try {
      await iniciarSesion(email, clave);
    } catch (err) {
      setError(mensajeError(err));
      setClave('');
    } finally {
      setEnviando(false);
    }
  };

  const recuperar = async (e) => {
    e.preventDefault();
    setEnviando(true); setError('');
    try {
      await recuperarClave(email);
      setEnviado(true);
    } catch (err) {
      // Por seguridad no se revela si el correo existe o no
      if (err?.code === 'auth/user-not-found') setEnviado(true);
      else setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="bg-galaxia relative flex min-h-dvh items-center justify-center overflow-hidden px-4">
      <CieloEstrellado />
      <Planeta className="pointer-events-none absolute left-[6%] top-[10%] hidden h-28 w-28 animate-flotar sm:block" />
      <Luna className="pointer-events-none absolute bottom-[12%] right-[10%] hidden h-16 w-16 animate-float sm:block" />

      <div className="relative w-full max-w-sm animate-zoom-in">
        <span className="washi washi-lavanda -top-3 left-10 -rotate-6" />
        <span className="washi washi-chicle -top-3 right-10 rotate-6" />
        <div className="rounded-4xl border-2 border-tinta bg-white p-7 shadow-aura sm:p-8">
          <div className="flex justify-center"><Logo tamano="lg" subtitulo="panel de administración" /></div>

          {aviso && (
            <p className="mt-5 flex items-start gap-2 rounded-2xl bg-durazno-100 px-3 py-2.5 text-xs font-bold text-durazno-500">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {aviso}
            </p>
          )}

          {modo === 'entrar' ? (
            <>
              <div className="mt-6 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-lavanda-100 text-lavanda-600"><KeyRound className="h-5 w-5" /></span>
                <h1 className="mt-3 text-2xl font-bold text-tinta">¡Hola de nuevo! 👋</h1>
                <p className="text-sm text-tinta-500">Inicia sesión con tu cuenta del equipo.</p>
              </div>

              <form onSubmit={entrar} className="mt-6 space-y-3">
                <div>
                  <label className="etiqueta" htmlFor="acceso-email">Correo</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
                    <input id="acceso-email" type="email" autoComplete="username" value={email}
                      onChange={(e) => { setEmail(e.target.value); setError(''); }}
                      placeholder="tucorreo@ejemplo.com" className="campo pl-10" required autoFocus />
                  </div>
                </div>
                <div>
                  <label className="etiqueta" htmlFor="acceso-clave">Contraseña</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
                    <input id="acceso-clave" type={verClave ? 'text' : 'password'} autoComplete="current-password" value={clave}
                      onChange={(e) => { setClave(e.target.value); setError(''); }}
                      placeholder="••••••••" className={`campo pl-10 pr-11 ${error ? 'animate-shake border-red-300 bg-red-50' : ''}`} required />
                    <button type="button" onClick={() => setVerClave((v) => !v)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-xl text-tinta-300 hover:bg-tinta-50 hover:text-tinta-500" aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                      {verClave ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {error && <p className="text-center text-sm font-bold text-red-500 animate-fade-in">{error}</p>}
                <button type="submit" disabled={enviando} className="btn-primario w-full py-3.5 text-base disabled:opacity-60">
                  <Lock className="h-4 w-4" /> {enviando ? 'Entrando…' : 'Entrar al panel'}
                </button>
                <button type="button" onClick={() => { setModo('recuperar'); setError(''); setEnviado(false); }} className="w-full text-center text-xs font-bold text-lavanda-600 hover:underline">
                  ¿Olvidaste tu contraseña?
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mt-6 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-chicle-100 text-chicle-600"><Mail className="h-5 w-5" /></span>
                <h1 className="mt-3 text-2xl font-bold text-tinta">Recuperar contraseña</h1>
                <p className="text-sm text-tinta-500">Te enviaremos un enlace a tu correo para crear una nueva.</p>
              </div>
              {enviado ? (
                <div className="mt-6 space-y-4 text-center">
                  <p className="rounded-2xl bg-menta-50 px-3 py-3 text-sm font-bold text-menta-600">
                    📬 Si el correo pertenece a una cuenta del equipo, te llegará el enlace en unos minutos. Revisa también la carpeta de spam.
                  </p>
                  <button type="button" onClick={() => setModo('entrar')} className="btn-suave w-full"><ArrowLeft className="h-4 w-4" /> Volver a iniciar sesión</button>
                </div>
              ) : (
                <form onSubmit={recuperar} className="mt-6 space-y-3">
                  <div>
                    <label className="etiqueta" htmlFor="recuperar-email">Correo de tu cuenta</label>
                    <input id="recuperar-email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }}
                      placeholder="tucorreo@ejemplo.com" className="campo" required autoFocus />
                  </div>
                  {error && <p className="text-center text-sm font-bold text-red-500">{error}</p>}
                  <button type="submit" disabled={enviando} className="btn-primario w-full py-3 disabled:opacity-60">
                    <Send className="h-4 w-4" /> {enviando ? 'Enviando…' : 'Enviar enlace'}
                  </button>
                  <button type="button" onClick={() => { setModo('entrar'); setError(''); }} className="w-full text-center text-xs font-bold text-tinta-500 hover:underline">
                    ← Volver
                  </button>
                </form>
              )}
            </>
          )}
        </div>
        <p className="mt-5 text-center text-xs font-semibold text-lavanda-200">Carolina Torres · Cosmos Cute 🪐</p>
      </div>
    </div>
  );
}

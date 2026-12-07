// Equipo y seguridad: cuentas del equipo (crear, habilitar, inhabilitar, recuperar contraseña)
// y dispositivos con sesión abierta en el panel (ver, expulsar o mantener).
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, doc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import {
  ShieldCheck, UserPlus, Users, MonitorSmartphone, Smartphone, Laptop, Tablet, LogOut, Mail,
  UserCheck, UserX, Crown, BadgeCheck, Eye, EyeOff,
} from 'lucide-react';
import { db } from '../../firebase';
import HojaModal from '../../components/ui/HojaModal';
import { notificar, confirmar } from '../../components/ui/Notificaciones';
import { crearEmpleado, recuperarClave, mensajeError, useSesionActual } from '../../lib/auth';

const EN_LINEA_MS = 2.5 * 60_000;

const fechaMs = (v) => (v?.toMillis ? v.toMillis() : v?.seconds ? v.seconds * 1000 : 0);
const hace = (ms) => {
  if (!ms) return '—';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'hace un momento';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
};
const fechaLarga = (ms) => (ms ? new Date(ms).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

function useLista(nombre) {
  const [lista, setLista] = useState([]);
  useEffect(() => onSnapshot(collection(db, nombre), (s) => setLista(s.docs.map((d) => ({ id: d.id, ...d.data() })))), [nombre]);
  return lista;
}

// Fuerza un re-render cada 30 s para que "en línea / hace X min" se mantenga al día
function useReloj(ms = 30_000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]);
}

const IconoDispositivo = ({ tipo, className }) => {
  const I = tipo === 'movil' ? Smartphone : tipo === 'tablet' ? Tablet : Laptop;
  return <I className={className} />;
};

export default function Equipo() {
  useReloj();
  const { usuario, sesionId } = useSesionActual();
  const usuarios = useLista('usuarios');
  const sesiones = useLista('sesiones_admin');
  const [creando, setCreando] = useState(false);

  const sesionesOrdenadas = useMemo(
    () => [...sesiones].sort((a, b) => fechaMs(b.ultimaActividad) - fechaMs(a.ultimaActividad)),
    [sesiones],
  );
  const enLinea = (s) => Date.now() - fechaMs(s.ultimaActividad) < EN_LINEA_MS;
  const activasAhora = sesionesOrdenadas.filter(enLinea).length;

  const expulsar = async (s) => {
    const esta = s.id === sesionId;
    const ok = await confirmar({
      titulo: esta ? '¿Cerrar tu propia sesión?' : '¿Expulsar este dispositivo?',
      mensaje: `${s.nombre || s.email} · ${s.so} · ${s.navegador}. ${esta ? 'Saldrás del panel en este dispositivo.' : 'Tendrá que volver a iniciar sesión.'}`,
      textoConfirmar: 'Expulsar', peligro: true,
    });
    if (!ok) return;
    await deleteDoc(doc(db, 'sesiones_admin', s.id));
    notificar.exito('Sesión cerrada');
  };

  const expulsarOtras = async () => {
    const otras = sesiones.filter((s) => s.id !== sesionId);
    if (!otras.length) return notificar.info('No hay otras sesiones abiertas');
    const ok = await confirmar({
      titulo: 'Cerrar todas las demás sesiones',
      mensaje: `Se cerrarán ${otras.length} sesión(es). Solo quedará abierta la de este dispositivo.`,
      textoConfirmar: 'Cerrar todas', peligro: true,
    });
    if (!ok) return;
    const lote = writeBatch(db);
    otras.forEach((s) => lote.delete(doc(db, 'sesiones_admin', s.id)));
    await lote.commit();
    notificar.exito('Se cerraron las demás sesiones');
  };

  const cambiarActivo = async (u) => {
    const activar = u.activo === false;
    const ok = await confirmar({
      titulo: activar ? `¿Habilitar a ${u.nombre || u.email}?` : `¿Inhabilitar a ${u.nombre || u.email}?`,
      mensaje: activar ? 'Podrá volver a iniciar sesión en el panel.' : 'Se cerrarán todas sus sesiones al instante y no podrá entrar hasta que la habilites.',
      textoConfirmar: activar ? 'Habilitar' : 'Inhabilitar', peligro: !activar,
    });
    if (!ok) return;
    await updateDoc(doc(db, 'usuarios', u.id), { activo: activar });
    if (!activar) {
      const lote = writeBatch(db);
      sesiones.filter((s) => s.uid === u.id).forEach((s) => lote.delete(doc(db, 'sesiones_admin', s.id)));
      await lote.commit();
    }
    notificar.exito(activar ? 'Cuenta habilitada' : 'Cuenta inhabilitada');
  };

  const enviarRecuperacion = async (u) => {
    try {
      await recuperarClave(u.email);
      notificar.exito(`Enlace enviado a ${u.email}`);
    } catch (e) {
      notificar.error(mensajeError(e));
    }
  };

  const usuariosOrdenados = [...usuarios].sort((a, b) => (a.rol === b.rol ? (a.nombre || a.email).localeCompare(b.nombre || b.email) : a.rol === 'admin' ? -1 : 1));

  return (
    <div className="scroll-suave flex-1 space-y-5 overflow-y-auto p-3 sm:p-5">
      {/* Resumen */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Tarjeta icono={Users} tono="bg-lavanda-100 text-lavanda-600" valor={usuarios.filter((u) => u.activo !== false).length} texto="Cuentas activas" />
        <Tarjeta icono={MonitorSmartphone} tono="bg-cielo-100 text-cielo-400" valor={sesiones.length} texto="Dispositivos con sesión" />
        <Tarjeta icono={BadgeCheck} tono="bg-menta-100 text-menta-600" valor={activasAhora} texto="En línea ahora" />
      </div>

      {/* Sesiones */}
      <section className="rounded-3xl border-2 border-tinta/10 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-tinta-50 px-4 py-3">
          <MonitorSmartphone className="h-5 w-5 text-cielo-400" />
          <h2 className="flex-1 text-base font-bold text-tinta">Sesiones abiertas en el panel</h2>
          <button onClick={expulsarOtras} className="btn-suave px-3 py-1.5 text-xs"><LogOut className="h-3.5 w-3.5" /> Cerrar todas excepto esta</button>
        </div>
        <ul className="divide-y divide-tinta-50">
          {sesionesOrdenadas.length === 0 && <li className="px-4 py-6 text-center text-sm text-tinta-300">No hay sesiones registradas.</li>}
          {sesionesOrdenadas.map((s) => {
            const online = enLinea(s);
            const esta = s.id === sesionId;
            return (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${s.rol === 'admin' ? 'bg-lavanda-100 text-lavanda-600' : 'bg-durazno-100 text-durazno-500'}`}>
                  <IconoDispositivo tipo={s.tipo} className="h-5 w-5" />
                  <span className={`absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white ${online ? 'bg-menta-500 animate-pulse' : 'bg-tinta-200'}`} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-tinta">
                    {s.nombre || s.email}
                    {esta && <span className="ml-1.5 rounded-full bg-menta-100 px-1.5 py-0.5 align-middle text-[9px] font-extrabold uppercase text-menta-600">Este dispositivo</span>}
                  </p>
                  <p className="truncate text-xs text-tinta-500">
                    {s.so} · {s.navegador} · <span className={online ? 'font-bold text-menta-600' : ''}>{online ? 'En línea' : `Activa ${hace(fechaMs(s.ultimaActividad))}`}</span>
                  </p>
                  <p className="truncate text-[11px] text-tinta-300">Inició: {fechaLarga(fechaMs(s.inicio))}</p>
                </div>
                <button onClick={() => expulsar(s)} className="shrink-0 rounded-xl bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-500 transition hover:bg-red-100">Expulsar</button>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-tinta-50 px-4 py-2.5 text-[11px] text-tinta-300">
          Las sesiones que no expulses se mantienen abiertas. Un dispositivo aparece “en línea” si usó el panel en los últimos 2 minutos.
        </p>
      </section>

      {/* Cuentas */}
      <section className="rounded-3xl border-2 border-tinta/10 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-tinta-50 px-4 py-3">
          <Users className="h-5 w-5 text-lavanda-500" />
          <h2 className="flex-1 text-base font-bold text-tinta">Cuentas del equipo</h2>
          <button onClick={() => setCreando(true)} className="btn-primario px-3 py-1.5 text-xs"><UserPlus className="h-3.5 w-3.5" /> Nuevo empleado</button>
        </div>
        <ul className="divide-y divide-tinta-50">
          {usuariosOrdenados.map((u) => {
            const yo = u.id === usuario?.uid;
            const activo = u.activo !== false;
            const nSesiones = sesiones.filter((s) => s.uid === u.id).length;
            return (
              <li key={u.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${activo ? '' : 'opacity-60'}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${u.rol === 'admin' ? 'bg-lavanda-100 text-lavanda-600' : 'bg-durazno-100 text-durazno-500'}`}>
                  {u.rol === 'admin' ? <Crown className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-tinta">
                    {u.nombre || 'Sin nombre'} {yo && <span className="text-xs font-semibold text-tinta-300">(tú)</span>}
                  </p>
                  <p className="truncate text-xs text-tinta-500">{u.email}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${u.rol === 'admin' ? 'bg-lavanda-100 text-lavanda-600' : 'bg-durazno-100 text-durazno-500'}`}>{u.rol === 'admin' ? 'Administrador' : 'Empleado'}</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${activo ? 'bg-menta-100 text-menta-600' : 'bg-red-50 text-red-500'}`}>{activo ? 'Habilitada' : 'Inhabilitada'}</span>
                    {nSesiones > 0 && <span className="rounded-full bg-cielo-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-cielo-400">{nSesiones} dispositivo{nSesiones > 1 ? 's' : ''}</span>}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => enviarRecuperacion(u)} className="grid h-9 w-9 place-items-center rounded-xl bg-tinta-50 text-tinta-500 transition hover:bg-lavanda-50 hover:text-lavanda-600" title="Enviar enlace para cambiar la contraseña" aria-label={`Enviar enlace de contraseña a ${u.email}`}>
                    <Mail className="h-4 w-4" />
                  </button>
                  {!yo && (
                    <button onClick={() => cambiarActivo(u)} className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${activo ? 'bg-red-50 text-red-500 hover:bg-red-100' : 'bg-menta-50 text-menta-600 hover:bg-menta-100'}`}>
                      {activo ? <><UserX className="h-3.5 w-3.5" /> Inhabilitar</> : <><UserCheck className="h-3.5 w-3.5" /> Habilitar</>}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-3xl bg-lavanda-50 px-4 py-3 text-xs text-tinta-500">
        <p className="font-bold text-lavanda-600">¿Qué puede ver un empleado?</p>
        <p className="mt-1">Inventario (sin costos ni ganancias), cargos y descargos, historial de movimientos, pedidos (sin teléfono, correo ni dirección del cliente), crear pedidos internos, bingo y banners. No ve Caja y finanzas, Estadísticas ni esta sección, y no puede borrar productos, cambiar precios ni editar o cancelar pedidos.</p>
      </section>

      {creando && <FormularioEmpleado onClose={() => setCreando(false)} />}
    </div>
  );
}

function Tarjeta({ icono: Icono, tono, valor, texto }) {
  return (
    <div className="rounded-3xl border-2 border-tinta/10 bg-white p-3">
      <span className={`grid h-8 w-8 place-items-center rounded-xl ${tono}`}><Icono className="h-4 w-4" /></span>
      <p className="mt-2 text-2xl font-bold leading-none text-tinta">{valor}</p>
      <p className="mt-1 text-[11px] font-semibold leading-tight text-tinta-500">{texto}</p>
    </div>
  );
}

function FormularioEmpleado({ onClose }) {
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [rol, setRol] = useState('empleado');
  const [ver, setVer] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    if (clave.length < 6) return notificar.aviso('La contraseña debe tener al menos 6 caracteres.');
    setGuardando(true);
    try {
      await crearEmpleado({ nombre, email, clave, rol });
      notificar.exito(`Cuenta creada para ${nombre}`);
      onClose();
    } catch (err) {
      notificar.error(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <HojaModal titulo="Nueva cuenta del equipo" subtitulo="Podrá entrar al panel con su correo y contraseña" icono={UserPlus} onClose={onClose}>
      <form onSubmit={guardar} className="space-y-3">
        <div>
          <label className="etiqueta">Nombre</label>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} className="campo" placeholder="Ej. Laura Gómez" required />
        </div>
        <div>
          <label className="etiqueta">Correo</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="campo" placeholder="correo@ejemplo.com" autoComplete="off" required />
        </div>
        <div>
          <label className="etiqueta">Contraseña inicial</label>
          <div className="relative">
            <input type={ver ? 'text' : 'password'} value={clave} onChange={(e) => setClave(e.target.value)} className="campo pr-11" placeholder="Mínimo 6 caracteres" autoComplete="new-password" required />
            <button type="button" onClick={() => setVer((v) => !v)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-xl text-tinta-300 hover:bg-tinta-50" aria-label={ver ? 'Ocultar' : 'Mostrar'}>
              {ver ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-tinta-300">La persona puede cambiarla luego con “¿Olvidaste tu contraseña?”.</p>
        </div>
        <div>
          <label className="etiqueta">Rol</label>
          <div className="grid grid-cols-2 gap-2">
            {[['empleado', 'Empleado', 'Acceso limitado'], ['admin', 'Administrador', 'Acceso total']].map(([id, t, d]) => (
              <button type="button" key={id} onClick={() => setRol(id)}
                className={`rounded-2xl border-2 px-3 py-2 text-left transition ${rol === id ? 'border-lavanda-500 bg-lavanda-50' : 'border-tinta-100 bg-white hover:border-lavanda-200'}`}>
                <p className="text-sm font-bold text-tinta">{t}</p>
                <p className="text-[11px] text-tinta-500">{d}</p>
              </button>
            ))}
          </div>
        </div>
        <button type="submit" disabled={guardando} className="btn-primario w-full py-3 disabled:opacity-60">
          <UserPlus className="h-4 w-4" /> {guardando ? 'Creando…' : 'Crear cuenta'}
        </button>
      </form>
    </HojaModal>
  );
}

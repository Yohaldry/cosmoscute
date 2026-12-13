import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { lazyConReintento } from '../../lib/actualizacion';
import { cargarAuth, haySesionGuardada, leerPerfil, cerrarSesionCliente, faltantesSocio } from '../../lib/clientes';
import { notificar } from '../ui/Notificaciones';

const AccesoCliente = lazyConReintento(() => import('./AccesoCliente'));
const PerfilCliente = lazyConReintento(() => import('./PerfilCliente'));
const Postulacion = lazyConReintento(() => import('./Postulacion'));

const SesionClienteContext = createContext(null);

export function SesionClienteProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(haySesionGuardada());
  const [acceso, setAcceso] = useState(null); // { motivo, resolver }
  const [edicion, setEdicion] = useState(null); // { requisito, mensaje, resolver }
  const [postulacion, setPostulacion] = useState(null); // { tipo, perfil, resolver }
  const perfilRef = useRef(null);
  const usuarioRef = useRef(null);
  const escuchando = useRef(false);

  const cargarPerfil = useCallback(async (uid) => {
    const p = uid ? await leerPerfil(uid).catch(() => null) : null;
    perfilRef.current = p;
    setPerfil(p);
    return p;
  }, []);

  // Escucha la sesión de Firebase (solo carga el módulo de autenticación si hace falta)
  const escuchar = useCallback(async () => {
    if (escuchando.current) return;
    escuchando.current = true;
    const { m, auth } = await cargarAuth();
    await new Promise((listo) => {
      m.onAuthStateChanged(auth, async (u) => {
        usuarioRef.current = u;
        setUsuario(u);
        await cargarPerfil(u?.uid);
        setCargando(false);
        listo();
      });
    });
  }, [cargarPerfil]);

  useEffect(() => {
    if (haySesionGuardada()) escuchar().catch(() => setCargando(false));
  }, [escuchar]);

  /** Abre el inicio de sesión / registro de socios. Resuelve false, o true / el tipo elegido al registrarse. */
  const abrirAcceso = useCallback((motivo = '', tipoInicial = null) => new Promise((resolver) => {
    escuchar().catch(() => {});
    setAcceso({ motivo, tipoInicial, resolver });
  }), [escuchar]);

  /** Abre el perfil. Con requisito ('compra' | 'socio') no deja continuar hasta completarlo. */
  const abrirPerfil = useCallback((opciones = {}) => new Promise((resolver) => {
    setEdicion({ ...opciones, resolver });
  }), []);

  const asegurarSesion = useCallback(async (motivo) => {
    if (usuarioRef.current) return true;
    return abrirAcceso(motivo);
  }, [abrirAcceso]);

  const requerirSocio = useCallback(async () => {
    if (!(await asegurarSesion('Para postularte inicia sesión o crea tu cuenta.'))) return null;
    let p = perfilRef.current || (await cargarPerfil(usuarioRef.current?.uid));
    const falta = faltantesSocio(p);
    if (falta.length) {
      const ok = await abrirPerfil({ requisito: 'socio', mensaje: `Para postularte completa: ${falta.join(', ')}.` });
      if (!ok) return null;
      p = perfilRef.current;
      if (faltantesSocio(p).length) return null;
    }
    return p;
  }, [asegurarSesion, cargarPerfil, abrirPerfil]);

  /**
   * Registro / postulación de un socio: cuenta (eligiendo mayorista o dropshipping) → perfil completo
   * → términos y postulación. Resuelve el tipo postulado o null.
   */
  const unirseComoSocio = useCallback(async (tipoSugerido) => {
    let tipo = tipoSugerido;
    if (!usuarioRef.current) {
      const r = await abrirAcceso('Crea tu cuenta de socio o entra con la tuya', tipoSugerido);
      if (!r) return null;
      if (typeof r === 'string') tipo = r;
      const p = perfilRef.current;
      // Si ya era socio de ese tipo no hace falta postular
      if (p?.[tipo === 'mayorista' ? 'mayorista' : 'dropshipper']) return tipo;
    }
    const p = await requerirSocio();
    if (!p) return null;
    const enviada = await new Promise((resolver) => setPostulacion({ tipo, perfil: p, resolver }));
    return enviada ? tipo : null;
  }, [abrirAcceso, requerirSocio]);

  const salir = useCallback(async () => {
    await cerrarSesionCliente();
    usuarioRef.current = null; perfilRef.current = null;
    setUsuario(null); setPerfil(null);
    notificar.info('Cerraste sesión. ¡Vuelve pronto! 💜');
  }, []);

  const terminarAcceso = async (ok) => {
    const r = acceso?.resolver;
    if (ok) {
      // espera a que el perfil quede cargado antes de seguir con la compra
      const { auth } = await cargarAuth();
      usuarioRef.current = auth.currentUser;
      setUsuario(auth.currentUser);
      await cargarPerfil(auth.currentUser?.uid);
    }
    setAcceso(null);
    r?.(ok);
  };

  const terminarEdicion = async (ok) => {
    const r = edicion?.resolver;
    if (ok) await cargarPerfil(usuarioRef.current?.uid);
    setEdicion(null);
    r?.(ok);
  };

  const valor = useMemo(() => ({
    usuario, perfil, cargando,
    esMayorista: perfil?.mayorista === true,
    esDropshipper: perfil?.dropshipper === true,
    abrirAcceso, abrirPerfil, requerirSocio, unirseComoSocio, salir,
    recargarPerfil: () => cargarPerfil(usuarioRef.current?.uid),
  }), [usuario, perfil, cargando, abrirAcceso, abrirPerfil, requerirSocio, unirseComoSocio, salir, cargarPerfil]);

  return (
    <SesionClienteContext.Provider value={valor}>
      {children}
      <Suspense fallback={null}>
        {acceso && <AccesoCliente motivo={acceso.motivo} tipoInicial={acceso.tipoInicial} onListo={(tipo) => terminarAcceso(tipo || true)} onClose={() => terminarAcceso(false)} />}
        {postulacion && usuario && (
          <Postulacion tipo={postulacion.tipo} perfil={postulacion.perfil} uid={usuario.uid}
            onClose={() => { postulacion.resolver(false); setPostulacion(null); }}
            onEnviada={() => { postulacion.resolver(true); setPostulacion(null); }} />
        )}
        {edicion && usuario && (
          <PerfilCliente uid={usuario.uid} perfil={perfil} requisito={edicion.requisito} conDireccion={edicion.conDireccion !== false}
            mensaje={edicion.mensaje} onGuardado={() => terminarEdicion(true)} onClose={() => terminarEdicion(false)} />
        )}
      </Suspense>
    </SesionClienteContext.Provider>
  );
}

export const useSesionCliente = () => useContext(SesionClienteContext);

import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { lazyConReintento } from '../../lib/actualizacion';
import { cargarAuth, haySesionGuardada, leerPerfil, cerrarSesionCliente, faltantesCompra, faltantesSocio } from '../../lib/clientes';
import { notificar } from '../ui/Notificaciones';

const AccesoCliente = lazyConReintento(() => import('./AccesoCliente'));
const PerfilCliente = lazyConReintento(() => import('./PerfilCliente'));

const SesionClienteContext = createContext(null);

export function SesionClienteProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(haySesionGuardada());
  const [acceso, setAcceso] = useState(null); // { motivo, resolver }
  const [edicion, setEdicion] = useState(null); // { requisito, mensaje, resolver }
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

  /** Abre el inicio de sesión / registro. Resuelve true si quedó con sesión. */
  const abrirAcceso = useCallback((motivo = '') => new Promise((resolver) => {
    escuchar().catch(() => {});
    setAcceso({ motivo, resolver });
  }), [escuchar]);

  /** Abre el perfil. Con requisito ('compra' | 'socio') no deja continuar hasta completarlo. */
  const abrirPerfil = useCallback((opciones = {}) => new Promise((resolver) => {
    setEdicion({ ...opciones, resolver });
  }), []);

  const asegurarSesion = useCallback(async (motivo) => {
    if (usuarioRef.current) return true;
    return abrirAcceso(motivo);
  }, [abrirAcceso]);

  /** Antes de comprar: sesión iniciada y perfil con lo mínimo. Devuelve el perfil o null. */
  const requerirCompra = useCallback(async ({ conDireccion = true, motivo = 'Para finalizar tu compra inicia sesión o crea tu cuenta.' } = {}) => {
    if (!(await asegurarSesion(motivo))) return null;
    let p = perfilRef.current || (await cargarPerfil(usuarioRef.current?.uid));
    const falta = faltantesCompra(p, { conDireccion });
    if (falta.length) {
      const ok = await abrirPerfil({ requisito: 'compra', conDireccion, mensaje: `Para comprar completa: ${falta.join(', ')}.` });
      if (!ok) return null;
      p = perfilRef.current;
      if (faltantesCompra(p, { conDireccion }).length) return null;
    }
    return p;
  }, [asegurarSesion, cargarPerfil, abrirPerfil]);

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
    abrirAcceso, abrirPerfil, requerirCompra, requerirSocio, salir,
    recargarPerfil: () => cargarPerfil(usuarioRef.current?.uid),
  }), [usuario, perfil, cargando, abrirAcceso, abrirPerfil, requerirCompra, requerirSocio, salir, cargarPerfil]);

  return (
    <SesionClienteContext.Provider value={valor}>
      {children}
      <Suspense fallback={null}>
        {acceso && <AccesoCliente motivo={acceso.motivo} onListo={() => terminarAcceso(true)} onClose={() => terminarAcceso(false)} />}
        {edicion && usuario && (
          <PerfilCliente uid={usuario.uid} perfil={perfil} requisito={edicion.requisito} conDireccion={edicion.conDireccion !== false}
            mensaje={edicion.mensaje} onGuardado={() => terminarEdicion(true)} onClose={() => terminarEdicion(false)} />
        )}
      </Suspense>
    </SesionClienteContext.Provider>
  );
}

export const useSesionCliente = () => useContext(SesionClienteContext);

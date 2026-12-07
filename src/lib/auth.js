// Inicio de sesión del panel con Firebase Authentication.
// Cada persona tiene un perfil en "usuarios/{uid}" con su rol ("admin" o "empleado") y si está activa.
// Cada dispositivo con sesión abierta queda registrado en "sesiones_admin" para que el administrador
// pueda verlo y cerrarlo a distancia.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  createUserWithEmailAndPassword, setPersistence, browserLocalPersistence,
} from 'firebase/auth';
import { doc, onSnapshot, setDoc, updateDoc, deleteDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import { app } from '../firebaseApp';
import { db } from '../firebase';

export const auth = getAuth(app);
auth.languageCode = 'es';
setPersistence(auth, browserLocalPersistence).catch(() => {});

const CLAVE_SESION = 'cosmos_sesion_panel_id';
const LATIDO_MS = 60_000;

/* ─────────────────────────── Permisos ─────────────────────────── */

// Secciones del panel que puede abrir cada rol
export const SECCIONES_POR_ROL = {
  admin: null, // todas
  empleado: ['bingo-productos', 'inventario-general', 'movimientos', 'pedidos', 'pedidos-internos', 'banners-promociones'],
};

/**
 * Qué puede hacer cada rol dentro de las secciones.
 * El empleado no ve datos de contacto de clientes, costos, ganancias, caja ni estadísticas,
 * y no puede borrar ni cambiar precios.
 */
const PERMISOS = {
  admin: () => true,
  empleado: (p) => [
    'inventario.ver', 'inventario.movimientos',
    'pedidos.ver', 'pedidos.estado',
    'internos.crear', 'combos.ver',
    'bingo.gestionar', 'banners.gestionar',
  ].includes(p),
};

export const puedeRol = (rol, permiso) => Boolean(PERMISOS[rol]?.(permiso));
export const seccionPermitida = (rol, seccion) => rol === 'admin' || Boolean(SECCIONES_POR_ROL[rol]?.includes(seccion));

/* ─────────────────────────── Contexto de sesión ─────────────────────────── */

export const SesionContext = createContext({ usuario: null, perfil: null, rol: null, esAdmin: false, puede: () => false, sesionId: null });
export const useSesionActual = () => useContext(SesionContext);

/** Datos del dispositivo para la lista de sesiones. */
function describirDispositivo() {
  const ua = navigator.userAgent || '';
  const so = /iPhone|iPad|iPod/.test(ua) ? (/iPad/.test(ua) ? 'iPad' : 'iPhone')
    : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Otro';
  const navegador = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const tipo = /Mobi|iPhone|Android(?!.*Tablet)/.test(ua) ? 'movil' : /iPad|Tablet/.test(ua) ? 'tablet' : 'computador';
  return { so, navegador, tipo };
}

const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/**
 * Estado de la sesión del panel.
 * estado: 'cargando' | 'fuera' | 'dentro'
 * Si el perfil se inhabilita o el administrador cierra esta sesión, se sale solo.
 */
export function useSesionPanel() {
  const [estado, setEstado] = useState({ estado: 'cargando', usuario: null, perfil: null, aviso: '' });
  const sesionId = useRef(null);
  const saliendo = useRef(false);

  useEffect(() => {
    let quitarPerfil = () => {};
    let quitarSesion = () => {};
    let latido = null;

    const limpiar = () => { quitarPerfil(); quitarSesion(); clearInterval(latido); };

    const salir = async (aviso) => {
      if (saliendo.current) return;
      saliendo.current = true;
      limpiar();
      await signOut(auth).catch(() => {});
      try { localStorage.removeItem(CLAVE_SESION); } catch { /* sin almacenamiento */ }
      setEstado({ estado: 'fuera', usuario: null, perfil: null, aviso });
      saliendo.current = false;
    };

    const quitarAuth = onAuthStateChanged(auth, (usuario) => {
      limpiar();
      if (!usuario) {
        setEstado((e) => ({ estado: 'fuera', usuario: null, perfil: null, aviso: e.aviso }));
        return;
      }
      let sesionLista = false;
      quitarPerfil = onSnapshot(doc(db, 'usuarios', usuario.uid), async (snap) => {
        const perfil = snap.exists() ? snap.data() : null;
        if (!perfil) return salir('Tu cuenta no tiene acceso al panel. Pídele acceso al administrador.');
        if (perfil.activo === false) return salir('Tu cuenta está inhabilitada. Habla con el administrador.');

        if (!sesionLista) {
          sesionLista = true;
          // Registra (o retoma) este dispositivo en la lista de sesiones
          let id = null;
          try { id = localStorage.getItem(CLAVE_SESION); } catch { /* sin almacenamiento */ }
          const ref = id ? doc(db, 'sesiones_admin', id) : null;
          const existente = ref ? await getDoc(ref).catch(() => null) : null;
          if (!existente?.exists() || existente.data().uid !== usuario.uid) {
            if (id && existente && !existente.exists()) return salir('Tu sesión fue cerrada desde otro dispositivo.');
            id = nuevoId();
            try { localStorage.setItem(CLAVE_SESION, id); } catch { /* sin almacenamiento */ }
            try {
              await setDoc(doc(db, 'sesiones_admin', id), {
                uid: usuario.uid, email: usuario.email, nombre: perfil.nombre || '', rol: perfil.rol,
                ...describirDispositivo(), inicio: serverTimestamp(), ultimaActividad: serverTimestamp(),
              });
            } catch {
              return salir('No se pudo registrar este dispositivo. Intenta de nuevo.');
            }
          }
          sesionId.current = id;
          // Si el administrador borra esta sesión, este dispositivo sale al instante
          quitarSesion = onSnapshot(doc(db, 'sesiones_admin', id), (s) => {
            if (!s.exists() && !s.metadata.hasPendingWrites) salir('Un administrador cerró tu sesión en este dispositivo.');
          }, () => salir('Un administrador cerró tu sesión en este dispositivo.')); // sin permiso = sesión borrada
          const latir = () => updateDoc(doc(db, 'sesiones_admin', id), { ultimaActividad: serverTimestamp() })
            .catch(() => salir('Tu sesión fue cerrada.'));
          latir();
          latido = setInterval(() => { if (document.visibilityState === 'visible') latir(); }, LATIDO_MS);
        }
        setEstado({ estado: 'dentro', usuario, perfil: { rol: 'empleado', ...perfil }, aviso: '' });
      }, () => salir('No se pudo verificar tu cuenta. Intenta de nuevo.'));
    });

    return () => { quitarAuth(); limpiar(); };
  }, []);

  const cerrarSesion = async () => {
    const id = sesionId.current;
    sesionId.current = null;
    if (id) await deleteDoc(doc(db, 'sesiones_admin', id)).catch(() => {});
    try { localStorage.removeItem(CLAVE_SESION); } catch { /* sin almacenamiento */ }
    await signOut(auth);
  };

  return { ...estado, sesionId: sesionId.current, cerrarSesion };
}

/* ─────────────────────────── Acciones ─────────────────────────── */

const MENSAJES_ERROR = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'Correo o contraseña incorrectos.',
  'auth/invalid-email': 'El correo no es válido.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
  'auth/network-request-failed': 'Sin conexión. Revisa tu internet.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese correo.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/operation-not-allowed': 'El inicio de sesión con correo no está habilitado en Firebase.',
  'auth/user-disabled': 'Esta cuenta está deshabilitada.',
};
export const mensajeError = (e) => MENSAJES_ERROR[e?.code] || 'Algo salió mal. Intenta de nuevo.';

export const iniciarSesion = (email, clave) => signInWithEmailAndPassword(auth, email.trim(), clave);
export const recuperarClave = (email) => sendPasswordResetEmail(auth, email.trim(), { url: `${window.location.origin}/admin` });

/**
 * Crea la cuenta de un empleado sin cerrar la sesión del administrador:
 * se usa una instancia secundaria de Firebase solo para crear el usuario.
 */
export async function crearEmpleado({ email, clave, nombre, rol = 'empleado' }) {
  const secundaria = initializeApp(app.options, `crear-${Date.now()}`);
  try {
    const authSecundaria = getAuth(secundaria);
    const { user } = await createUserWithEmailAndPassword(authSecundaria, email.trim(), clave);
    await setDoc(doc(db, 'usuarios', user.uid), {
      email: user.email, nombre: nombre.trim(), rol, activo: true,
      creadoPor: auth.currentUser?.email || '', creado: serverTimestamp(),
    });
    await signOut(authSecundaria);
    return user.uid;
  } finally {
    await deleteApp(secundaria).catch(() => {});
  }
}

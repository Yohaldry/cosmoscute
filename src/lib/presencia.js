// Presencia en vivo de los visitantes de la tienda pública.
// Cada pestaña abierta mantiene un documento en "presencia/{id}" con la sección y el producto que mira,
// y lo renueva cada 25 s mientras la página está visible. El panel considera "en vivo" a quien
// se reportó en el último minuto y medio.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore/lite';
import { db } from '../firebaseTienda';
import { useCart } from '../components/cartcontent/CartContext';

const LATIDO_MS = 25_000;
export const PRESENCIA_VIVA_MS = 90_000;

const idVisitante = (() => {
  try {
    let id = sessionStorage.getItem('cosmos_visitante_id');
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem('cosmos_visitante_id', id);
    }
    return id;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
})();

export const tipoDispositivo = () => {
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet/.test(ua)) return 'tablet';
  if (/Mobi|iPhone|Android/.test(ua)) return 'movil';
  return 'computador';
};

/** Traduce la ruta de la tienda a la sección que el visitante está mirando. */
export function seccionDeRuta(pathname) {
  const partes = pathname.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  if (partes[0] === 'categorias') return { seccion: 'categorias' };
  if (partes[0] === 'categoria') return { seccion: 'categoria', categoria: partes[1] || '' };
  if (partes[0] === 'producto') return { seccion: 'producto', productoId: partes[1] || '' };
  if (partes[0] === 'buscar') return { seccion: 'buscar' };
  return { seccion: 'inicio' };
}

// Estado actual del visitante (se completa con lo que cada vista anuncia)
const estado = { ruta: '/', seccion: 'inicio', categoria: '', productoId: '', productoNombre: '', carrito: false, articulosCarrito: 0 };
let fuente = 'directo';
let programado = null;
let ultimoEnvio = 0;
let activo = false;

function escribir() {
  if (!activo) return;
  clearTimeout(programado);
  programado = null;
  ultimoEnvio = Date.now();
  setDoc(doc(db, 'presencia', idVisitante), {
    ...estado, fuente, dispositivo: tipoDispositivo(), ultimaActividad: serverTimestamp(),
  }, { merge: true }).catch(() => {});
}

// Agrupa cambios seguidos (p. ej. ruta + nombre del producto) en una sola escritura
function programar() {
  if (!activo || programado) return;
  const espera = Math.max(400, 1500 - (Date.now() - ultimoEnvio));
  programado = setTimeout(escribir, espera);
}

function actualizar(parcial) {
  Object.assign(estado, parcial);
  programar();
}

/** La vista de detalle anuncia el nombre del producto que se está mirando. */
export function anunciarProducto(id, nombre) {
  if (estado.productoId === id && estado.productoNombre === nombre) return;
  actualizar({ productoId: id, productoNombre: nombre || '' });
}

/** Se monta una vez en la tienda pública. */
export function usePresenciaTienda(habilitado, fuenteVisita) {
  const { pathname } = useLocation();
  const { isCartOpen, totalItems } = useCart();

  useEffect(() => { if (fuenteVisita) fuente = fuenteVisita; }, [fuenteVisita]);

  // Arranque, latido y salida
  useEffect(() => {
    if (!habilitado) return;
    activo = true;
    escribir();
    const latido = setInterval(() => { if (document.visibilityState === 'visible') escribir(); }, LATIDO_MS);
    const alCambiarVisibilidad = () => { if (document.visibilityState === 'visible') escribir(); };
    const alSalir = () => { deleteDoc(doc(db, 'presencia', idVisitante)).catch(() => {}); };
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    window.addEventListener('pagehide', alSalir);
    return () => {
      activo = false;
      clearInterval(latido);
      clearTimeout(programado);
      programado = null;
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      window.removeEventListener('pagehide', alSalir);
      alSalir();
    };
  }, [habilitado]);

  // Sección actual
  useEffect(() => {
    if (!habilitado) return;
    const s = seccionDeRuta(pathname);
    actualizar({
      ruta: pathname, seccion: s.seccion, categoria: s.categoria || '',
      productoId: s.productoId || '', productoNombre: s.productoId && s.productoId === estado.productoId ? estado.productoNombre : '',
    });
  }, [pathname, habilitado]);

  // Carrito abierto
  useEffect(() => {
    if (!habilitado) return;
    actualizar({ carrito: Boolean(isCartOpen), articulosCarrito: Number(totalItems) || 0 });
  }, [isCartOpen, totalItems, habilitado]);
}

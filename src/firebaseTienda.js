// Firestore LITE para la tienda pública: mucho más liviano que el SDK completo.
// Solo lecturas/escrituras puntuales (getDocs, getDoc, addDoc, setDoc), sin tiempo real.
import { getFirestore, collection, getDocs } from "firebase/firestore/lite";
import { app } from "./firebaseApp";

export const db = getFirestore(app);

// Caché en memoria por sesión: volver a una vista ya visitada no repite la consulta.
const cache = new Map();
const resueltos = new Map();
const cargadoEn = new Map();
// Pasado este tiempo se vuelve a consultar (el stock cambia cuando otros compran).
const VIGENCIA_MS = 2 * 60 * 1000;

/**
 * Ejecuta `consulta` una sola vez por `clave` durante la sesión y reutiliza el resultado.
 * Si falla, se borra de la caché para poder reintentar.
 */
export function consultaCacheada(clave, consulta) {
  if (cache.has(clave) && cargadoEn.has(clave) && Date.now() - cargadoEn.get(clave) > VIGENCIA_MS) {
    cache.delete(clave);
    cargadoEn.delete(clave);
  }
  if (!cache.has(clave)) {
    // Si la red quedó "dormida" (celular que vuelve de segundo plano) la consulta puede no
    // responder nunca: a los 15 s se da por fallida para poder reintentar.
    const limite = new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('tiempo agotado')), 15000));
    const promesa = Promise.race([consulta(), limite]).then((valor) => {
      resueltos.set(clave, valor);
      cargadoEn.set(clave, Date.now());
      return valor;
    }).catch((error) => {
      cache.delete(clave);
      throw error;
    });
    cache.set(clave, promesa);
  }
  return cache.get(clave);
}

/** Devuelve el resultado ya cargado (o undefined) para pintar sin esperar. */
export function leerCache(clave) {
  return resueltos.get(clave);
}

/** Lista de categorías (compartida por la página principal y la vista de todas las categorías). */
export function obtenerCategorias() {
  return consultaCacheada("categorias", async () => {
    const snap = await getDocs(collection(db, "categorias"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  });
}

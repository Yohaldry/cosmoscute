// Evita que la página se quede "pegada" cuando el celular vuelve de segundo plano.
//
// Causa: cada vez que se publica una versión nueva, los archivos de la anterior dejan de existir.
// Una pestaña que quedó abierta (celular bloqueado, app en segundo plano) sigue pidiendo esos
// archivos viejos al navegar, la descarga falla y la vista nunca termina de cargar.
//
// Solución:
// 1. Si falla la descarga de una parte de la página, se recarga una sola vez (sin bucles).
// 2. Al volver a la pestaña después de un rato, se revisa si hay versión nueva y se recarga.
import { lazy } from 'react';

const CLAVE_RECARGA = 'cosmos_recarga_por_version';
const AUSENCIA_MINIMA_MS = 60_000;

/** Recarga la página una sola vez por cada 30 s para no entrar en bucle si el problema persiste. */
export function recargarUnaVez() {
  try {
    const ultima = Number(sessionStorage.getItem(CLAVE_RECARGA)) || 0;
    if (Date.now() - ultima < 30_000) return false;
    sessionStorage.setItem(CLAVE_RECARGA, String(Date.now()));
  } catch { /* sin almacenamiento */ }
  window.location.reload();
  return true;
}

/** Igual que React.lazy, pero si la descarga falla reintenta y, si sigue fallando, recarga la página. */
export function lazyConReintento(importar) {
  return lazy(async () => {
    try {
      return await importar();
    } catch (error) {
      await new Promise((r) => setTimeout(r, 600));
      try {
        return await importar();
      } catch {
        if (recargarUnaVez()) return new Promise(() => {}); // la página se está recargando
        throw error;
      }
    }
  });
}

// Archivo principal con el que arrancó esta pestaña (cambia con cada versión publicada)
const scriptActual = () => document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') || '';

async function hayVersionNueva() {
  const actual = scriptActual();
  if (!actual) return false; // modo desarrollo
  try {
    const html = await (await fetch(`/?v=${Date.now()}`, { cache: 'no-store' })).text();
    const nuevo = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
    return Boolean(nuevo) && nuevo !== actual;
  } catch {
    return false;
  }
}

/** Se llama una vez al arrancar la app. */
export function vigilarActualizaciones() {
  // Vite avisa con este evento cuando no puede descargar una parte de la página
  window.addEventListener('vite:preloadError', (e) => {
    e.preventDefault();
    recargarUnaVez();
  });

  let ocultaDesde = 0;
  const revisar = async () => {
    if (await hayVersionNueva()) recargarUnaVez();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') ocultaDesde = Date.now();
    else if (ocultaDesde && Date.now() - ocultaDesde > AUSENCIA_MINIMA_MS) revisar();
  });
  // El navegador puede restaurar la página desde su memoria (botón atrás o al reabrir la app)
  window.addEventListener('pageshow', (e) => { if (e.persisted) revisar(); });
  window.addEventListener('online', revisar);
}

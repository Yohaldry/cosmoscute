// Reseñas de pedidos entregados.
// - resenas_acceso/{numero}: lo escribe el equipo al marcar un pedido como entregado y guarda
//   solo el nombre y el apellido del cliente (lo único que la página de reseñas necesita mostrar).
// - resenas/{numero}: una reseña por pedido (estrellas, comentario y fotos opcionales).

export const COLECCION_ACCESO = 'resenas_acceso';
export const COLECCION_RESENAS = 'resenas';
// resenas_vinculo/{idReseña}: { numero } privado (solo el equipo lo lee): une la reseña pública con su pedido
export const COLECCION_VINCULO = 'resenas_vinculo';
export const MAX_FOTOS = 4;
export const MAX_COMENTARIO = 600;

/** "33", "v33", "V-0033" o "#33" → "V-0033". Devuelve '' si no hay número. */
export function normalizarNumeroPedido(texto) {
  const limpio = String(texto || '').trim().toUpperCase();
  const digitos = limpio.replace(/\D/g, '');
  if (!digitos) return '';
  return `V-${digitos.replace(/^0+(?=\d)/, '').padStart(4, '0')}`;
}

/** "Yésica Gómez" → "Yésica G." para mostrar en público. */
export function nombrePublico(r) {
  const nombre = String(r?.nombre || '').trim().split(/\s+/)[0] || 'Cliente';
  const ape = String(r?.apellido || '').trim();
  const bonito = (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
  return `${bonito(nombre)}${ape ? ` ${ape.charAt(0).toUpperCase()}.` : ''}`;
}

/** Datos del acceso a partir de un pedido (solo nombre y apellido). */
export function accesoDePedido(pedido) {
  return {
    nombre: String(pedido?.nombre || '').trim().slice(0, 80),
    apellido: String(pedido?.apellido || '').trim().slice(0, 80),
  };
}

/** Promedio y reparto de estrellas. */
export function resumenResenas(lista = []) {
  const total = lista.length;
  const reparto = [5, 4, 3, 2, 1].map((e) => ({ estrellas: e, cantidad: lista.filter((r) => Number(r.estrellas) === e).length }));
  const promedio = total ? lista.reduce((s, r) => s + (Number(r.estrellas) || 0), 0) / total : 0;
  return { total, promedio, reparto };
}

export const fechaResena = (f) => {
  const ms = f?.toMillis ? f.toMillis() : f?.seconds ? f.seconds * 1000 : Number(f) || 0;
  return ms ? new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
export const msResena = (f) => (f?.toMillis ? f.toMillis() : f?.seconds ? f.seconds * 1000 : Number(f) || 0);

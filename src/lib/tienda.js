// Datos y utilidades compartidas de la tienda pública.
import { collection, getDocs, query, where } from 'firebase/firestore/lite';
import { db, consultaCacheada } from '../firebaseTienda';

export const WHATSAPP_NUMERO = '573026158662';
export const enlaceWhatsApp = (texto = '¡Hola Cosmos Cute! ✨ Quiero más información.') =>
  `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(texto)}`;

export const REDES = [
  { nombre: 'Instagram', usuario: '@tiendacosmoscute', href: 'https://instagram.com/tiendacosmoscute', emoji: '📸' },
  { nombre: 'TikTok', usuario: '@tiendascomoscute', href: 'https://tiktok.com/@tiendascomoscute', emoji: '🎵' },
  { nombre: 'WhatsApp', usuario: '302 615 8662', href: enlaceWhatsApp(), emoji: '💬' },
  { nombre: 'Correo', usuario: 'cosmoscute.info@gmail.com', href: 'mailto:cosmoscute.info@gmail.com', emoji: '💌' },
];

/** Convierte a número precios guardados como 45000, "45000" o "$45.000". */
export const aNumero = (valor) =>
  typeof valor === 'number' ? valor : Number(String(valor ?? '').replace(/[^\d-]/g, '')) || 0;

export const formatearPrecio = (valor) =>
  `$${Math.round(aNumero(valor)).toLocaleString('es-CO')}`;

/** Un producto está a la venta si su estado es activo (true, "true", "activo" o 1). */
export const estaActivo = (p) =>
  p.estado === true || p.estado === 1 || ['true', 'activo'].includes(String(p.estado ?? '').toLowerCase());

export const esPromocion = (p) => p.promocion === true || p.promocion === 1 || String(p.promocion).toLowerCase() === 'true';

/**
 * Precio de venta de un producto, aplicando el descuento si tiene.
 * - "porcentajeDescuento": % de descuento configurado en el inventario.
 * - "descuento": precio ya rebajado que guarda el inventario al editar.
 */
export function precioProducto(p) {
  const precio = Number(p.precio ?? p.price ?? p.costo ?? 0) || 0;
  const porcentaje = Number(p.porcentajeDescuento) || 0;
  if (porcentaje <= 0 || precio <= 0) return { precio, precioAntes: null, porcentaje: 0 };
  const guardado = Number(p.descuento) || 0;
  const rebajado = guardado > 0 && guardado < precio ? guardado : Math.round(precio * (1 - porcentaje / 100));
  return { precio: rebajado, precioAntes: precio, porcentaje };
}

/** Unidades que se pueden vender: las del inventario menos las apartadas por pedidos sin cobrar. */
export const disponiblesDe = (p) =>
  Math.max(0, Math.floor((Number(p?.udisponibles ?? p?.stock ?? 0) || 0) - (Number(p?.reservado) || 0)));

export const estaAgotado = (p) => disponiblesDe(p) <= 0;

/** Ordena dejando los agotados de últimos (mantiene el orden de los demás). */
export const agotadosAlFinal = (lista) =>
  lista.map((p, i) => [p, i]).sort((a, b) => estaAgotado(a[0]) - estaAgotado(b[0]) || a[1] - b[1]).map(([p]) => p);

/** Producto listo para el carrito, con el precio final ya aplicado. */
export const paraCarrito = (p) => ({ ...p, precio: precioProducto(p).precio, price: undefined });

const mapear = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

/** Catálogo completo de productos activos (una vez por sesión). */
export const obtenerCatalogo = () =>
  consultaCacheada('catalogo', async () =>
    agotadosAlFinal(mapear(await getDocs(collection(db, 'inventario'))).filter(estaActivo))
  );

/** Productos destacados para la página principal. */
export const obtenerDestacados = () =>
  consultaCacheada('destacados', async () =>
    agotadosAlFinal(mapear(await getDocs(query(collection(db, 'inventario'), where('estado', '==', true)))))
  );

/** Combos y banners activos. */
export const obtenerCombos = () =>
  consultaCacheada('combos', async () =>
    mapear(await getDocs(query(collection(db, 'bannerspromociones'), where('estado', '==', true)))).map((b) => ({
      ...b,
      incluidos: Array.from({ length: 10 }, (_, i) => b[`producto${i + 1}`]).filter(Boolean),
    }))
  );

// Paleta de colores para tarjetas y categorías
export const TONOS = [
  { fondo: 'bg-chicle-100', borde: 'border-chicle-200', texto: 'text-chicle-600', washi: 'washi-chicle', sticker: 'shadow-sticker-chicle' },
  { fondo: 'bg-lavanda-100', borde: 'border-lavanda-200', texto: 'text-lavanda-600', washi: 'washi-lavanda', sticker: 'shadow-sticker-lavanda' },
  { fondo: 'bg-menta-100', borde: 'border-menta-200', texto: 'text-menta-600', washi: 'washi-menta', sticker: 'shadow-sticker-chicle' },
  { fondo: 'bg-limon-100', borde: 'border-limon-200', texto: 'text-durazno-500', washi: 'washi-limon', sticker: 'shadow-sticker-lavanda' },
  { fondo: 'bg-durazno-100', borde: 'border-durazno-200', texto: 'text-durazno-500', washi: 'washi-durazno', sticker: 'shadow-sticker-chicle' },
  { fondo: 'bg-cielo-100', borde: 'border-cielo-200', texto: 'text-cielo-400', washi: 'washi-lavanda', sticker: 'shadow-sticker-lavanda' },
];

// Emoji según el nombre de la categoría (si no coincide, una estrellita)
const EMOJIS = [
  ['PROMO', '🏷️'], ['COMBO', '🎁'], ['PAPEL', '📒'], ['MANUAL', '✂️'], ['FACIAL', '🧴'],
  ['PERSONAL', '🫧'], ['BABY', '🍼'], ['BEB', '🍼'], ['MASCOT', '🐾'], ['TECNO', '🎧'],
  ['ACCESOR', '🎀'], ['ESCOLAR', '✏️'], ['OFICINA', '📎'], ['ARTE', '🎨'],
];
export const emojiCategoria = (nombre = '') => {
  const n = nombre.toUpperCase();
  return (EMOJIS.find(([clave]) => n.includes(clave)) || [null, '⭐'])[1];
};

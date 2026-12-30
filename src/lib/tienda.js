// Datos y utilidades compartidas de la tienda pública.
import { collection, getDocs, getDoc, doc, query, where } from 'firebase/firestore/lite';
import { DOC_MEDIOS_PAGO, mediosPublicos, normalizarMedios } from './mediosPago';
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

/** Colores del producto: [{ nombre, hex, img, udisponibles }] (vacío si no maneja colores). */
export const coloresDe = (p) => (Array.isArray(p?.colores) ? p.colores.filter((c) => c && String(c.nombre || '').trim()) : []);
export const tieneColores = (p) => coloresDe(p).length > 0;

/** Unidades de un color que se pueden vender: las suyas menos las apartadas por pedidos sin cobrar. */
export const disponiblesColor = (p, nombre) => {
  const c = coloresDe(p).find((x) => x.nombre === nombre);
  if (!c) return 0;
  return Math.max(0, Math.floor((Number(c.udisponibles) || 0) - (Number(p?.reservadoColores?.[nombre]) || 0)));
};

/** Unidades que se pueden vender: las del inventario menos las apartadas por pedidos sin cobrar. */
export const disponiblesDe = (p) => {
  const total = Math.max(0, Math.floor((Number(p?.udisponibles ?? p?.stock ?? 0) || 0) - (Number(p?.reservado) || 0)));
  if (!tieneColores(p)) return total;
  return Math.min(total, coloresDe(p).reduce((s, c) => s + disponiblesColor(p, c.nombre), 0));
};

/**
 * Línea de carrito para un color del producto: lleva su propio id, el del inventario,
 * el nombre con el color, la foto del color y su tope de unidades.
 */
export const conColor = (p, nombreColor, extra = {}) => {
  const c = coloresDe(p).find((x) => x.nombre === nombreColor);
  return {
    ...p, ...extra,
    id: `${p.id}::${nombreColor}`, inventarioId: p.id, color: nombreColor,
    nombre: `${p.nombre} · ${nombreColor}`,
    img: c?.img || p.img,
    udisponibles: undefined, stock: undefined, reservado: undefined,
    maximo: disponiblesColor(p, nombreColor),
  };
};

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

/**
 * Combos activos creados en el panel (Inventario › Combos). Cada uno trae sus productos
 * con foto, el ahorro frente a comprarlos por separado y cuántos combos alcanzan con el stock.
 */
// Tope por pedido de un combo "siempre disponible" (no depende del inventario)
export const COMBO_SIEMPRE = 99;

export const obtenerCombos = () =>
  consultaCacheada('combos-panel', async () => {
    const [snap, catalogo] = await Promise.all([getDocs(collection(db, 'combos')), obtenerCatalogo()]);
    const inv = new Map(catalogo.map((p) => [p.id, p]));
    return mapear(snap)
      .filter((c) => c.estado !== 'inactivo' && Array.isArray(c.productos) && c.productos.length)
      .map((c) => {
        const productos = c.productos.map((x) => ({ ...x, cantidad: Number(x.cantidad) || 1, producto: inv.get(x.id) }));
        const normal = productos.reduce((a, x) => a + precioProducto(x.producto || {}).precio * x.cantidad, 0);
        const precio = Number(c.precio) || 0;
        // "Siempre disponible" (encendido en el admin): se vende aunque le falten productos
        const siempreDisponible = c.siempreDisponible === true;
        const disponibles = siempreDisponible ? COMBO_SIEMPRE : Math.min(...productos.map((x) => (x.producto ? Math.floor(disponiblesDe(x.producto) / x.cantidad) : 0)));
        return {
          id: c.id,
          titulo: c.nombre,
          descripcion: c.descripcion || '',
          precio,
          imagen: c.imagen || '',
          fotos: productos.map((x) => x.producto?.img || x.producto?.img1).filter(Boolean).slice(0, 4),
          incluidos: productos.map((x) => `${x.cantidad > 1 ? `${x.cantidad}× ` : ''}${x.nombre}`),
          // Para el detalle "Ver más": cada producto con su foto y su precio por separado
          detalle: productos.map((x) => ({ id: x.id, nombre: x.producto?.nombre || x.nombre, cantidad: x.cantidad, img: x.producto?.img || x.producto?.img1 || '', precio: precioProducto(x.producto || {}).precio })),
          precioNormal: normal,
          ahorro: normal > precio && precio > 0 ? Math.round((1 - precio / normal) * 100) : 0,
          disponibles,
          siempreDisponible,
          componentes: productos.map(({ id, nombre, codigo, cantidad }) => ({ id, nombre, codigo: codigo || '', cantidad })),
        };
      })
      .sort((a, b) => (b.disponibles > 0) - (a.disponibles > 0));
  });

/** Lo que va al carrito al agregar un combo. */
export const comboParaCarrito = (c) => ({
  id: `combo-${c.id}`, comboId: c.id, tipo: 'combo', nombre: c.titulo, precio: c.precio,
  img: c.imagen || c.fotos[0] || '', descripcion: c.incluidos.join(', '), componentes: c.componentes, maximo: c.disponibles,
  ...(c.siempreDisponible ? { siempreDisponible: true } : {}),
});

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

/** Medios de pago publicados (activos), con el mensaje general. */
export const obtenerMediosPago = () =>
  consultaCacheada('medios-pago', async () => {
    const snap = await getDoc(doc(db, ...DOC_MEDIOS_PAGO));
    const datos = snap.exists() ? snap.data() : {};
    return { mensaje: normalizarMedios(datos).mensaje, metodos: mediosPublicos(datos) };
  });

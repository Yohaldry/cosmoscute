// Utilidades de mayoristas y dropshipping sin Firebase (las usan la tienda y el panel).

export const MINIMO_MAYORISTA = 200000;

export const fechaDe = (p) => {
  const f = p?.fechaCreacion;
  if (!f) return 0;
  if (typeof f.toMillis === 'function') return f.toMillis();
  if (f.seconds) return f.seconds * 1000;
  return new Date(f).getTime() || 0;
};

/*
 * Estados de un pedido: Recibido → Enviado → Entregado, o Cancelado / Devuelto.
 * Lo guardado en la base: "recibido", "despachado" (enviado, aún sin entregar), "entregado",
 * "cancelado" y "devuelto". Los pedidos antiguos pueden tener "pendiente" o "pagado" (cuentan
 * como recibidos) y "enviado", que antes era el estado final (cuenta como entregado).
 */
export const ESTADO_ENVIADO = 'despachado';
/** Pedido de la tienda que espera la aprobación del admin (aún no aparta unidades). Para el cliente y los socios cuenta como recibido. */
export const ESTADO_POR_APROBAR = 'por_aprobar';
export const estaPorAprobar = (p) => String(p?.estado || '').toLowerCase().trim() === ESTADO_POR_APROBAR;
export function grupoEstado(estado) {
  const e = String(estado || 'recibido').toLowerCase().trim();
  if (e === ESTADO_ENVIADO) return 'enviado';
  if (e === 'entregado' || e === 'enviado') return 'entregado';
  if (e === 'cancelado' || e === 'devuelto') return e;
  return 'recibido';
}
export const ESTADOS_PEDIDO = {
  recibido: { texto: 'Recibido', clase: 'bg-cielo-100 text-cielo-400' },
  enviado: { texto: 'Enviado', clase: 'bg-lavanda-100 text-lavanda-600' },
  entregado: { texto: 'Entregado', clase: 'bg-menta-100 text-menta-600' },
  cancelado: { texto: 'Cancelado', clase: 'bg-chicle-100 text-chicle-600' },
  devuelto: { texto: 'Devuelto', clase: 'bg-durazno-100 text-durazno-500' },
};
export const infoEstado = (estado) => ESTADOS_PEDIDO[grupoEstado(estado)];
/** Pedido en camino: recibido o enviado, todavía sin entregar. */
export const estaEnCurso = (p) => ['recibido', 'enviado'].includes(grupoEstado(p?.estado));
/** Pedido entregado (cerrado). */
export const estaEntregado = (p) => grupoEstado(p?.estado) === 'entregado';
// Compatibilidad: estados que siguen en curso
export const POR_RECIBIR = ['recibido', 'pendiente', 'pagado', ESTADO_ENVIADO];

/** Pedidos entregados a partir de los cuales se sugiere subirle el porcentaje a un dropshipper. */
export const PEDIDOS_PARA_BONO = 30;

/** Precio base del dropshipper con su porcentaje extra: el precio Cosmos baja ese porcentaje y él gana la diferencia. */
export const precioBaseDrop = (base, pct = 0) => Math.round((Number(base) || 0) * (1 - Math.min(90, Math.max(0, Number(pct) || 0)) / 100));

/** Ganancia de un pedido de dropshipping: la guardada por Cosmos o un estimado con los precios base actuales. */
/** Clave del precio especial de una línea de pedido: el id del inventario o combo-<id> para los combos. */
export const idPrecioSocio = (it) => it?.inventarioId || (it?.comboId ? `combo-${it.comboId}` : '');

export function gananciaPedido(pedido, precios = {}, pct = 0) {
  if (typeof pedido.gananciaDrop === 'number') return { monto: pedido.gananciaDrop, estimada: false };
  const monto = (pedido.productos || []).reduce((s, it) => {
    const base = Number(it.precioBase ?? precioBaseDrop(precios[idPrecioSocio(it)]?.dropshipping, pct)) || 0;
    return s + Math.max(0, (Number(it.price) || 0) - base) * (Number(it.quantity) || 1);
  }, 0);
  return { monto, estimada: true };
}

/** Abre en otra pestaña un archivo guardado como data URL (PDF o imagen). */
export function abrirArchivo(dataUrl) {
  try {
    const [cabecera, base64] = String(dataUrl).split(',');
    const tipo = (cabecera.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    /* archivo dañado */
  }
}

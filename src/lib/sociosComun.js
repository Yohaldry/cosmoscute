// Utilidades de mayoristas y dropshipping sin Firebase (las usan la tienda y el panel).

export const MINIMO_MAYORISTA = 200000;

export const fechaDe = (p) => {
  const f = p?.fechaCreacion;
  if (!f) return 0;
  if (typeof f.toMillis === 'function') return f.toMillis();
  if (f.seconds) return f.seconds * 1000;
  return new Date(f).getTime() || 0;
};

export const ESTADOS_PEDIDO = {
  recibido: { texto: 'Recibido', clase: 'bg-cielo-100 text-cielo-400' },
  pendiente: { texto: 'Pendiente de pago', clase: 'bg-limon-100 text-durazno-500' },
  pagado: { texto: 'Pagado · en preparación', clase: 'bg-lavanda-100 text-lavanda-600' },
  enviado: { texto: 'Enviado / finalizado', clase: 'bg-menta-100 text-menta-600' },
  cancelado: { texto: 'Cancelado', clase: 'bg-chicle-100 text-chicle-600' },
};
export const POR_RECIBIR = ['recibido', 'pendiente', 'pagado'];

/** Ganancia de un pedido de dropshipping: la guardada por Cosmos o un estimado con los precios base actuales. */
export function gananciaPedido(pedido, precios = {}) {
  if (typeof pedido.gananciaDrop === 'number') return { monto: pedido.gananciaDrop, estimada: false };
  const monto = (pedido.productos || []).reduce((s, it) => {
    const base = Number(it.precioBase ?? precios[it.inventarioId]?.dropshipping) || 0;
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

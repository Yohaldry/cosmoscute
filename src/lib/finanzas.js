// Lógica financiera de Cosmos Cute (sin Firebase): la usan Caja y Estadísticas,
// así las dos secciones muestran siempre los mismos números.
//
// Reglas (las mismas del Excel "ARQUEO CAJA"):
//  - Ingresos = ventas cobradas (pedidos pagados o enviados), solo el valor de los productos.
//    El domicilio NUNCA entra: es dinero del domiciliario.
//  - Egresos = compras (no canceladas) + gastos, cada uno descontado de la cuenta con que se pagó.
//  - Saldo neto real de cada cuenta = ingresos − egresos (+/− traslados y ajustes).
//  - Distribución: el total de ingresos se reparte por porcentajes (reinversión, ahorro, etc.)
//    y a cada bolsa se le resta lo que ya se gastó de ella. Las compras salen de "reinversión".

export const CUENTAS_INICIALES = ['NEQUI', 'EFECTIVO', 'LLAVE NU'];
export const SIN_CUENTA = 'SIN ASIGNAR';

export const DISTRIBUCION_INICIAL = [
  { nombre: 'REINVERSION', porcentaje: 40, compras: true },
  { nombre: 'AHORRO IMPORTACIÓN', porcentaje: 40 },
  { nombre: 'CRECIMIENTO', porcentaje: 5 },
  { nombre: 'AHORRO Y FONDO', porcentaje: 8 },
  { nombre: 'IMPUESTOS Y CCB', porcentaje: 6 },
  { nombre: 'DONACIÓN', porcentaje: 1 },
];

export const ESTADOS_COMPRA = ['PENDIENTE', 'RECIBIDO', 'CANCELADO'];
const ESTADOS_COBRADOS = ['pagado', 'enviado'];
const ESTADOS_POR_COBRAR = ['recibido', 'pendiente'];

export const num = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};

export const pesos = (v) => { const n = Math.round(num(v)); return `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('es-CO')}`; };

/** Fecha (ms) de un documento: acepta Timestamp de Firestore, Date, número o texto d/m/aaaa. */
export function fechaMs(valor) {
  if (!valor) return 0;
  if (typeof valor?.toMillis === 'function') return valor.toMillis();
  if (typeof valor?.seconds === 'number') return valor.seconds * 1000;
  if (valor instanceof Date) return valor.getTime();
  if (typeof valor === 'number') return valor;
  if (typeof valor === 'string') {
    const m = valor.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      const [a, mes, d] = valor.split('-').map(Number);
      return new Date(a, mes - 1, d).getTime();
    }
    const p = Date.parse(valor);
    return Number.isNaN(p) ? 0 : p;
  }
  return 0;
}

export const normalizarCuenta = (c) => String(c || '').trim().toUpperCase();

/* ─────────────────────────── Ventas (pedidos) ─────────────────────────── */

const cantidadLinea = (l) => num(l?.quantity ?? l?.cantidad ?? 1) || 1;
const precioLinea = (l) => num(l?.price ?? l?.precio);
const nombreLinea = (l) => String(typeof l === 'object' ? (l?.name || l?.nombre || '') : l || '').trim();

export const estaCobrado = (p) => ESTADOS_COBRADOS.includes(String(p?.estado || '').toLowerCase().trim());
export const estaPorCobrar = (p) => ESTADOS_POR_COBRAR.includes(String(p?.estado || 'recibido').toLowerCase().trim());

/** Valor de los productos del pedido (sin domicilio). */
export function subtotalPedido(p) {
  const lineas = Array.isArray(p?.productos) ? p.productos : [];
  const suma = lineas.reduce((a, l) => a + (typeof l === 'object' ? precioLinea(l) * cantidadLinea(l) : 0), 0);
  if (suma > 0) return suma;
  // Pedidos sin precios por línea (p. ej. bingo): total menos domicilio
  return Math.max(0, num(p?.precio) - num(p?.costoEnvio));
}

/** Fecha en que se cobró el pedido (o la de creación si es antiguo). */
export const fechaVenta = (p) => fechaMs(p?.fechaPago) || fechaMs(p?.fechaCreacion) || fechaMs(p?.fecha);

/**
 * Cómo se pagó el pedido: [{ medio, valor }]. Admite pagos divididos (parte efectivo, parte Nequi).
 * Si el pedido no tiene medio de pago, todo queda en "SIN ASIGNAR" para que se complete en Caja.
 */
export function pagosDePedido(p) {
  const subtotal = subtotalPedido(p);
  if (Array.isArray(p?.pagos) && p.pagos.length) {
    const pagos = p.pagos.map((x) => ({ medio: normalizarCuenta(x.medio) || SIN_CUENTA, valor: num(x.valor) }));
    const asignado = pagos.reduce((a, x) => a + x.valor, 0);
    if (subtotal - asignado > 0.5) pagos.push({ medio: SIN_CUENTA, valor: subtotal - asignado });
    return pagos;
  }
  if (p?.medioPago) return [{ medio: normalizarCuenta(p.medioPago), valor: subtotal }];
  return [{ medio: SIN_CUENTA, valor: subtotal }];
}

/** Lista de ventas cobradas con su subtotal, domicilio aparte y medios de pago. */
export function ventasCobradas(pedidos = []) {
  return pedidos
    .filter(estaCobrado)
    .map((p) => ({
      id: p.firebaseId || p.id,
      pedido: p,
      fecha: fechaVenta(p),
      cliente: `${p.nombre || ''} ${p.apellido || ''}`.replace(/\s+/g, ' ').trim() || 'Cliente',
      subtotal: subtotalPedido(p),
      domicilio: num(p.costoEnvio),
      pagos: pagosDePedido(p),
      interno: p.origen === 'interno',
    }))
    .sort((a, b) => b.fecha - a.fecha);
}

/**
 * Ventas por producto a partir de los pedidos cobrados (la misma fuente que Caja).
 * Los combos se reparten entre sus productos con el valor del combo ÷ unidades.
 */
export function ventasPorProducto(pedidos = [], inventario = []) {
  const porId = new Map(inventario.map((i) => [i.id, i]));
  const porNombre = new Map();
  for (const i of inventario) {
    const n = String(i.nombre || '').trim().toLowerCase();
    if (n && !porNombre.has(n)) porNombre.set(n, i);
  }
  const mapa = new Map();
  const sumar = (prod, nombre, cantidad, valor, fecha) => {
    const clave = prod?.id || `sin:${nombre.toLowerCase()}`;
    const actual = mapa.get(clave) || {
      id: prod?.id || null,
      producto: prod || null,
      nombre: prod?.nombre || nombre || 'Producto',
      codigo: prod?.codigo || '',
      categoria: prod?.categoria || '',
      costoUnitario: num(prod?.costo),
      precioUnitario: num(prod?.precio),
      cantidad: 0,
      valor: 0,
      ultimaVenta: 0,
    };
    actual.cantidad += cantidad;
    actual.valor += valor;
    actual.ultimaVenta = Math.max(actual.ultimaVenta, fecha);
    mapa.set(clave, actual);
  };

  for (const p of pedidos.filter(estaCobrado)) {
    const fecha = fechaVenta(p);
    for (const l of Array.isArray(p.productos) ? p.productos : []) {
      if (typeof l !== 'object') continue;
      if (l.tipo === 'combo' && Array.isArray(l.componentes)) {
        const unidades = l.componentes.reduce((a, c) => a + (num(c.cantidad) || 1), 0) || 1;
        const porUnidad = precioLinea(l) / unidades;
        for (const c of l.componentes) {
          const cant = (num(c.cantidad) || 1) * cantidadLinea(l);
          sumar(porId.get(c.id) || porNombre.get(String(c.nombre || '').toLowerCase()), c.nombre, cant, porUnidad * cant, fecha);
        }
        continue;
      }
      const nombre = nombreLinea(l);
      const prod = (l.inventarioId && porId.get(l.inventarioId)) || porNombre.get(nombre.toLowerCase());
      sumar(prod, nombre, cantidadLinea(l), precioLinea(l) * cantidadLinea(l), fecha);
    }
  }
  return [...mapa.values()].map((v) => ({ ...v, valor: Math.round(v.valor), costo: Math.round(v.cantidad * v.costoUnitario) }));
}

/* ─────────────────────────── Compras y gastos ─────────────────────────── */

export const totalCompra = (c) => (c?.total !== undefined && c?.total !== null ? num(c.total) : num(c?.cantidad) * num(c?.costoUnitario));
export const compraCuenta = (c) => String(c?.estado || '').toUpperCase() !== 'CANCELADO';

/* ─────────────────────────── Arqueo de caja ─────────────────────────── */

/**
 * Arqueo completo: cuentas, totales, distribución por bolsas y lo que falta por cobrar.
 * `desde` / `hasta` (ms) filtran por fecha; sin ellos es el acumulado histórico (saldo real).
 */
export function calcularArqueo({ pedidos = [], compras = [], gastos = [], ajustes = [], config = {}, desde = 0, hasta = Infinity }) {
  const enRango = (ms) => !desde && hasta === Infinity ? true : ms >= desde && ms <= hasta;
  const cuentasConfig = (config.cuentas?.length ? config.cuentas : CUENTAS_INICIALES).map(normalizarCuenta);
  const distribucionConfig = config.distribucion?.length ? config.distribucion : DISTRIBUCION_INICIAL;

  const cuentas = new Map(cuentasConfig.map((c) => [c, { nombre: c, ingresos: 0, egresos: 0, ajustes: 0 }]));
  const cuenta = (nombre) => {
    const n = normalizarCuenta(nombre) || SIN_CUENTA;
    if (!cuentas.has(n)) cuentas.set(n, { nombre: n, ingresos: 0, egresos: 0, ajustes: 0 });
    return cuentas.get(n);
  };

  const ventas = ventasCobradas(pedidos).filter((v) => enRango(v.fecha));
  let totalVentas = 0;
  let totalDomicilios = 0;
  for (const v of ventas) {
    totalVentas += v.subtotal;
    totalDomicilios += v.domicilio;
    for (const pago of v.pagos) cuenta(pago.medio).ingresos += pago.valor;
  }

  const comprasValidas = compras.filter((c) => compraCuenta(c) && enRango(fechaMs(c.fecha)));
  let totalCompras = 0;
  for (const c of comprasValidas) {
    const t = totalCompra(c);
    totalCompras += t;
    if (c.medioPago) cuenta(c.medioPago).egresos += t; // sin medio: no afecta cuentas (igual que el Excel)
  }

  const gastosValidos = gastos.filter((g) => enRango(fechaMs(g.fecha)));
  let totalGastos = 0;
  const gastoPorCategoria = new Map();
  for (const g of gastosValidos) {
    const v = num(g.valor);
    totalGastos += v;
    if (g.medioPago) cuenta(g.medioPago).egresos += v;
    const cat = String(g.categoria || '').toUpperCase();
    gastoPorCategoria.set(cat, (gastoPorCategoria.get(cat) || 0) + v);
  }

  for (const a of ajustes.filter((x) => enRango(fechaMs(x.fecha)))) {
    const v = num(a.valor);
    if (a.tipo === 'traslado') {
      cuenta(a.cuenta).ajustes -= v;
      cuenta(a.cuentaDestino).ajustes += v;
    } else if (a.tipo === 'egreso') {
      cuenta(a.cuenta).ajustes -= v;
    } else {
      cuenta(a.cuenta).ajustes += v;
    }
  }

  const listaCuentas = [...cuentas.values()]
    .map((c) => ({ ...c, saldo: c.ingresos - c.egresos + c.ajustes }))
    .filter((c) => cuentasConfig.includes(c.nombre) || c.ingresos || c.egresos || c.ajustes);

  const ingresos = listaCuentas.reduce((a, c) => a + c.ingresos, 0);
  const egresosCuentas = listaCuentas.reduce((a, c) => a + c.egresos, 0);
  const saldo = listaCuentas.reduce((a, c) => a + c.saldo, 0);

  const distribucion = distribucionConfig.map((d) => {
    const asignado = totalVentas * (num(d.porcentaje) / 100);
    const usado = (gastoPorCategoria.get(String(d.nombre).toUpperCase()) || 0) + (d.compras ? totalCompras : 0);
    return { ...d, asignado, usado, disponible: asignado - usado };
  });

  const porCobrar = pedidos
    .filter((p) => estaPorCobrar(p) && p.estadoventa !== 'bingo')
    .filter((p) => enRango(fechaMs(p.fechaCreacion) || fechaMs(p.fecha)));

  return {
    ventas,
    totalVentas,
    totalDomicilios,
    totalCompras,
    totalGastos,
    egresos: totalCompras + totalGastos,
    ingresos,
    egresosCuentas,
    saldo,
    cuentas: listaCuentas,
    distribucion,
    totalPorcentaje: distribucionConfig.reduce((a, d) => a + num(d.porcentaje), 0),
    totalDisponible: distribucion.reduce((a, d) => a + d.disponible, 0),
    porCobrar,
    totalPorCobrar: porCobrar.reduce((a, p) => a + subtotalPedido(p), 0),
    ventasSinCuenta: ventas.filter((v) => v.pagos.some((x) => x.medio === SIN_CUENTA)).length,
  };
}

/** Ingresos y egresos por mes (últimos `meses`). */
export function flujoMensual({ pedidos = [], compras = [], gastos = [] }, meses = 6) {
  const hoy = new Date();
  const lista = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    lista.push({ clave: `${d.getFullYear()}-${d.getMonth()}`, etiqueta: d.toLocaleDateString('es-CO', { month: 'short' }).replace('.', ''), ingresos: 0, egresos: 0 });
  }
  const indice = new Map(lista.map((m) => [m.clave, m]));
  const mes = (ms) => { if (!ms) return null; const d = new Date(ms); return indice.get(`${d.getFullYear()}-${d.getMonth()}`); };
  for (const v of ventasCobradas(pedidos)) { const m = mes(v.fecha); if (m) m.ingresos += v.subtotal; }
  for (const c of compras.filter(compraCuenta)) { const m = mes(fechaMs(c.fecha)); if (m) m.egresos += totalCompra(c); }
  for (const g of gastos) { const m = mes(fechaMs(g.fecha)); if (m) m.egresos += num(g.valor); }
  return lista;
}

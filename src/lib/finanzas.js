// Lógica financiera de Cosmos Cute (sin Firebase): la usan Caja y Estadísticas,
// así las dos secciones muestran siempre los mismos números.
//
// Reglas (las mismas del Excel "ARQUEO CAJA"):
//  - Ingresos = ventas cobradas (pedidos pagados o enviados), solo el valor de los productos.
//    El domicilio NUNCA entra: es dinero del domiciliario.
//  - Egresos = compras (no canceladas) + gastos, cada uno descontado de la cuenta con que se pagó.
//  - Saldo neto real de cada cuenta = ingresos − egresos (+/− traslados y ajustes).
//  - Bolsillos (como los de un banco): cada venta cobrada se reparte en bolsillos con los
//    porcentajes que estaban vigentes EL DÍA de esa venta, y ese reparto ya no cambia.
//    Se puede mover plata entre bolsillos o sacarla/meterla al disponible; gastos y compras
//    salen del bolsillo elegido. Disponible sin bolsillo = saldo real en cuentas − bolsillos.
//  - Ventas ya cobradas guardan el costo de cada producto de ese momento: las estadísticas
//    de pedidos entregados no cambian aunque después cambie el precio o el costo.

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

/** Clave del dinero que no está en ningún bolsillo (para mover plata entre bolsillos). */
export const LIBRE = 'DISPONIBLE';

/** Historial de porcentajes: [{ desde: ms, distribucion }]. Sin historial, los actuales rigen desde siempre. */
export function historialDistribucion(config = {}) {
  const h = Array.isArray(config.historialDistribucion) ? config.historialDistribucion.filter((x) => Array.isArray(x?.distribucion)) : [];
  if (h.length) return [...h].sort((a, b) => num(a.desde) - num(b.desde));
  return [{ desde: 0, distribucion: config.distribucion?.length ? config.distribucion : DISTRIBUCION_INICIAL }];
}

/** Porcentajes que regían en la fecha `ms`. */
export function distribucionEn(historial, ms) {
  let d = historial[0]?.distribucion || DISTRIBUCION_INICIAL;
  for (const h of historial) if (num(h.desde) <= ms) d = h.distribucion;
  return d;
}

export const ESTADOS_COMPRA = ['PENDIENTE', 'RECIBIDO', 'CANCELADO'];
// Estados de pedido: recibido → despachado (Enviado) → entregado; o cancelado / devuelto.
// 'pagado' y 'enviado' son estados antiguos: pagado = cobrado sin enviar, enviado = entregado.
const ESTADOS_COBRADOS = ['entregado', 'enviado', 'pagado'];
const ESTADOS_POR_COBRAR = ['por_aprobar', 'recibido', 'pendiente'];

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

const estadoDe = (p) => String(p?.estado || 'recibido').toLowerCase().trim();
// Los envíos nacionales (transportadora) se pagan por adelantado: al pasar a Enviados ya están cobrados.
const cobradoAlEnviar = (p) => !!p?.pagadoAntes || p?.tipoEntrega === 'nacional';
export const estaCobrado = (p) => ESTADOS_COBRADOS.includes(estadoDe(p)) || (estadoDe(p) === 'despachado' && cobradoAlEnviar(p));
export const estaPorCobrar = (p) => ESTADOS_POR_COBRAR.includes(estadoDe(p)) || (estadoDe(p) === 'despachado' && !cobradoAlEnviar(p));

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
  // `costoFijo`: costo por unidad guardado en el pedido al cobrarlo (no cambia después)
  const sumar = (prod, nombre, cantidad, valor, fecha, costoFijo) => {
    const clave = prod?.id || `sin:${nombre.toLowerCase()}`;
    const actual = mapa.get(clave) || {
      id: prod?.id || null,
      producto: prod || null,
      nombre: prod?.nombre || nombre || 'Producto',
      codigo: prod?.codigo || '',
      categoria: prod?.categoria || '',
      precioUnitario: num(prod?.precio),
      cantidad: 0,
      valor: 0,
      costo: 0,
      ultimaVenta: 0,
    };
    actual.cantidad += cantidad;
    actual.valor += valor;
    actual.costo += cantidad * (costoFijo !== undefined && costoFijo !== null && costoFijo !== '' ? num(costoFijo) : num(prod?.costo));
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
          sumar(porId.get(c.id) || porNombre.get(String(c.nombre || '').toLowerCase()), c.nombre, cant, porUnidad * cant, fecha, c.costo);
        }
        continue;
      }
      const nombre = nombreLinea(l);
      const prod = (l.inventarioId && porId.get(l.inventarioId)) || porNombre.get(nombre.toLowerCase());
      sumar(prod, nombre, cantidadLinea(l), precioLinea(l) * cantidadLinea(l), fecha, l.costo);
    }
  }
  return [...mapa.values()].map((v) => ({
    ...v,
    valor: Math.round(v.valor),
    costo: Math.round(v.costo),
    costoUnitario: v.cantidad ? Math.round(v.costo / v.cantidad) : 0,
  }));
}

/**
 * Copia de las líneas del pedido con el costo (y la categoría) de cada producto al momento
 * de cobrarlo. Las líneas que ya tienen costo no se tocan.
 */
export function fijarCostosLineas(productos = [], inventario = []) {
  const porId = new Map(inventario.map((i) => [i.id, i]));
  const porNombre = new Map(inventario.map((i) => [String(i.nombre || '').trim().toLowerCase(), i]));
  const buscar = (id, nombre) => (id && porId.get(id)) || porNombre.get(String(nombre || '').trim().toLowerCase());
  const fijar = (obj, prod) => {
    const extra = {};
    if (obj.costo === undefined || obj.costo === null || obj.costo === '') extra.costo = Math.round(num(prod?.costo));
    if (!obj.categoria && prod?.categoria) extra.categoria = prod.categoria;
    return { ...obj, ...extra };
  };
  return (Array.isArray(productos) ? productos : []).map((l) => {
    if (!l || typeof l !== 'object') return l;
    if (l.tipo === 'combo' && Array.isArray(l.componentes)) {
      return { ...l, componentes: l.componentes.map((c) => fijar(c, buscar(c.id, c.nombre))) };
    }
    return fijar(l, buscar(l.inventarioId, l.name || l.nombre));
  });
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
  const historial = historialDistribucion(config);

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
  const bolsilloCompras = String(distribucionConfig.find((d) => d.compras)?.nombre || '').toUpperCase();
  const comprasPorBolsillo = new Map();
  for (const c of comprasValidas) {
    const b = String(c.bolsillo || bolsilloCompras).toUpperCase();
    comprasPorBolsillo.set(b, (comprasPorBolsillo.get(b) || 0) + totalCompra(c));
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

  const movidoPorBolsillo = new Map();
  const mover = (nombre, v) => {
    const n = String(nombre || '').toUpperCase();
    if (n && n !== LIBRE) movidoPorBolsillo.set(n, (movidoPorBolsillo.get(n) || 0) + v);
  };
  for (const a of ajustes.filter((x) => enRango(fechaMs(x.fecha)))) {
    const v = num(a.valor);
    if (a.tipo === 'bolsillo') {
      // Mover plata entre bolsillos: no cambia el saldo de ninguna cuenta
      mover(a.origen, -v);
      mover(a.destino, v);
    } else if (a.tipo === 'traslado') {
      cuenta(a.cuenta).ajustes -= v;
      cuenta(a.cuentaDestino).ajustes += v;
    } else if (a.tipo === 'egreso') {
      cuenta(a.cuenta).ajustes -= v;
    } else if (a.tipo === 'ingreso' || a.tipo === 'prestamo') {
      // Un préstamo entra a la cuenta como cualquier entrada, pero no es venta
      cuenta(a.cuenta).ajustes += v;
    } else if (a.tipo === 'pago_prestamo') {
      cuenta(a.cuenta).ajustes -= v;
    }
  }

  const listaCuentas = [...cuentas.values()]
    .map((c) => ({ ...c, saldo: c.ingresos - c.egresos + c.ajustes }))
    .filter((c) => cuentasConfig.includes(c.nombre) || c.ingresos || c.egresos || c.ajustes);

  const ingresos = listaCuentas.reduce((a, c) => a + c.ingresos, 0);
  const egresosCuentas = listaCuentas.reduce((a, c) => a + c.egresos, 0);
  const saldo = listaCuentas.reduce((a, c) => a + c.saldo, 0);

  // Cada venta entra a los bolsillos con los porcentajes vigentes el día que se cobró
  const asignadoPorBolsillo = new Map();
  for (const v of ventas) {
    for (const d of distribucionEn(historial, v.fecha)) {
      const n = String(d.nombre).toUpperCase();
      asignadoPorBolsillo.set(n, (asignadoPorBolsillo.get(n) || 0) + v.subtotal * (num(d.porcentaje) / 100));
    }
  }
  const distribucion = distribucionConfig.map((d) => {
    const n = String(d.nombre).toUpperCase();
    const asignado = asignadoPorBolsillo.get(n) || 0;
    const movido = movidoPorBolsillo.get(n) || 0;
    const usado = (gastoPorCategoria.get(n) || 0) + (comprasPorBolsillo.get(n) || 0);
    return { ...d, asignado, movido, usado, disponible: asignado + movido - usado };
  });
  const totalEnBolsillos = distribucion.reduce((a, d) => a + d.disponible, 0);

  const prestamos = resumenPrestamos(ajustes);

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
    totalDisponible: totalEnBolsillos,
    // Lo que hay en las cuentas y no está guardado en ningún bolsillo (como la cuenta principal del banco)
    libre: saldo - totalEnBolsillos,
    porCobrar,
    totalPorCobrar: porCobrar.reduce((a, p) => a + subtotalPedido(p), 0),
    prestamos,
    deudaPrestamos: prestamos.reduce((a, x) => a + x.pendiente, 0),
    ventasSinCuenta: ventas.filter((v) => v.pagos.some((x) => x.medio === SIN_CUENTA)).length,
  };
}

/**
 * Préstamos recibidos (siempre todos, sin importar el periodo) con lo pagado y lo que falta.
 * Un préstamo es un ajuste tipo "prestamo"; cada abono es un ajuste "pago_prestamo" con su prestamoId.
 */
export function resumenPrestamos(ajustes = []) {
  const pagos = new Map();
  for (const a of ajustes) {
    if (a.tipo !== 'pago_prestamo' || !a.prestamoId) continue;
    pagos.set(a.prestamoId, [...(pagos.get(a.prestamoId) || []), a]);
  }
  return ajustes
    .filter((a) => a.tipo === 'prestamo')
    .map((a) => {
      const abonos = (pagos.get(a.id) || []).sort((x, y) => fechaMs(x.fecha) - fechaMs(y.fecha));
      const valor = num(a.valor);
      const pagado = abonos.reduce((t, x) => t + num(x.valor), 0);
      return { ...a, valor, pagado, pendiente: Math.max(0, valor - pagado), abonos };
    })
    .sort((x, y) => (y.pendiente > 0) - (x.pendiente > 0) || fechaMs(y.fecha) - fechaMs(x.fecha));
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

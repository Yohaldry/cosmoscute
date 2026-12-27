import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useSesionCliente } from '../cliente/SesionCliente';
import { notificar } from '../ui/Notificaciones';
import { leerPedidosDe, leerPagosDrop, guardarAvisosVistos, guardarEventosVistos, fechaDe, grupoEstado } from '../../lib/socios';
import { leerEventosDrop } from '../../lib/eventosDrop';
import { numeroDePedido } from '../../lib/numeroPedido';
import { formatearPrecio } from '../../lib/tienda';

// Notificaciones de los socios: el dropshipper se entera de cada venta de su tienda y
// de cuando se finaliza (su ganancia pasa a disponible); el mayorista, de cómo van sus
// pedidos. Se revisa cada minuto con la página abierta. Lo ya visto se guarda en su
// perfil, así el contador es el mismo en el celular y en el computador.

export const AvisosContext = createContext({ avisos: [], recientes: [], sinLeer: 0, marcarLeidos: () => {}, activo: false });
const CADA_MS = 60 * 1000;

function textoAviso(p, rol, nuevo) {
  const n = numeroDePedido(p);
  const ganancia = typeof p.gananciaDrop === 'number' && p.gananciaDrop > 0 ? ` · tu ganancia ${formatearPrecio(p.gananciaDrop)}` : '';
  const g = grupoEstado(p.estado);
  if (rol === 'dropshipping') {
    if (g === 'entregado') return { icono: '✅', titulo: `Pedido ${n} entregado`, texto: `La ganancia ya está en tu saldo disponible${ganancia}.` };
    if (g === 'cancelado') return { icono: '❌', titulo: `Pedido ${n} cancelado`, texto: 'Esta venta no genera ganancia.' };
    if (g === 'devuelto') return { icono: '↩️', titulo: `Pedido ${n} devuelto`, texto: 'El cliente devolvió el pedido; esta venta no genera ganancia.' };
    if (nuevo) return { icono: '🛍️', titulo: '¡Nueva venta en tu tienda!', texto: `${p.nombre || 'Un cliente'} hizo el pedido ${n} por ${formatearPrecio(p.precio)}${ganancia}.` };
    if (g === 'enviado') return { icono: '🚚', titulo: `Pedido ${n} enviado`, texto: 'Va en camino. Cuando se entregue, tu ganancia queda disponible.' };
    return { icono: '⏳', titulo: `Pedido ${n} en proceso`, texto: 'Cosmos lo está preparando.' };
  }
  if (g === 'enviado') return { icono: '🚚', titulo: `Tu pedido ${n} fue enviado`, texto: 'Pronto lo recibes.' };
  if (g === 'entregado') return { icono: '✅', titulo: `Tu pedido ${n} fue entregado`, texto: '¡Gracias por tu compra!' };
  if (g === 'cancelado') return { icono: '❌', titulo: `Tu pedido ${n} fue cancelado`, texto: 'Escríbenos si tienes dudas.' };
  if (g === 'devuelto') return { icono: '↩️', titulo: `Tu pedido ${n} fue devuelto`, texto: 'Escríbenos si tienes dudas.' };
  if (nuevo) return { icono: '📦', titulo: `Recibimos tu pedido ${n}`, texto: 'Lo estamos preparando.' };
  return { icono: '⏳', titulo: `Pedido ${n} en preparación`, texto: 'Te avisamos cuando salga.' };
}

/** Movimientos de la tienda del dropshipper: visitas, productos vistos y carrito. */
export function textoEvento(e) {
  if (e.tipo === 'pago') return { icono: '💸', titulo: '¡Te pagamos!', texto: `Cosmos te consignó ${formatearPrecio(e.monto)}${e.medio ? ` por ${e.medio}` : ''}. Toca para ver el comprobante.` };
  if (e.tipo === 'carrito') return { icono: '🛒', titulo: '¡Agregaron al carrito!', texto: `Un cliente agregó ${e.cantidad > 1 ? `${e.cantidad} × ` : ''}${e.producto || 'un producto'} en tu tienda.` };
  if (e.tipo === 'producto') return { icono: '✨', titulo: 'Están mirando un producto', texto: `Un cliente abrió ${e.producto || 'un producto'} en tu tienda.` };
  return { icono: '👀', titulo: 'Alguien abrió tu tienda', texto: 'Un cliente entró a tu link de catálogo.' };
}

export function AvisosSocioProvider({ children }) {
  const { usuario, perfil, esMayorista, esDropshipper } = useSesionCliente();
  const uid = usuario?.uid;
  const [pedidos, setPedidos] = useState([]);
  const [vistos, setVistos] = useState(null);
  const [cargados, setCargados] = useState(false);
  const [eventos, setEventos] = useState([]);
  const [eventosHasta, setEventosHasta] = useState(0);
  const yaAvisados = useRef(new Set());

  // Lo visto viene del perfil; la primera vez se toma como visto todo lo que ya existía
  useEffect(() => { setVistos(perfil ? perfil.avisosVistos || null : null); setEventosHasta(Number(perfil?.eventosVistosHasta) || 0); }, [perfil]);

  const revisar = useCallback(async () => {
    if (!uid || (!esMayorista && !esDropshipper)) return;
    try {
      const listas = await Promise.all([
        esDropshipper ? leerPedidosDe('dropshipperUid', uid).then((l) => l.map((p) => ({ ...p, _rol: 'dropshipping' }))) : [],
        esMayorista ? leerPedidosDe('mayoristaUid', uid).then((l) => l.map((p) => ({ ...p, _rol: 'mayorista' }))) : [],
      ]);
      setPedidos([...listas[0], ...listas[1]]);
      setCargados(true);
      if (esDropshipper) {
        const [ev, pagos] = await Promise.all([leerEventosDrop(uid, 60).catch(() => []), leerPagosDrop(uid).catch(() => [])]);
        const dePagos = pagos.filter((x) => x.fecha?.seconds).map((x) => ({ id: `pago-${x.id}`, tipo: 'pago', monto: x.monto, medio: x.medio, ms: x.fecha.seconds * 1000 }));
        setEventos([...ev, ...dePagos]);
      }
    } catch { /* sin conexión: se intenta en la próxima vuelta */ }
  }, [uid, esMayorista, esDropshipper]);

  useEffect(() => {
    if (!uid) { setPedidos([]); setEventos([]); setCargados(false); return undefined; }
    revisar();
    const id = setInterval(() => { if (!document.hidden) revisar(); }, CADA_MS);
    const alVolver = () => { if (!document.hidden) revisar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', alVolver); };
  }, [uid, revisar]);

  // Primera vez: todo lo existente cuenta como visto (no se inunda de avisos viejos).
  // Se guarda aunque no haya pedidos, para que la primera venta sí avise.
  useEffect(() => {
    if (!uid || vistos !== null || !perfil || !cargados) return;
    const base = Object.fromEntries(pedidos.map((p) => [p.firebaseId, p.estado]));
    setVistos(base);
    guardarAvisosVistos(uid, base).catch(() => {});
  }, [uid, vistos, perfil, pedidos, cargados]);

  const avisos = useMemo(() => {
    if (!vistos) return [];
    const dePedidos = pedidos
      .filter((p) => vistos[p.firebaseId] !== p.estado)
      .map((p) => ({ id: `${p.firebaseId}:${p.estado}`, pedido: p, ...textoAviso(p, p._rol, !(p.firebaseId in vistos)) }));
    const deEventos = eventos.filter((e) => e.ms > eventosHasta).map((e) => ({ id: `ev:${e.id}`, evento: e, ...textoEvento(e) }));
    return [...dePedidos, ...deEventos];
  }, [pedidos, vistos, eventos, eventosHasta]);

  // Aviso flotante para lo nuevo mientras navega
  useEffect(() => {
    const nuevos = avisos.filter((a) => !yaAvisados.current.has(a.id));
    nuevos.forEach((a) => yaAvisados.current.add(a.id));
    nuevos.slice(0, 3).forEach((a) => notificar.info(a.texto, { titulo: `${a.icono} ${a.titulo}`, duracion: 6000 }));
    if (nuevos.length > 3) notificar.info(`Tienes ${nuevos.length - 3} notificaciones más en la campana 🔔`, { duracion: 6000 });
  }, [avisos]);

  // Lo más reciente primero, leído o no, como la lista de notificaciones de una red social
  const recientes = useMemo(() => [
    ...pedidos.map((p) => ({
      id: `${p.firebaseId}:${p.estado}`,
      pedido: p,
      fecha: fechaDe(p),
      noLeido: !!vistos && vistos[p.firebaseId] !== p.estado,
      ...textoAviso(p, p._rol, grupoEstado(p.estado) === 'recibido'),
    })),
    ...eventos.map((e) => ({ id: `ev:${e.id}`, evento: e, fecha: e.ms, noLeido: e.ms > eventosHasta, ...textoEvento(e) })),
  ].sort((a, b) => b.fecha - a.fecha).slice(0, 40), [pedidos, vistos, eventos, eventosHasta]);

  const marcarLeidos = useCallback(() => {
    if (!uid || !avisos.length) return;
    const nuevos = { ...(vistos || {}), ...Object.fromEntries(pedidos.map((p) => [p.firebaseId, p.estado])) };
    setVistos(nuevos);
    guardarAvisosVistos(uid, nuevos).catch(() => {});
    const hasta = Math.max(eventosHasta, ...eventos.map((e) => e.ms));
    if (hasta > eventosHasta) { setEventosHasta(hasta); guardarEventosVistos(uid, hasta).catch(() => {}); }
  }, [uid, avisos.length, vistos, pedidos, eventos, eventosHasta]);

  const activo = !!uid && (esMayorista || esDropshipper);
  const valor = useMemo(() => ({ avisos, recientes, sinLeer: avisos.length, marcarLeidos, revisar, activo, pedidos, eventos }), [avisos, recientes, marcarLeidos, revisar, activo, pedidos, eventos]);
  return <AvisosContext.Provider value={valor}>{children}</AvisosContext.Provider>;
}

export const useAvisosSocio = () => useContext(AvisosContext);

/** Globito verde con el número de avisos sin leer. */
export function Contador({ n, className = '' }) {
  if (!n) return null;
  return <span className={`grid min-w-[1.25rem] place-items-center rounded-full bg-menta-500 px-1 text-[10px] font-black leading-5 text-white ring-2 ring-white ${className}`} aria-label={`${n} notificaciones nuevas`}>{n > 9 ? '9+' : n}</span>;
}

function hace(valor) {
  // Acepta milisegundos o una fecha (antes un número aquí hacía caer la página)
  const fecha = valor instanceof Date ? valor : new Date(Number(valor) || 0);
  if (!valor || Number.isNaN(fecha.getTime())) return '';
  const min = Math.max(0, Math.round((Date.now() - fecha.getTime()) / 60000));
  if (min < 1) return 'Ahora';
  if (min < 60) return `Hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.round(h / 24);
  if (d < 7) return `Hace ${d} ${d === 1 ? 'día' : 'días'}`;
  return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}

/**
 * Campana de notificaciones del encabezado (solo socios). Al abrirla se marcan como
 * leídas y el número desaparece hasta que llegue algo nuevo.
 */
export function CampanaAvisos() {
  const { recientes, sinLeer, marcarLeidos, activo } = useAvisosSocio();
  const [abierta, setAbierta] = useState(false);
  const [resaltar, setResaltar] = useState(() => new Set());
  const caja = useRef(null);
  const ir = useNavigate();

  useEffect(() => {
    if (!abierta) return undefined;
    const fuera = (e) => { if (caja.current && !caja.current.contains(e.target)) setAbierta(false); };
    const tecla = (e) => { if (e.key === 'Escape') setAbierta(false); };
    document.addEventListener('pointerdown', fuera);
    window.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fuera); window.removeEventListener('keydown', tecla); };
  }, [abierta]);

  // Si llegan avisos nuevos con la campana abierta, también se dan por vistos
  useEffect(() => { if (abierta && sinLeer) { setResaltar((r) => new Set([...r, ...recientes.filter((a) => a.noLeido).map((a) => a.id)])); marcarLeidos(); } }, [abierta, sinLeer, recientes, marcarLeidos]);

  if (!activo) return null;

  const alternar = () => {
    if (!abierta) setResaltar(new Set(recientes.filter((a) => a.noLeido).map((a) => a.id)));
    setAbierta((v) => !v);
  };

  return (
    <div ref={caja} className="relative">
      <button type="button" onClick={alternar} aria-label={sinLeer ? `Notificaciones: ${sinLeer} nuevas` : 'Notificaciones'} aria-expanded={abierta}
        className={`relative grid h-11 w-11 place-items-center rounded-2xl border-2 border-tinta bg-white text-tinta shadow-sticker-sm transition hover:-translate-y-0.5 hover:shadow-sticker active:translate-y-0 ${abierta ? 'bg-lavanda-50' : ''}`}>
        <Bell className={`h-5 w-5 ${sinLeer ? 'animate-campana origin-top' : ''}`} />
        <Contador n={sinLeer} className="absolute -right-2 -top-2" />
      </button>

      {abierta && (
        <div role="dialog" aria-label="Notificaciones"
          className="fixed inset-x-3 top-[4.75rem] z-[60] overflow-hidden rounded-3xl border-2 border-tinta bg-white shadow-flotante animate-fade-up sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+0.6rem)] sm:w-96">
          <div className="flex items-center justify-between border-b border-tinta-50 px-4 py-3">
            <p className="font-display text-lg font-bold text-tinta">Notificaciones</p>
            <Bell className="h-4 w-4 text-lavanda-500" />
          </div>
          <ul className="scroll-suave max-h-[65vh] overflow-y-auto py-1">
            {recientes.length === 0 && <li className="px-4 py-10 text-center text-sm text-tinta-300">Aún no tienes notificaciones 🔔</li>}
            {recientes.map((a) => {
              const nueva = resaltar.has(a.id);
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => { setAbierta(false); ir(a.evento?.tipo === 'pago' ? '/dropshipping?vista=billetera' : a.pedido?._rol === 'mayorista' ? '/mayorista' : '/dropshipping'); }}
                    className={`flex w-full gap-3 px-3 py-2.5 text-left transition hover:bg-lavanda-50 ${nueva ? 'bg-menta-50/70' : ''}`}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-lavanda-100 text-xl" aria-hidden="true">{a.icono}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-tinta">{a.titulo}</span>
                      <span className="block text-xs leading-snug text-tinta-500">{a.texto}</span>
                      <span className={`mt-0.5 block text-[11px] font-bold ${nueva ? 'text-menta-600' : 'text-tinta-300'}`}>{hace(a.fecha)}</span>
                    </span>
                    {nueva && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-menta-500" aria-label="Nueva" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

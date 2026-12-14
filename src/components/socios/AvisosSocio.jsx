import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSesionCliente } from '../cliente/SesionCliente';
import { notificar } from '../ui/Notificaciones';
import { leerPedidosDe, guardarAvisosVistos } from '../../lib/socios';
import { numeroDePedido } from '../../lib/numeroPedido';
import { formatearPrecio } from '../../lib/tienda';

// Notificaciones de los socios: el dropshipper se entera de cada venta de su tienda y
// de cuando se finaliza (su ganancia pasa a disponible); el mayorista, de cómo van sus
// pedidos. Se revisa cada minuto con la página abierta. Lo ya visto se guarda en su
// perfil, así el contador es el mismo en el celular y en el computador.

const AvisosContext = createContext({ avisos: [], sinLeer: 0, marcarLeidos: () => {} });
const CADA_MS = 60 * 1000;

function textoAviso(p, rol, nuevo) {
  const n = numeroDePedido(p);
  const ganancia = typeof p.gananciaDrop === 'number' && p.gananciaDrop > 0 ? ` · tu ganancia ${formatearPrecio(p.gananciaDrop)}` : '';
  if (rol === 'dropshipping') {
    if (p.estado === 'enviado') return { icono: '✅', titulo: `Pedido ${n} finalizado`, texto: `La ganancia ya está en tu saldo disponible${ganancia}.` };
    if (p.estado === 'cancelado') return { icono: '❌', titulo: `Pedido ${n} cancelado`, texto: 'Esta venta no genera ganancia.' };
    if (nuevo) return { icono: '🛍️', titulo: '¡Nueva venta en tu tienda!', texto: `${p.nombre || 'Un cliente'} hizo el pedido ${n} por ${formatearPrecio(p.precio)}${ganancia}.` };
    if (p.estado === 'pagado') return { icono: '💳', titulo: `Pedido ${n} pagado`, texto: 'El cliente ya pagó. Falta el envío para que tu ganancia quede disponible.' };
    return { icono: '⏳', titulo: `Pedido ${n} en proceso`, texto: 'Cosmos está gestionando el pago con el cliente.' };
  }
  if (p.estado === 'enviado') return { icono: '🚚', titulo: `Tu pedido ${n} fue enviado`, texto: 'Pronto lo recibes.' };
  if (p.estado === 'cancelado') return { icono: '❌', titulo: `Tu pedido ${n} fue cancelado`, texto: 'Escríbenos si tienes dudas.' };
  if (p.estado === 'pagado') return { icono: '💳', titulo: `Pago del pedido ${n} confirmado`, texto: 'Lo estamos preparando.' };
  if (nuevo) return { icono: '📦', titulo: `Recibimos tu pedido ${n}`, texto: 'Te contactamos para el pago y el envío.' };
  return { icono: '⏳', titulo: `Pedido ${n} pendiente de pago`, texto: 'Te contactamos para el pago.' };
}

export function AvisosSocioProvider({ children }) {
  const { usuario, perfil, esMayorista, esDropshipper } = useSesionCliente();
  const uid = usuario?.uid;
  const [pedidos, setPedidos] = useState([]);
  const [vistos, setVistos] = useState(null);
  const yaAvisados = useRef(new Set());

  // Lo visto viene del perfil; la primera vez se toma como visto todo lo que ya existía
  useEffect(() => { setVistos(perfil ? perfil.avisosVistos || null : null); }, [perfil]);

  const revisar = useCallback(async () => {
    if (!uid || (!esMayorista && !esDropshipper)) return;
    try {
      const listas = await Promise.all([
        esDropshipper ? leerPedidosDe('dropshipperUid', uid).then((l) => l.map((p) => ({ ...p, _rol: 'dropshipping' }))) : [],
        esMayorista ? leerPedidosDe('mayoristaUid', uid).then((l) => l.map((p) => ({ ...p, _rol: 'mayorista' }))) : [],
      ]);
      setPedidos([...listas[0], ...listas[1]]);
    } catch { /* sin conexión: se intenta en la próxima vuelta */ }
  }, [uid, esMayorista, esDropshipper]);

  useEffect(() => {
    if (!uid) { setPedidos([]); return undefined; }
    revisar();
    const id = setInterval(() => { if (!document.hidden) revisar(); }, CADA_MS);
    const alVolver = () => { if (!document.hidden) revisar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', alVolver); };
  }, [uid, revisar]);

  // Primera vez: todo lo existente cuenta como visto (no se inunda de avisos viejos)
  useEffect(() => {
    if (!uid || vistos !== null || !perfil || !pedidos.length) return;
    const base = Object.fromEntries(pedidos.map((p) => [p.firebaseId, p.estado]));
    setVistos(base);
    guardarAvisosVistos(uid, base).catch(() => {});
  }, [uid, vistos, perfil, pedidos]);

  const avisos = useMemo(() => {
    if (!vistos) return [];
    return pedidos
      .filter((p) => vistos[p.firebaseId] !== p.estado)
      .map((p) => ({ id: `${p.firebaseId}:${p.estado}`, pedido: p, ...textoAviso(p, p._rol, !(p.firebaseId in vistos)) }));
  }, [pedidos, vistos]);

  // Aviso flotante para lo nuevo mientras navega
  useEffect(() => {
    for (const a of avisos) {
      if (yaAvisados.current.has(a.id)) continue;
      yaAvisados.current.add(a.id);
      notificar.info(a.texto, { titulo: `${a.icono} ${a.titulo}`, duracion: 6000 });
    }
  }, [avisos]);

  const marcarLeidos = useCallback(() => {
    if (!uid || !avisos.length) return;
    const nuevos = { ...(vistos || {}), ...Object.fromEntries(pedidos.map((p) => [p.firebaseId, p.estado])) };
    setVistos(nuevos);
    guardarAvisosVistos(uid, nuevos).catch(() => {});
  }, [uid, avisos.length, vistos, pedidos]);

  const valor = useMemo(() => ({ avisos, sinLeer: avisos.length, marcarLeidos, revisar }), [avisos, marcarLeidos, revisar]);
  return <AvisosContext.Provider value={valor}>{children}</AvisosContext.Provider>;
}

export const useAvisosSocio = () => useContext(AvisosContext);

/** Globito rojo con el número de avisos sin leer. */
export function Contador({ n, className = '' }) {
  if (!n) return null;
  return <span className={`grid min-w-[1.25rem] place-items-center rounded-full bg-chicle-500 px-1 text-[10px] font-black leading-5 text-white ring-2 ring-white ${className}`} aria-label={`${n} notificaciones nuevas`}>{n > 9 ? '9+' : n}</span>;
}

/** Lista de notificaciones (se marcan como leídas al verlas). */
export function ListaAvisos({ rol }) {
  const { avisos, marcarLeidos } = useAvisosSocio();
  const propios = avisos.filter((a) => !rol || a.pedido._rol === rol);
  const [mostrados] = useState(propios);
  useEffect(() => { marcarLeidos(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!mostrados.length) return <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-300">No tienes notificaciones nuevas 🔔</p>;
  return (
    <ul className="space-y-2">
      {mostrados.map((a) => (
        <li key={a.id} className="flex gap-3 rounded-3xl border-2 border-lavanda-200 bg-lavanda-50 p-3 animate-fade-up">
          <span className="text-2xl" aria-hidden="true">{a.icono}</span>
          <div className="min-w-0">
            <p className="font-bold text-tinta">{a.titulo}</p>
            <p className="text-sm text-tinta-600">{a.texto}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { useSesionCliente } from './SesionCliente';
import { leerPedidosDe, ESTADOS_PEDIDO, POR_RECIBIR, fechaDe } from '../../lib/socios';
import { formatearPrecio } from '../../lib/tienda';
import { numeroDePedido } from '../../lib/numeroPedido';

export function TarjetaPedido({ pedido, extra }) {
  const e = ESTADOS_PEDIDO[pedido.estado] || { texto: pedido.estado, clase: 'bg-tinta-50 text-tinta-500' };
  const fecha = fechaDe(pedido);
  return (
    <li className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-lg font-bold text-tinta">{numeroDePedido(pedido)}</p>
          <p className="text-xs text-tinta-300">{fecha ? new Date(fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) : pedido.fecha}</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${e.clase}`}>{e.texto}</span>
      </div>
      <ul className="mt-3 space-y-1 text-sm text-tinta-700">
        {(pedido.productos || []).map((p, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span className="truncate">{typeof p === 'string' ? p : `${p.quantity || 1}× ${p.name}`}</span>
            {typeof p !== 'string' && <span className="shrink-0 text-tinta-500">{formatearPrecio((p.price || 0) * (p.quantity || 1))}</span>}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-end justify-between border-t border-dashed border-tinta-100 pt-2">
        <span className="text-xs text-tinta-300">{pedido.tipoEntrega === 'tienda' ? 'Recoge en tienda' : pedido.direccion}</span>
        <span className="font-display text-lg font-bold text-tinta">{formatearPrecio(pedido.precio)}</span>
      </div>
      {extra}
    </li>
  );
}

export function ListaPedidos({ pedidos, cargando, vacio = 'Aún no tienes pedidos.', extra }) {
  if (cargando) return <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="esqueleto h-32" />)}</div>;
  if (!pedidos.length) return <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-300">{vacio}</p>;
  return <ul className="space-y-3">{pedidos.map((p) => <TarjetaPedido key={p.firebaseId} pedido={p} extra={extra?.(p)} />)}</ul>;
}

/** Envuelve una página de la cuenta: pide sesión si no la hay. */
export function PaginaCuenta({ titulo, subtitulo, icono: Icono = ShoppingBag, children, requiere }) {
  const sesion = useSesionCliente();
  const { usuario, cargando, abrirAcceso } = sesion;
  if (cargando) return <div className="mx-auto max-w-3xl px-4 py-10"><div className="esqueleto h-40" /></div>;
  const bloqueado = !usuario ? 'sesion' : requiere && !requiere(sesion) ? 'permiso' : null;
  return (
    <div className="mx-auto max-w-3xl px-4 pb-32 pt-6 sm:px-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-tinta bg-lavanda-200 text-tinta shadow-sticker-sm"><Icono className="h-6 w-6" /></span>
        <div>
          <h1 className="font-display text-2xl font-bold text-tinta">{titulo}</h1>
          {subtitulo && <p className="text-sm text-tinta-500">{subtitulo}</p>}
        </div>
      </div>
      {bloqueado === 'sesion' ? (
        <div className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center">
          <p className="text-sm text-tinta-500">Inicia sesión para ver esta sección.</p>
          <button onClick={() => abrirAcceso()} className="btn-primario mt-4">Iniciar sesión</button>
        </div>
      ) : bloqueado === 'permiso' ? (
        <div className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center">
          <p className="text-sm text-tinta-500">Esta sección es solo para socios aprobados. Postúlate desde el menú ☰.</p>
          <Link to="/" className="btn-primario mt-4">Volver a la tienda</Link>
        </div>
      ) : children}
    </div>
  );
}

function Contenido() {
  const { usuario } = useSesionCliente();
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [ver, setVer] = useState('curso');
  useEffect(() => {
    leerPedidosDe('clienteUid', usuario.uid).then(setPedidos).catch(() => setPedidos([])).finally(() => setCargando(false));
  }, [usuario.uid]);
  const enCurso = pedidos.filter((p) => POR_RECIBIR.includes(p.estado));
  const lista = ver === 'curso' ? enCurso : pedidos;
  return (
    <>
      <div className="mb-4 inline-flex rounded-2xl bg-lavanda-50 p-1">
        {[['curso', `Por recibir (${enCurso.length})`], ['todos', `Todos (${pedidos.length})`]].map(([id, t]) => (
          <button key={id} onClick={() => setVer(id)} className={`rounded-xl px-4 py-2 text-sm font-bold transition ${ver === id ? 'bg-white text-lavanda-600 shadow' : 'text-tinta-500'}`}>{t}</button>
        ))}
      </div>
      <ListaPedidos pedidos={lista} cargando={cargando} vacio={ver === 'curso' ? 'No tienes pedidos en camino.' : 'Aún no tienes pedidos.'} />
    </>
  );
}

export default function MisPedidos() {
  return (
    <PaginaCuenta titulo="Mis pedidos" subtitulo="Aquí ves el estado de tus compras">
      <Contenido />
    </PaginaCuenta>
  );
}

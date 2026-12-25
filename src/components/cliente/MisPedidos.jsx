import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Globe } from 'lucide-react';
import { confirmar } from '../ui/Notificaciones';
import { useSesionCliente } from './SesionCliente';
import { infoEstado, fechaDe } from '../../lib/socios';
import { formatearPrecio } from '../../lib/tienda';
import { numeroDePedido } from '../../lib/numeroPedido';

export function TarjetaPedido({ pedido, extra }) {
  const e = infoEstado(pedido.estado);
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
        <span className="text-xs text-tinta-300">{pedido.tipoEntrega === 'tienda' ? 'Recoge en tienda' : `${pedido.tipoEntrega === 'nacional' ? '📦 ' : ''}${pedido.direccion}${pedido.tipoEntrega === 'nacional' ? `, ${pedido.ciudad}` : ''}`}</span>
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
  const { usuario, cargando, abrirAcceso, salir } = sesion;
  const navegar = useNavigate();
  const esSocio = sesion.esMayorista || sesion.esDropshipper;
  const verWebPrincipal = async () => {
    const ok = await confirmar({
      titulo: '¿Quieres ver la web principal? 🌐',
      mensaje: 'Para ver la tienda principal de Cosmos Cute tienes que cerrar sesión. Cuando quieras volver a tu panel, solo entra de nuevo con tu cuenta 💜',
      textoConfirmar: 'Cerrar sesión e ir', textoCancelar: 'Seguir en mi panel',
    });
    if (!ok) return;
    await salir();
    navegar('/', { replace: true });
  };
  if (cargando) return <div className="mx-auto max-w-3xl px-4 py-10"><div className="esqueleto h-40" /></div>;
  const bloqueado = !usuario ? 'sesion' : requiere && !requiere(sesion) ? 'permiso' : null;
  return (
    <div className="mx-auto max-w-3xl px-4 pb-32 pt-6 sm:px-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-tinta bg-lavanda-200 text-tinta shadow-sticker-sm"><Icono className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-bold text-tinta">{titulo}</h1>
          {subtitulo && <p className="text-sm text-tinta-500">{subtitulo}</p>}
        </div>
        {esSocio && !bloqueado && (
          <button onClick={verWebPrincipal} className="btn-fantasma shrink-0 px-3 py-2 text-xs" title="Ver la web principal">
            <Globe className="h-4 w-4" /> <span className="hidden sm:inline">Ver la web principal</span><span className="sm:hidden">Ver web</span>
          </button>
        )}
      </div>
      {bloqueado === 'sesion' ? (
        <div className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center">
          <p className="text-sm text-tinta-500">Esta sección es para mayoristas y dropshippers. Entra con tu cuenta de socio.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button onClick={() => abrirAcceso()} className="btn-primario">Entrar</button>
            <Link to="/trabaja-con-nosotros" className="btn-secundario">Quiero ser socio</Link>
          </div>
        </div>
      ) : bloqueado === 'permiso' ? (
        <div className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center">
          <p className="text-sm text-tinta-500">Tu panel se activa cuando Cosmos apruebe tu postulación. Te avisaremos por WhatsApp 💜</p>
          <Link to="/trabaja-con-nosotros" className="btn-primario mt-4">Ver el estado de mi postulación</Link>
        </div>
      ) : children}
    </div>
  );
}

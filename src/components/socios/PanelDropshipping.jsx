import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { anunciarPanel } from '../../lib/presencia';
import { Rocket, Search, Copy, Share2, Wallet, Clock, CheckCircle2, Store, Save, Banknote, FileText, Upload, X, Check, Minus } from 'lucide-react';
import { useSesionCliente } from '../cliente/SesionCliente';
import { PaginaCuenta, ListaPedidos } from '../cliente/MisPedidos';
import { notificar, confirmar } from '../ui/Notificaciones';
import { useCatalogoSocio, Pestanas, Terminos, unidadesDe, FichaProductoSocio } from './comun';
import DatosBancarios, { useDatosBancarios, AvisoDatosBancarios } from './DatosBancarios';
import ResumenDrop from './ResumenDrop';
import { leerTiendaDrop, guardarTiendaDrop, limpiarSlug, leerPedidosDe, leerPagosDrop, gananciaPedido, estaEnCurso, estaEntregado, grupoEstado, fechaDe } from '../../lib/socios';
import { guardarPerfil } from '../../lib/clientes';
import { formatearPrecio, precioProducto } from '../../lib/tienda';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';
import { abrirArchivo } from '../../lib/sociosComun';
import HojaModal from '../ui/HojaModal';
import { avisoSolicitudRetiro } from '../../lib/correos';

const enlaceTienda = (slug) => `${window.location.origin}/t/${slug}`;

/** Primer paso: elegir el nombre y el link de la tienda. */
function CrearTienda({ perfil, uid, onCreada }) {
  const [nombre, setNombre] = useState(`Tienda de ${perfil.nombre ? perfil.nombre.charAt(0) + perfil.nombre.slice(1).toLowerCase() : ''}`.trim());
  const [slug, setSlug] = useState(limpiarSlug(nombre));
  const [tocado, setTocado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const crear = async (e) => {
    e.preventDefault();
    const s = limpiarSlug(slug);
    if (s.length < 3) return notificar.aviso('El link debe tener al menos 3 letras.');
    setGuardando(true);
    try {
      if (await leerTiendaDrop(s)) { notificar.aviso('Ese link ya lo tiene otra tienda. Prueba con otro.'); return; }
      await guardarTiendaDrop(s, { uid, slug: s, nombre: nombre.trim(), duenoNombre: `${perfil.nombre || ''} ${perfil.apellido || ''}`.trim(), descripcion: '', foto: perfil.foto || '', productos: {}, activa: true });
      await guardarPerfil(uid, perfil, { tiendaSlug: s });
      notificar.exito('¡Tu tienda quedó creada! Ahora elige tus productos y tus precios. 🚀');
      onCreada(s);
    } catch {
      notificar.error('No se pudo crear la tienda. Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={crear} className="space-y-4 rounded-3xl border-2 border-lavanda-200 bg-white p-5">
      <p className="font-display text-lg font-bold text-tinta">Crea tu tienda 🚀</p>
      <label className="block"><span className="etiqueta">Nombre de tu tienda</span>
        <input value={nombre} onChange={(e) => { setNombre(e.target.value); if (!tocado) setSlug(limpiarSlug(e.target.value)); }} className="campo" required maxLength={40} />
      </label>
      <label className="block"><span className="etiqueta">Tu link</span>
        <div className="flex items-center rounded-2xl border-2 border-tinta-100 bg-papel pl-3 text-sm text-tinta-500">
          <span className="shrink-0">{window.location.host}/t/</span>
          <input value={slug} onChange={(e) => { setTocado(true); setSlug(limpiarSlug(e.target.value)); }} className="min-w-0 flex-1 bg-transparent py-3 pr-3 font-bold text-tinta outline-none" required />
        </div>
      </label>
      <button disabled={guardando} className="btn-primario w-full py-3">{guardando ? 'Creando…' : 'Crear mi tienda'}</button>
    </form>
  );
}

function MiTienda({ slug, catalogo, puedeCompartir, onCompletarBanco, dueno = '' }) {
  const { productos, cargando } = catalogo;
  const [tienda, setTienda] = useState(null);
  const [precios, setPrecios] = useState({}); // { id: precio } (vacío = no está en la tienda)
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [cambios, setCambios] = useState(false);
  const [viendo, setViendo] = useState(null);
  const [filtro, setFiltro] = useState('todos'); // todos | activos | inactivos

  useEffect(() => {
    leerTiendaDrop(slug).then((t) => { setTienda(t); setPrecios(Object.fromEntries(Object.entries(t?.productos || {}).map(([k, v]) => [k, String(v)]))); });
  }, [slug]);

  // Un producto está en la tienda mientras su interruptor esté prendido, aunque el precio quede vacío al escribirlo
  const errores = useMemo(() => productos.filter((p) => p.id in precios && (!Number(precios[p.id]) || Number(precios[p.id]) < p.precioSocio)).map((p) => p.id), [productos, precios]);
  const enTienda = productos.filter((p) => p.id in precios).length;

  const cambiarPrecio = (id, v) => { setCambios(true); setPrecios((x) => ({ ...x, [id]: v.replace(/\D/g, '') })); };
  const alternar = (p) => {
    setCambios(true);
    setPrecios((x) => {
      if (p.id in x) { const { [p.id]: _fuera, ...resto } = x; return resto; }
      return { ...x, [p.id]: String(Math.max(p.precioSocio, precioProducto(p).precio)) };
    });
  };

  const precioInicial = (p) => String(Math.max(p.precioSocio, precioProducto(p).precio));
  // Activa o quita de una vez todos los productos que se ven en la lista (según la búsqueda y el filtro)
  const activarTodos = (lista) => {
    const faltan = lista.filter((p) => !(p.id in precios));
    if (!faltan.length) return;
    setCambios(true);
    setPrecios((x) => ({ ...x, ...Object.fromEntries(faltan.map((p) => [p.id, precioInicial(p)])) }));
    notificar.exito(`${faltan.length} producto${faltan.length === 1 ? '' : 's'} agregado${faltan.length === 1 ? '' : 's'} con el precio de la web. Ajusta tus precios y guarda 💜`);
  };
  const quitarTodos = async (lista) => {
    const quitar = lista.filter((p) => p.id in precios);
    if (!quitar.length) return;
    if (quitar.length > 1 && !(await confirmar({ titulo: `¿Quitar ${quitar.length} productos de tu tienda?`, mensaje: 'Dejarán de verse en tu link cuando guardes los cambios. Puedes volver a activarlos cuando quieras.', textoConfirmar: 'Sí, quitarlos', peligro: true }))) return;
    setCambios(true);
    setPrecios((x) => { const n = { ...x }; quitar.forEach((p) => { delete n[p.id]; }); return n; });
  };

  const guardar = async () => {
    if (errores.length) return notificar.aviso('Hay productos sin precio o con un precio menor al mínimo de Cosmos. Corrígelos antes de guardar.');
    setGuardando(true);
    try {
      const mapa = Object.fromEntries(Object.entries(precios).filter(([id, v]) => Number(v) > 0 && productos.some((p) => p.id === id)).map(([id, v]) => [id, Number(v)]));
      await guardarTiendaDrop(slug, { productos: mapa, nombre: tienda.nombre, descripcion: tienda.descripcion || '', ...(dueno ? { duenoNombre: dueno } : {}) });
      setCambios(false);
      notificar.exito('Tu tienda quedó actualizada ✨');
    } catch {
      notificar.error('No se pudo guardar. Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const copiar = async () => {
    try { await navigator.clipboard.writeText(enlaceTienda(slug)); notificar.exito('Link copiado 📋'); } catch { notificar.info(enlaceTienda(slug)); }
  };
  const compartir = () => {
    const url = enlaceTienda(slug);
    if (navigator.share) navigator.share({ title: tienda?.nombre, text: '¡Mira mi tienda! 🪐', url }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(`¡Mira mi tienda! 🪐 ${url}`)}`, '_blank');
  };

  if (!tienda || cargando) return <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="esqueleto h-20" />)}</div>;
  const normal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const palabras = normal(texto).split(/\s+/).filter(Boolean);
  const coincide = (p) => { const h = normal(`${p.nombre} ${p.categoria} ${p.codigo}`); return palabras.every((w) => h.includes(w)); };
  const lista = productos.filter((p) => coincide(p) && (filtro === 'todos' || (filtro === 'activos' ? p.id in precios : !(p.id in precios))));
  const activosEnLista = lista.filter((p) => p.id in precios).length;
  const todosActivos = lista.length > 0 && activosEnLista === lista.length;

  return (
    <>
      <div className="mb-5 space-y-3 rounded-3xl border-2 border-tinta bg-white p-4 shadow-sticker-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="etiqueta">Nombre de la tienda</span><input value={tienda.nombre} onChange={(e) => { setCambios(true); setTienda({ ...tienda, nombre: e.target.value }); }} className="campo" maxLength={40} /></label>
          <label className="block"><span className="etiqueta">Descripción corta</span><input value={tienda.descripcion || ''} onChange={(e) => { setCambios(true); setTienda({ ...tienda, descripcion: e.target.value }); }} className="campo" maxLength={120} placeholder="Ej. Papelería cute con envío a todo Cúcuta" /></label>
        </div>
        {!puedeCompartir ? (
          <button onClick={onCompletarBanco} className="flex w-full items-center gap-2 rounded-2xl bg-durazno-50 p-3 text-left text-sm font-bold text-durazno-500">
            <Store className="h-4 w-4 shrink-0" /> Completa tus datos bancarios para ver y compartir el link de tu tienda →
          </button>
        ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-lavanda-50 p-3">
          <Store className="h-4 w-4 shrink-0 text-lavanda-500" />
          <span className="min-w-0 flex-1 basis-[calc(100%-2rem)] truncate text-sm font-bold text-lavanda-700">{enlaceTienda(slug)}</span>
          <button onClick={copiar} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-tinta shadow-sm"><Copy className="h-3.5 w-3.5" /> Copiar</button>
          <button onClick={compartir} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-lavanda-500 px-3 py-2 text-xs font-bold text-white"><Share2 className="h-3.5 w-3.5" /> Compartir</button>
        </div>
        )}
      </div>

      <div className="sticky top-[4.6rem] z-20 -mx-1 mb-3 space-y-2.5 rounded-3xl border-2 border-tinta-50 bg-white/95 p-3 backdrop-blur sm:top-[5.2rem]">
        <p className="text-sm text-tinta-500"><strong className="text-tinta">{enTienda}</strong> de {productos.length} productos están en tu tienda</p>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por nombre, categoría o código…" className="campo rounded-full py-2.5 pl-10 pr-10 text-sm" />
          {texto && <button onClick={() => setTexto('')} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-tinta-50 text-tinta-500" aria-label="Borrar búsqueda"><X className="h-3.5 w-3.5" /></button>}
        </label>
        <div className="flex gap-1.5 overflow-x-auto">
          {[['todos', `Todos (${productos.filter(coincide).length})`], ['activos', `En mi tienda (${productos.filter((p) => coincide(p) && p.id in precios).length})`], ['inactivos', `Sin activar (${productos.filter((p) => coincide(p) && !(p.id in precios)).length})`]].map(([id, t]) => (
            <button key={id} onClick={() => setFiltro(id)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${filtro === id ? 'bg-lavanda-500 text-white' : 'bg-lavanda-50 text-lavanda-700'}`}>{t}</button>
          ))}
        </div>
        {lista.length > 0 && (
          <div className="flex items-center gap-2 rounded-2xl bg-papel p-2">
            <button onClick={() => (todosActivos ? quitarTodos(lista) : activarTodos(lista))} role="checkbox" aria-checked={todosActivos ? 'true' : activosEnLista ? 'mixed' : 'false'}
              className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-bold text-tinta">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2 ${todosActivos ? 'border-lavanda-500 bg-lavanda-500 text-white' : activosEnLista ? 'border-lavanda-500 bg-lavanda-100 text-lavanda-600' : 'border-tinta-200 bg-white'}`}>
                {todosActivos ? <Check className="h-4 w-4" /> : activosEnLista ? <Minus className="h-4 w-4" /> : null}
              </span>
              <span className="truncate">{todosActivos ? 'Deseleccionar todos' : 'Seleccionar todos'}{palabras.length || filtro !== 'todos' ? (lista.length === 1 ? ' (1 resultado)' : ` los ${lista.length} de la lista`) : ` (${lista.length})`}</span>
            </button>
            {activosEnLista > 0 && !todosActivos && (
              <button onClick={() => quitarTodos(lista)} className="shrink-0 rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-chicle-600 shadow-sm">Quitar {activosEnLista}</button>
            )}
          </div>
        )}
      </div>
      {lista.length === 0 && <p className="rounded-3xl border-2 border-dashed border-tinta-100 py-8 text-center text-sm text-tinta-300">No hay productos que coincidan{texto ? ` con "${texto}"` : ''}.</p>}

      <ul className="space-y-2 pb-24">
        {lista.map((p) => {
          const valor = precios[p.id] ?? '';
          const activo = p.id in precios;
          const ganancia = activo ? Number(valor) - p.precioSocio : 0;
          const malo = errores.includes(p.id);
          return (
            <li key={p.id} className={`rounded-3xl border-2 bg-white p-3 ${malo ? 'border-chicle-300' : activo ? 'border-lavanda-300' : 'border-tinta-50'}`}>
              <div className="flex items-center gap-3">
                <button onClick={() => setViendo(p)} className="shrink-0 rounded-2xl transition active:scale-95" aria-label={`Ver más de ${p.nombre}`}>
                  <img src={optimizarImg(p.img || IMAGEN_POR_DEFECTO, 160)} alt="" loading="lazy" className="h-14 w-14 rounded-2xl object-cover" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-bold leading-snug text-tinta">{p.nombre}</p>
                  <p className="text-[11px] text-tinta-300">Precio Cosmos (mínimo): <strong className="text-tinta">{formatearPrecio(p.precioSocio)}</strong> · Web {formatearPrecio(precioProducto(p).precio)} · {unidadesDe(p) ? `${unidadesDe(p)} disp.` : 'Agotado'}</p>
                </div>
                <button onClick={() => alternar(p)} role="switch" aria-checked={activo} aria-label={`Mostrar ${p.nombre} en mi tienda`}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition ${activo ? 'bg-lavanda-500' : 'bg-tinta-100'}`}>
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${activo ? 'left-6' : 'left-1'}`} />
                </button>
              </div>
              {activo && (
                <div className="mt-2 flex items-center gap-3 border-t border-dashed border-tinta-100 pt-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-tinta-500">Tu precio
                    <input value={valor} onChange={(e) => cambiarPrecio(p.id, e.target.value)} inputMode="numeric" className={`campo w-28 py-1.5 text-sm ${malo ? 'border-chicle-400' : ''}`} />
                  </label>
                  <span className={`text-xs font-bold ${malo ? 'text-chicle-600' : 'text-menta-600'}`}>{malo ? (valor ? `Mínimo ${formatearPrecio(p.precioSocio)}` : 'Escribe tu precio') : `Ganas ${formatearPrecio(ganancia)} por unidad`}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {viendo && <FichaProductoSocio producto={viendo} etiquetaPrecio="Precio Cosmos (mínimo)" onClose={() => setViendo(null)} />}
      {cambios && (
        <div className="fixed inset-x-3 bottom-4 z-30 mx-auto max-w-3xl pb-[env(safe-area-inset-bottom)]">
          <button onClick={guardar} disabled={guardando} className="btn-primario w-full py-3.5 shadow-flotante"><Save className="h-4 w-4" /> {guardando ? 'Guardando…' : 'Guardar cambios de mi tienda'}</button>
        </div>
      )}
    </>
  );
}

/** Detalle de un pago de Cosmos al dropshipper, con su comprobante. */
function DetallePago({ pago, onClose }) {
  const c = pago.comprobante;
  const fecha = pago.fecha?.seconds ? new Date(pago.fecha.seconds * 1000).toLocaleString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <HojaModal titulo="Pago recibido 💸" subtitulo={fecha} icono={Wallet} onClose={onClose} ancho="sm:max-w-md" zIndex="z-[70]"
      pie={<button onClick={onClose} className="btn-primario w-full py-3">Listo</button>}>
      <div className="space-y-4 p-5">
        <div className="rounded-3xl bg-menta-50 p-4 text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-menta-600">Cosmos te consignó</p>
          <p className="font-display text-4xl font-bold text-tinta">{formatearPrecio(pago.monto)}</p>
          <p className="mt-1 text-sm text-tinta-500">{pago.medio || 'Pago'}</p>
        </div>
        {pago.nota && <p className="rounded-2xl bg-lavanda-50 px-4 py-3 text-sm text-tinta-600"><strong>Nota:</strong> {pago.nota}</p>}
        <div>
          <p className="etiqueta">Comprobante</p>
          {!c?.datos ? <p className="rounded-2xl border-2 border-dashed border-tinta-100 py-6 text-center text-sm text-tinta-300">Este pago no tiene comprobante adjunto.</p>
            : c.tipo === 'pdf' ? (
              <button onClick={() => abrirArchivo(c.datos)} className="flex w-full items-center gap-3 rounded-2xl border-2 border-lavanda-100 p-4 text-left">
                <FileText className="h-8 w-8 shrink-0 text-lavanda-500" /><span className="min-w-0 flex-1"><span className="block truncate font-bold text-tinta">{c.nombre || 'Comprobante.pdf'}</span><span className="text-xs text-tinta-400">Toca para abrir el PDF</span></span>
              </button>
            ) : (
              <button onClick={() => abrirArchivo(c.datos)} className="block w-full overflow-hidden rounded-2xl border-2 border-tinta-50" aria-label="Abrir el comprobante en grande">
                <img src={c.datos} alt="Comprobante del pago" className="max-h-[55vh] w-full object-contain bg-papel" />
              </button>
            )}
        </div>
      </div>
    </HojaModal>
  );
}

/** Alerta cute: falta el certificado bancario para poder retirar. */
function AlertaCertificado({ sinCuenta, onSubir, onClose }) {
  return (
    <HojaModal onClose={onClose} ancho="sm:max-w-md" zIndex="z-[70]"
      pie={<div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button onClick={onSubir} className="btn-primario flex-1 py-3"><Upload className="h-4 w-4" /> {sinCuenta ? 'Completar mis datos' : 'Subir mi certificado'}</button>
        <button onClick={onClose} className="btn-fantasma flex-1 py-3">Ahora no</button>
      </div>}>
      <div className="relative overflow-hidden px-6 pb-6 pt-8 text-center">
        <span className="pointer-events-none absolute left-6 top-5 animate-pulse text-xl" aria-hidden="true">✨</span>
        <span className="pointer-events-none absolute right-7 top-9 animate-pulse text-lg [animation-delay:.6s]" aria-hidden="true">💜</span>
        <span className="pointer-events-none absolute bottom-6 left-9 animate-pulse text-base [animation-delay:1.1s]" aria-hidden="true">⭐</span>
        <div className="mx-auto grid h-24 w-24 animate-bounce place-items-center rounded-[2rem] border-2 border-tinta bg-gradient-to-br from-lavanda-100 to-chicle-100 text-5xl shadow-sticker [animation-duration:2.4s]">🏦</div>
        <h3 className="mt-5 font-display text-2xl font-bold text-tinta">¡Ya casi tienes tu dinero!</h3>
        <p className="mt-2 text-sm text-tinta-500">
          {sinCuenta
            ? <>Para retirar tus ganancias necesitamos tus <strong>datos bancarios</strong> y tu <strong>certificado bancario</strong>. Así sabemos a qué cuenta consignarte.</>
            : <>Para retirar tus fondos, sube tu <strong>certificado bancario</strong>. Con él confirmamos que la cuenta es tuya y te <strong>depositamos tus ganancias</strong> sin problema.</>}
        </p>
        <div className="mt-4 flex items-start gap-2 rounded-2xl border-2 border-dashed border-lavanda-200 bg-lavanda-50 px-4 py-3 text-left text-xs text-tinta-500">
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-lavanda-500" />
          <span>Descárgalo gratis desde la app de tu banco. Sirve en PDF o como una foto clara.</span>
        </div>
      </div>
    </HojaModal>
  );
}

function Billetera({ uid, precios, bono = 0, banco, perfil, onIrABanco }) {
  const [alerta, setAlerta] = useState(false);
  const [pagoVer, setPagoVer] = useState(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [pedidos, setPedidos] = useState(null);
  const [pagos, setPagos] = useState([]);
  useEffect(() => {
    Promise.all([leerPedidosDe('dropshipperUid', uid), leerPagosDrop(uid).catch(() => [])]).then(([p, g]) => { setPedidos(p); setPagos(g); }).catch(() => setPedidos([]));
  }, [uid]);
  if (!pedidos) return <div className="esqueleto h-40" />;

  const conGanancia = pedidos.map((p) => ({ ...p, _g: gananciaPedido(p, precios, bono) }));
  const pendiente = conGanancia.filter(estaEnCurso).reduce((s, p) => s + p._g.monto, 0);
  const ganado = conGanancia.filter(estaEntregado).reduce((s, p) => s + p._g.monto, 0);
  const pagado = pagos.reduce((s, x) => s + (Number(x.monto) || 0), 0);
  const disponible = ganado - pagado;

  const retirar = async () => {
    if (!banco?.conCertificado) { setAlerta(true); return; }
    if (disponible <= 0) { notificar.aviso('Aún no tienes saldo disponible para retirar. Tus ganancias se liberan cuando el pedido se entrega y se paga 💜'); return; }
    const clave = `retiro-${uid}-${new Date().toISOString().slice(0, 10)}`;
    if (localStorage.getItem(clave)) { notificar.info('Ya enviaste tu solicitud de retiro hoy. Cosmos Cute te consigna pronto 💜'); return; }
    const ok = await confirmar({ titulo: '¿Retirar tus ganancias?', mensaje: `Le pediremos a Cosmos Cute que te consigne ${formatearPrecio(disponible)} a tu cuenta ${banco.datos?.banco || ''}.`, textoConfirmar: 'Sí, retirar' });
    if (!ok) return;
    setPidiendo(true);
    try {
      await avisoSolicitudRetiro({
        nombre: `${perfil?.nombre || ''} ${perfil?.apellido || ''}`.trim(), correo: perfil?.correo || perfil?.email || '', telefono: perfil?.telefono || '',
        monto: disponible, banco: banco.datos?.banco, tipoCuenta: banco.datos?.tipoCuenta, numero: banco.datos?.numero,
      });
      localStorage.setItem(clave, '1');
      notificar.exito('¡Solicitud enviada! 🎉 Cosmos Cute te consignará tus ganancias y lo verás en "Pagos recibidos".');
    } catch {
      notificar.error('No se pudo enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setPidiendo(false);
    }
  };

  return (
    <>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="bg-galaxia rounded-3xl border-2 border-tinta p-4 text-white shadow-sticker sm:col-span-1">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lavanda-200"><Wallet className="h-4 w-4" /> Saldo disponible</p>
          <p className="mt-1 font-display text-3xl font-bold">{formatearPrecio(disponible)}</p>
          <p className="text-[11px] text-white/70">Ganancias de pedidos finalizados y pagados, menos lo que Cosmos ya te pagó.</p>
          <button onClick={retirar} disabled={pidiendo} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-tinta bg-limon-300 px-4 py-2.5 font-display text-sm font-bold text-tinta shadow-sticker transition hover:-translate-y-0.5 disabled:opacity-60">
            <Banknote className="h-4 w-4" /> {pidiendo ? 'Enviando…' : 'Retirar ganancias'}
          </button>
        </div>
        <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-durazno-500"><Clock className="h-4 w-4" /> Pendiente</p>
          <p className="mt-1 font-display text-2xl font-bold text-tinta">{formatearPrecio(pendiente)}</p>
          <p className="text-[11px] text-tinta-300">Pedidos que aún no se han finalizado.</p>
        </div>
        <div className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-menta-600"><CheckCircle2 className="h-4 w-4" /> Ya recibido</p>
          <p className="mt-1 font-display text-2xl font-bold text-tinta">{formatearPrecio(pagado)}</p>
          <p className="text-[11px] text-tinta-300">Total que Cosmos te ha pagado.</p>
        </div>
      </div>

      {pagos.length > 0 && (
        <div className="mb-5 rounded-3xl border-2 border-tinta-50 bg-white p-4">
          <p className="font-display font-bold text-tinta">Pagos recibidos</p>
          <p className="mb-1 text-xs text-tinta-400">Toca un pago para ver el comprobante.</p>
          <ul className="divide-y divide-tinta-50 text-sm">
            {pagos.sort((a, b) => fechaDe({ fechaCreacion: b.fecha }) - fechaDe({ fechaCreacion: a.fecha })).map((x) => (
              <li key={x.id}>
                <button onClick={() => setPagoVer(x)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-menta-50 text-base">💸</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-tinta">{formatearPrecio(x.monto)}</span>
                    <span className="block text-xs text-tinta-400">{x.fecha?.seconds ? new Date(x.fecha.seconds * 1000).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : ''} · {x.medio || 'Pago'}</span>
                  </span>
                  <span className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-bold ${x.comprobante?.datos ? 'bg-lavanda-50 text-lavanda-600' : 'text-tinta-300'}`}>{x.comprobante?.datos ? '🧾 Ver comprobante' : 'Ver'}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {pagoVer && <DetallePago pago={pagoVer} onClose={() => setPagoVer(null)} />}
      {alerta && <AlertaCertificado sinCuenta={!banco?.completos} onClose={() => setAlerta(false)} onSubir={() => { setAlerta(false); onIrABanco?.(); }} />}
      <p className="mb-2 font-display font-bold text-tinta">Ventas de tu tienda</p>
      <ListaPedidos pedidos={conGanancia} vacio="Aún no hay ventas. ¡Comparte tu link! 🚀"
        extra={(p) => (
          <p className={`mt-2 rounded-2xl px-3 py-2 text-sm font-bold ${estaEntregado(p) ? 'bg-menta-50 text-menta-600' : ['cancelado', 'devuelto'].includes(grupoEstado(p.estado)) ? 'bg-chicle-50 text-chicle-600 line-through' : 'bg-limon-50 text-durazno-500'}`}>
            Tu ganancia: {formatearPrecio(p._g.monto)}{p._g.estimada ? ' (estimada)' : ''}
          </p>
        )} />
    </>
  );
}

function Contenido() {
  const { usuario, perfil, recargarPerfil } = useSesionCliente();
  const catalogo = useCatalogoSocio('dropshipping', usuario.uid);
  const [params, setParams] = useSearchParams();
  const [vista, setVista] = useState(params.get('vista') || (perfil?.tiendaSlug ? 'resumen' : 'tienda'));
  useEffect(() => { const v = params.get('vista'); if (v) { setVista(v); setParams({}, { replace: true }); } }, [params, setParams]);
  useEffect(() => { anunciarPanel(vista); }, [vista]);
  const banco = useDatosBancarios(usuario.uid);
  const slug = perfil?.tiendaSlug;
  const irABanco = () => setVista('banco');
  return (
    <>
      {catalogo.bono > 0 && <p className="mb-4 rounded-2xl border-2 border-menta-200 bg-menta-50 px-4 py-2.5 text-sm font-bold text-menta-600">✨ Tienes un {catalogo.bono}% extra de ganancia: tu precio Cosmos (mínimo) ya tiene ese descuento.</p>}
      <Pestanas opciones={[...(slug ? [['resumen', '📊 Resumen']] : []), ['tienda', '🛍️ Mi tienda'], ['billetera', '💰 Billetera'], ['banco', `🏦 Datos bancarios${!banco.cargando && !banco.conCertificado ? ' ⚠️' : ''}`], ['terminos', '📄 Términos']]} activa={vista} onCambiar={setVista} />
      {vista === 'resumen' && slug && <ResumenDrop uid={usuario.uid} perfil={perfil} precios={catalogo.precios} bono={catalogo.bono} onIr={setVista} onCompartir={() => setVista('tienda')} />}
      {vista === 'tienda' && (banco.cargando ? <div className="esqueleto h-40" /> : slug ? (
        <>
          {!banco.completos && <div className="mb-4"><AvisoDatosBancarios onCompletar={irABanco} /></div>}
          <MiTienda slug={slug} catalogo={catalogo} puedeCompartir={banco.completos} onCompletarBanco={irABanco} dueno={`${perfil?.nombre || ""} ${perfil?.apellido || ""}`.trim()} />
        </>
      ) : banco.completos ? <CrearTienda perfil={perfil} uid={usuario.uid} onCreada={() => recargarPerfil()} /> : <AvisoDatosBancarios onCompletar={irABanco} />)}
      {vista === 'banco' && (banco.cargando ? <div className="esqueleto h-40" /> : <DatosBancarios uid={usuario.uid} perfil={perfil} inicial={banco.datos} onGuardado={() => { banco.recargar(); setVista('tienda'); }} />)}
      {vista === 'billetera' && <Billetera uid={usuario.uid} precios={catalogo.precios} bono={catalogo.bono} banco={banco} perfil={perfil} onIrABanco={irABanco} />}
      {vista === 'terminos' && <Terminos texto={catalogo.config?.terminosDropshipping} />}
    </>
  );
}

export default function PanelDropshipping() {
  return (
    <PaginaCuenta titulo="Panel dropshipping" subtitulo="Tu catálogo, tus precios, tus ganancias" icono={Rocket} requiere={(s) => s.esDropshipper}>
      <Contenido />
    </PaginaCuenta>
  );
}

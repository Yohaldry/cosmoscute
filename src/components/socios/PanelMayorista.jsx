import { useEffect, useMemo, useState } from 'react';
import { anunciarPanel } from '../../lib/presencia';
import { Package, Search, Minus, Plus, Truck, Store, ShoppingCart } from 'lucide-react';
import { collection, addDoc, doc, runTransaction, serverTimestamp } from 'firebase/firestore/lite';
import { db } from '../../firebaseTienda';
import { crearPedidoNumerado, ErrorAgotado } from '../../lib/numeroPedido';
import { useSesionCliente } from '../cliente/SesionCliente';
import { PaginaCuenta, ListaPedidos } from '../cliente/MisPedidos';
import HojaModal from '../ui/HojaModal';
import { notificar } from '../ui/Notificaciones';
import { useCatalogoSocio, Pestanas, Terminos, unidadesDe, FichaProductoSocio } from './comun';
import { leerPedidosDe, estaEnCurso } from '../../lib/socios';
import { correosPedidoNuevo } from '../../lib/correos';
import { formatearPrecio, precioProducto } from '../../lib/tienda';
import { direccionElegida } from '../../lib/clientes';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';

const CLAVE = 'cosmos_carrito_mayorista_v1';
const leerGuardado = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}') || {}; } catch { return {}; } };

function Confirmar({ lineas, total, perfil, uid, onClose, onHecho }) {
  const [entrega, setEntrega] = useState('envio');
  const [indice, setIndice] = useState(perfil.direccionPrincipal || 0);
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const d = direccionElegida(perfil, indice) || {};

  const enviar = async () => {
    setEnviando(true);
    try {
      // Fuera de Bogotá el pedido va por transportadora (envío nacional, con guía)
      const tipoEntrega = entrega === 'envio' && d.ciudad && !/bogot/i.test(d.ciudad) ? 'nacional' : entrega;
      const pedido = {
        id: Date.now(),
        fechaCreacion: serverTimestamp(),
        fecha: new Date().toLocaleDateString('es-CO'),
        tipoEntrega,
        costoEnvio: 0,
        nombre: perfil.nombre, apellido: perfil.apellido, telefono: perfil.telefono, correo: perfil.correo,
        direccion: entrega === 'envio' ? d.direccion : 'RECOGE EN TIENDA',
        barrio: entrega === 'envio' ? d.barrio : 'RECOGE EN TIENDA',
        ciudad: entrega === 'envio' ? d.ciudad : 'RECOGE EN TIENDA',
        indicaciones: entrega === 'envio' ? d.indicaciones || '' : '',
        quienrecibe: 'TITULAR',
        nota: nota.trim(),
        productos: lineas.map(({ p, cantidad }) => (p.esCombo
          // Un combo aparta las unidades de cada producto que lo forma
          ? { tipo: 'combo', comboId: p.combo.id, componentes: p.combo.componentes, codigo: '', name: String(p.nombre).toUpperCase(), quantity: cantidad, price: p.precioSocio }
          : { inventarioId: p.id, codigo: p.codigo || '', name: String(p.nombre).toUpperCase(), quantity: cantidad, price: p.precioSocio })),
        cantidadPartidas: lineas.reduce((s, l) => s + l.cantidad, 0),
        precio: total,
        estado: 'recibido',
        origen: 'mayorista',
        estadoventa: 'venta',
        clienteUid: uid,
        mayoristaUid: uid,
        clienteFoto: perfil.foto || '',
      };
      const { numero } = await crearPedidoNumerado(db, { runTransaction, doc, collection, addDoc }, pedido, { reservar: true });
      correosPedidoNuevo({ ...pedido, numero, productos: pedido.productos.map((l, i) => ({ ...l, imagen: lineas[i].p.imagen || lineas[i].p.img || '' })) }, {
        socio: {
          nombre: `${perfil.nombre || ''} ${perfil.apellido || ''}`.trim(), telefono: perfil.telefono, correo: perfil.correo,
          documento: `${perfil.tipoDocumento || ''} ${perfil.documento || ''}`.trim(), ciudad: d.ciudad || '',
        },
      });
      notificar.exito(`Pedido ${numero || ''} enviado. Te contactaremos por WhatsApp para el pago y el envío 📦`, { titulo: '¡Pedido mayorista recibido!' });
      onHecho();
    } catch (error) {
      if (error instanceof ErrorAgotado) {
        notificar.error(`Ya no hay unidades suficientes de: ${error.faltantes.map((f) => `${f.nombre} (${f.disponibles} disp.)`).join(', ')}. Ajusta tu pedido.`, { titulo: 'Producto agotado' });
        return;
      }
      notificar.error('No se pudo enviar el pedido. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <HojaModal titulo="Confirmar pedido mayorista" subtitulo={`${lineas.length} referencias · ${formatearPrecio(total)}`} icono={Package} onClose={onClose}
      pie={<button onClick={enviar} disabled={enviando} className="btn-primario w-full py-3.5">{enviando ? 'Enviando…' : `Enviar pedido · ${formatearPrecio(total)}`}</button>}>
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-2">
          {[['envio', Truck, 'Envío', 'Se coordina el costo'], ['tienda', Store, 'Recoger', 'En la tienda']].map(([id, Icono, t, s]) => (
            <button key={id} type="button" onClick={() => setEntrega(id)} className={`flex items-center gap-2 rounded-2xl border-2 p-2.5 text-left ${entrega === id ? 'border-tinta bg-lavanda-50 shadow-sticker-sm' : 'border-tinta-100'}`}>
              <Icono className="h-4 w-4 text-lavanda-500" /><span><span className="block text-sm font-bold text-tinta">{t}</span><span className="text-xs text-tinta-300">{s}</span></span>
            </button>
          ))}
        </div>
        {entrega === 'envio' && (
          <div className="space-y-2">
            <span className="etiqueta">Dirección de entrega</span>
            {(perfil.direcciones || []).map((x, i) => (
              <button key={i} type="button" onClick={() => setIndice(i)} className={`block w-full rounded-2xl border-2 p-3 text-left text-sm ${indice === i ? 'border-tinta bg-lavanda-50' : 'border-tinta-100'}`}>
                <strong>📍 {x.alias}</strong> · {x.direccion}, {x.barrio}, {x.ciudad}
              </button>
            ))}
          </div>
        )}
        <label className="block"><span className="etiqueta">Nota para Cosmos (opcional)</span><textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} className="campo" placeholder="Ej. Necesito el pedido antes del viernes" /></label>
        <ul className="divide-y divide-tinta-50 rounded-2xl border border-tinta-100 text-sm">
          {lineas.map(({ p, cantidad }) => (
            <li key={p.id} className="flex justify-between gap-2 px-3 py-2"><span className="truncate">{cantidad}× {p.nombre}</span><span className="shrink-0 font-bold">{formatearPrecio(cantidad * p.precioSocio)}</span></li>
          ))}
        </ul>
      </div>
    </HojaModal>
  );
}

function Catalogo({ catalogo, perfil, uid }) {
  const { productos, config, cargando, error } = catalogo;
  const [carrito, setCarrito] = useState(leerGuardado); // { [id]: cantidad }
  const [texto, setTexto] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [viendo, setViendo] = useState(null);
  const minimo = config?.minimoMayorista || 200000;

  useEffect(() => { try { localStorage.setItem(CLAVE, JSON.stringify(carrito)); } catch { /* nada */ } }, [carrito]);

  const porId = useMemo(() => Object.fromEntries(productos.map((p) => [p.id, p])), [productos]);
  const lineas = Object.entries(carrito).filter(([id, c]) => porId[id] && c > 0).map(([id, cantidad]) => ({ p: porId[id], cantidad }));
  const total = lineas.reduce((s, l) => s + l.cantidad * l.p.precioSocio, 0);
  const falta = Math.max(0, minimo - total);
  const cambiar = (p, n) => setCarrito((c) => ({ ...c, [p.id]: Math.max(0, Math.min(unidadesDe(p), n)) }));
  const lista = productos.filter((p) => !texto.trim() || `${p.nombre} ${p.categoria} ${p.codigo}`.toLowerCase().includes(texto.trim().toLowerCase()));

  if (cargando) return <div className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto h-20" />)}</div>;
  if (error) return <p className="text-sm text-chicle-600">{error}</p>;
  if (!productos.length) return <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-300">Cosmos aún no ha publicado precios para mayoristas.</p>;

  return (
    <>
      <label className="relative mb-4 block">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar producto o código…" className="campo rounded-full py-2.5 pl-10" />
      </label>
      <ul className="space-y-2">
        {lista.map((p) => {
          const c = carrito[p.id] || 0;
          const stock = unidadesDe(p);
          return (
            <li key={p.id} className={`flex items-center gap-3 rounded-3xl border-2 bg-white p-2.5 ${c ? 'border-lavanda-300' : 'border-tinta-50'}`}>
              <button onClick={() => setViendo(p)} className="shrink-0 rounded-2xl transition active:scale-95" aria-label={`Ver más de ${p.nombre}`}>
                <img src={optimizarImg(p.img || IMAGEN_POR_DEFECTO, 160)} alt="" loading="lazy" className={`h-16 w-16 rounded-2xl object-cover ${stock ? '' : 'opacity-40 grayscale'}`} />
              </button>
              <div className="min-w-0 flex-1">
                <button onClick={() => setViendo(p)} className="text-left"><p className="line-clamp-2 text-sm font-bold leading-snug text-tinta">{p.nombre}</p></button>
                <p className="text-[11px] text-tinta-300">{p.esCombo ? '🎁 Combo' : p.codigo} · {stock ? `${stock} disponibles` : 'Agotado'}</p>
                <p className="text-sm"><strong className="text-lavanda-600">{formatearPrecio(p.precioSocio)}</strong> <span className="text-xs text-tinta-300 line-through">{formatearPrecio(precioProducto(p).precio)}</span></p>
                <button onClick={() => setViendo(p)} className="text-xs font-bold text-lavanda-600 underline underline-offset-2">Ver más</button>
              </div>
              <div className="flex shrink-0 items-center rounded-xl border border-tinta-100">
                <button onClick={() => cambiar(p, c - 1)} disabled={!c} className="grid h-9 w-9 place-items-center disabled:opacity-30" aria-label="Menos"><Minus className="h-4 w-4" /></button>
                <input value={c || ''} onChange={(e) => cambiar(p, Number(e.target.value.replace(/\D/g, '')) || 0)} inputMode="numeric" placeholder="0" className="w-10 bg-transparent text-center text-sm font-black" aria-label="Cantidad" disabled={!stock} />
                <button onClick={() => cambiar(p, c + 1)} disabled={c >= stock} className="grid h-9 w-9 place-items-center disabled:opacity-30" aria-label="Más"><Plus className="h-4 w-4" /></button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="fixed inset-x-3 bottom-24 z-30 mx-auto max-w-3xl rounded-3xl border-2 border-tinta bg-white p-3 shadow-flotante sm:bottom-4">
        <div className="mb-2 h-2 overflow-hidden rounded-full bg-tinta-50"><div className="h-full rounded-full bg-gradient-to-r from-lavanda-400 to-chicle-400 transition-all" style={{ width: `${Math.min(100, (total / minimo) * 100)}%` }} /></div>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-display text-lg font-bold text-tinta">{formatearPrecio(total)}</p>
            <p className="truncate text-xs text-tinta-500">{falta ? `Te faltan ${formatearPrecio(falta)} para el mínimo de ${formatearPrecio(minimo)}` : '¡Pedido mínimo alcanzado! ✨'}</p>
          </div>
          <button onClick={() => setConfirmando(true)} disabled={falta > 0} className="btn-primario shrink-0 py-3"><ShoppingCart className="h-4 w-4" /> Hacer pedido</button>
        </div>
      </div>

      {viendo && (() => {
        const c = carrito[viendo.id] || 0;
        const stock = unidadesDe(viendo);
        return (
          <FichaProductoSocio producto={viendo} etiquetaPrecio="Precio mayorista" onClose={() => setViendo(null)}
            pie={stock ? (
              <div className="flex items-center gap-3">
                <div className="flex shrink-0 items-center rounded-xl border-2 border-tinta-100">
                  <button onClick={() => cambiar(viendo, c - 1)} disabled={!c} className="grid h-11 w-11 place-items-center disabled:opacity-30" aria-label="Menos"><Minus className="h-4 w-4" /></button>
                  <span className="w-10 text-center font-black">{c}</span>
                  <button onClick={() => cambiar(viendo, c + 1)} disabled={c >= stock} className="grid h-11 w-11 place-items-center disabled:opacity-30" aria-label="Más"><Plus className="h-4 w-4" /></button>
                </div>
                <button onClick={() => setViendo(null)} className="btn-primario flex-1 py-3">{c ? `Listo · ${formatearPrecio(c * viendo.precioSocio)}` : 'Cerrar'}</button>
              </div>
            ) : <p className="text-center text-sm font-bold text-chicle-600">Producto agotado</p>} />
        );
      })()}
      {confirmando && <Confirmar lineas={lineas} total={total} perfil={perfil} uid={uid} onClose={() => setConfirmando(false)} onHecho={() => { setConfirmando(false); setCarrito({}); }} />}
    </>
  );
}

function Pedidos({ uid }) {
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [ver, setVer] = useState('curso');
  useEffect(() => { leerPedidosDe('mayoristaUid', uid).then(setPedidos).catch(() => {}).finally(() => setCargando(false)); }, [uid]);
  const enCurso = pedidos.filter(estaEnCurso);
  return (
    <>
      <Pestanas opciones={[['curso', `Por recibir (${enCurso.length})`], ['todos', `Historial (${pedidos.length})`]]} activa={ver} onCambiar={setVer} />
      <ListaPedidos pedidos={ver === 'curso' ? enCurso : pedidos} cargando={cargando} vacio={ver === 'curso' ? 'No tienes pedidos pendientes por recibir.' : 'Aún no has hecho pedidos mayoristas.'} />
    </>
  );
}

function Contenido() {
  const { usuario, perfil } = useSesionCliente();
  const catalogo = useCatalogoSocio('mayorista');
  const [vista, setVista] = useState('catalogo');
  useEffect(() => { anunciarPanel(vista); }, [vista]);
  return (
    <>
      <Pestanas opciones={[['catalogo', '📦 Catálogo mayorista'], ['pedidos', '🚚 Mis pedidos'], ['terminos', '📄 Términos']]} activa={vista} onCambiar={setVista} />
      {vista === 'catalogo' && <Catalogo catalogo={catalogo} perfil={perfil} uid={usuario.uid} />}
      {vista === 'pedidos' && <Pedidos uid={usuario.uid} />}
      {vista === 'terminos' && <Terminos texto={catalogo.config?.terminosMayorista} />}
    </>
  );
}

export default function PanelMayorista() {
  return (
    <PaginaCuenta titulo="Panel mayorista" subtitulo="Precios al por mayor para tu negocio" icono={Package} requiere={(s) => s.esMayorista}>
      <Contenido />
    </PaginaCuenta>
  );
}

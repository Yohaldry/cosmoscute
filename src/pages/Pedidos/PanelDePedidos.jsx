import React, { useState, useEffect, useRef } from 'react';
import CapaModal from '../../components/ui/CapaModal';
import CampoDireccion from '../../components/ui/CampoDireccion';
import SelectorProductos from '../../components/ui/SelectorProductos';
import { collection, onSnapshot, updateDoc, doc, deleteDoc, getDoc, getDocs, serverTimestamp, writeBatch, setDoc } from 'firebase/firestore';
import { COLECCION_ACCESO, accesoDePedido, accesoAlDia } from '../../lib/resenas';
import { db } from '../../firebase';
import { descontarProductosPedido, descontarCombosPedido, pedidoTieneCombos, liberarReservas, devolverPedidoAlInventario } from '../../lib/inventario';
import { grupoEstado, precioBaseDrop, idPrecioSocio, estaPorAprobar } from '../../lib/sociosComun';
import { confirmar } from '../../components/ui/Notificaciones';
import ModalAutorizacion from '../../components/ui/Autorizacion';
import { textoEntrega } from '../../lib/entregas';
import { correoPedidoEnviado, correoPedidoEntregado, correosPedidoNuevo } from '../../lib/correos';
import { comprimirImagen, asegurarUrlImagen } from '../../lib/cloudinary';
import { useConfigCaja } from '../../lib/caja';
import { useSobrantes, saldosConUso } from '../../lib/saldoAFavor';
import { OpcionSaldoAFavor } from '../caja/SaldoAFavor';
import { subtotalPedido, pesos, estaCobrado, fijarCostosLineas } from '../../lib/finanzas';
import { useNavigate } from 'react-router-dom';
import { useSesionActual } from '../../lib/auth';
import { numeroDePedido, formatoNumero, aprobarPedido, ErrorAgotado } from '../../lib/numeroPedido';
import { runTransaction } from 'firebase/firestore';
import { imprimirReporte } from '../../lib/reporte';
import { ajustarGeneros, textoGeneros, faltaGenero, emojiGenero } from '../../lib/generoCombo';
import SelectorGenero from '../../components/ui/SelectorGenero';

// De dónde viene el pedido: tienda web pública, bingo o creado por Cosmos desde el admin
export const origenPedido = (p) => {
  if (p?.origen === 'interno' || p?.origen === 'mayorista' || p?.origen === 'dropshipping') return p.origen;
  if (p?.estadoventa === 'bingo' || (p?.productos || []).some((x) => typeof x === 'string' && x.includes('BINGO'))) return 'bingo';
  return 'web';
};
const ORIGENES = {
  web: { texto: 'Web', icono: '🌐', clase: 'bg-cielo-100 text-cielo-400 border-cielo-200' },
  interno: { texto: 'Interno', icono: '🪐', clase: 'bg-lavanda-100 text-lavanda-600 border-lavanda-200' },
  bingo: { texto: 'Bingo', icono: '🎮', clase: 'bg-chicle-100 text-chicle-600 border-chicle-200' },
  mayorista: { texto: 'Mayorista', icono: '📦', clase: 'bg-durazno-100 text-durazno-500 border-durazno-200' },
  dropshipping: { texto: 'Dropshipping', icono: '🚀', clase: 'bg-menta-100 text-menta-600 border-menta-200' },
};
const AYUDA_ORIGEN = {
  interno: 'Pedido creado por Cosmos desde el admin',
  web: 'Pedido hecho por un cliente en la página web',
  bingo: 'Pedido del bingo',
  mayorista: 'Pedido de un mayorista (precios al por mayor)',
  dropshipping: 'Venta hecha desde la tienda de un dropshipper',
};
/** Para quién son los combos del pedido (niña, niño, surtido), o aviso si falta elegirlo. */
function ChipGenero({ pedido }) {
  const combos = (pedido.productos || []).filter((x) => x?.tipo === 'combo');
  if (!combos.length) return null;
  if (combos.some(faltaGenero)) return <span className="ml-1 inline-block rounded-full bg-durazno-100 px-1.5 py-0.5 align-middle text-[10px] font-extrabold text-durazno-500" title="Falta elegir si el combo es de niña, niño o surtido">⚠️ ¿Niña/Niño?</span>;
  const todos = combos.flatMap((c) => ajustarGeneros(c.generos, c.quantity ?? c.cantidad));
  return <span className="ml-1 inline-block rounded-full bg-lavanda-50 px-1.5 py-0.5 align-middle text-[10px] font-extrabold text-lavanda-600" title={textoGeneros(todos)}>{[...new Set(todos)].map(emojiGenero).join('')} {textoGeneros(todos)}</span>;
}

function EtiquetaOrigen({ pedido }) {
  const origen = origenPedido(pedido);
  const o = ORIGENES[origen];
  return (
    <span className={`ml-1 inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 align-middle text-[9px] font-extrabold uppercase ${o.clase}`} title={AYUDA_ORIGEN[origen]}>
      <span aria-hidden="true">{o.icono}</span>{o.texto}{origen === 'dropshipping' && pedido.dropshipper?.nombre ? ` · ${pedido.dropshipper.nombre}` : ''}
    </span>
  );
}

/** Respuesta del cliente al correo de "entregado". */
function ChipConfirmacion({ pedido }) {
  const r = pedido.confirmacionCliente?.respuesta;
  if (!r) return pedido.tokenEntrega && grupoEstado(pedido.estado) === 'entregado' ? <span className="shrink-0 self-start rounded-full bg-tinta-50 px-1.5 py-0.5 text-[10px] font-bold text-tinta-300" title="Esperando que el cliente confirme desde su correo">✉️ Sin confirmar</span> : null;
  return r === 'si'
    ? <span className="shrink-0 self-start rounded-full bg-menta-100 px-1.5 py-0.5 text-[10px] font-extrabold text-menta-600" title="El cliente confirmó que lo recibió">✅ Recibido</span>
    : <span className="shrink-0 self-start rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-extrabold text-red-600" title="El cliente dice que no lo recibió">⚠️ No recibido</span>;
}

/** En "Ver más": de dónde viene el pedido, con el nombre del dropshipper o del mayorista. */
// ─── Impresión (con logo y sello de Cosmos Cute) ───
const $ = (v) => `$${Math.round(Number(v) || 0).toLocaleString('es-CO')}`;
const lineasPedido = (pedido) => (pedido.productos || []).map((prod) => {
  const o = typeof prod === 'object' ? prod : { name: prod };
  const cant = Number(o.quantity || o.cantidad || 1);
  const precio = Number(o.precio || o.price || 0);
  const extra = [o.color && `Color: ${o.color}`, o.tipo === 'combo' && textoGeneros(o.generos) && `Para: ${textoGeneros(o.generos)}`, o.tipo === 'combo' && Array.isArray(o.componentes) && `Combo: ${o.componentes.map((c) => `${c.cantidad || 1}× ${c.nombre}`).join(' · ')}`].filter(Boolean).join(' · ');
  return [{ t: o.name || o.nombre || 'Producto', nota: extra }, { t: String(cant) }, $(precio), { t: $(precio * cant), b: true }];
});
const fechaPedidoTxt = (p) => {
  const f = p.fechaCreacion?.toDate ? p.fechaCreacion.toDate() : p.fecha?.toDate ? p.fecha.toDate() : p.fecha ? new Date(p.fecha) : null;
  return f && !Number.isNaN(f.getTime()) ? f.toLocaleString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
};
const ORIGEN_TXT = { web: 'Tienda web', interno: 'Pedido interno', bingo: 'Bingo', mayorista: 'Mayorista', dropshipping: 'Dropshipping' };

/** Factura / comprobante de un pedido. */
function imprimirPedido(pedido) {
  const envio = Number(pedido.costoEnvio || 0);
  const subtotal = subtotalPedido(pedido);
  const total = Number(pedido.precio || 0) || subtotal + envio;
  imprimirReporte({
    titulo: `Pedido ${numeroDePedido(pedido)}`,
    subtitulo: fechaPedidoTxt(pedido),
    lineas: [`${ORIGEN_TXT[origenPedido(pedido)] || 'Pedido'} · Estado: ${({ recibido: 'Recibido', enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado', devuelto: 'Devuelto' })[grupoEstado(pedido.estado)] || pedido.estado || 'Recibido'}`],
    bloques: [
      { tipo: 'tabla', titulo: 'Cliente', columnas: ['Dato', 'Detalle'], filas: [
        ['Nombre', `${pedido.nombre || ''} ${pedido.apellido || ''}`.trim()],
        ...(pedido.telefono ? [['Teléfono', pedido.telefono]] : []),
        ...(pedido.correo ? [['Correo', pedido.correo]] : []),
        ['Entrega', textoEntrega(pedido)],
        ...(pedido.direccion ? [['Dirección', [pedido.direccion, pedido.localidad || pedido.barrio, pedido.ciudad].filter(Boolean).join(' · ')]] : []),
        ...(pedido.guia?.numero ? [['Guía', `${pedido.guia.transportadora || ''} ${pedido.guia.numero}`.trim()]] : []),
      ] },
      { tipo: 'tabla', titulo: 'Productos', columnas: ['Producto', { t: 'Cant.', der: true }, { t: 'Precio', der: true }, { t: 'Total', der: true }], filas: lineasPedido(pedido),
        total: ['Subtotal productos', '', '', $(subtotal)] },
      { tipo: 'resumen', datos: [['Productos', $(subtotal)], ...(envio > 0 ? [['Domicilio', $(envio)]] : []), ['Total a pagar', $(total), 'ok'],
        ...(Array.isArray(pedido.pagos) && pedido.pagos.length ? [['Pagado con', pedido.pagos.map((x) => `${x.medio}${pedido.pagos.length > 1 ? ` ${$(x.valor)}` : ''}`).join(' + ')]] : pedido.medioPago ? [['Pagado con', pedido.medioPago]] : [])] },
      pedido.notas || pedido.nota ? { tipo: 'caja', titulo: 'Notas', texto: pedido.notas || pedido.nota } : null,
    ],
    firmas: ['Entrega', 'Recibe'],
  });
}

function ProcedenciaPedido({ pedido }) {
  const origen = origenPedido(pedido);
  const uidSocio = origen === 'dropshipping' ? pedido.dropshipperUid || pedido.dropshipper?.uid : origen === 'mayorista' ? pedido.mayoristaUid || pedido.clienteUid : null;
  const [socio, setSocio] = useState(null);
  useEffect(() => {
    setSocio(null);
    if (!uidSocio) return;
    getDoc(doc(db, 'clientes', uidSocio)).then((s) => s.exists() && setSocio(s.data())).catch(() => {});
  }, [uidSocio]);
  if (origen !== 'dropshipping' && origen !== 'mayorista') return null;
  const o = ORIGENES[origen];
  const nombre = socio ? `${socio.nombre || ''} ${socio.apellido || ''}`.trim() : origen === 'mayorista' ? `${pedido.nombre || ''} ${pedido.apellido || ''}`.trim() : '';
  return (
    <div className={`rounded-2xl border-2 p-4 ${o.clase}`}>
      <p className="text-xs font-extrabold uppercase tracking-wider">{o.icono} Pedido de {origen === 'dropshipping' ? 'dropshipping' : 'mayorista'}</p>
      {origen === 'dropshipping' ? (
        <div className="mt-1.5 space-y-0.5 text-sm text-tinta">
          <p>Dropshipper: <strong>{nombre || 'Cargando…'}</strong>{socio?.telefono ? ` · ${socio.telefono}` : ''}</p>
          {pedido.dropshipper?.nombre && <p>Tienda: <strong>{pedido.dropshipper.nombre}</strong>{pedido.dropshipper.slug ? ` (/t/${pedido.dropshipper.slug})` : ''}</p>}
          {typeof pedido.gananciaDrop === 'number' && <p>Ganancia del dropshipper: <strong>${Math.round(pedido.gananciaDrop).toLocaleString('es-CO')}</strong></p>}
          <p className="text-xs text-tinta-500">El cliente compró desde el link de esta tienda; los datos de envío son los del cliente.</p>
        </div>
      ) : (
        <div className="mt-1.5 space-y-0.5 text-sm text-tinta">
          <p>Mayorista: <strong>{nombre || '—'}</strong>{socio?.telefono ? ` · ${socio.telefono}` : ''}</p>
          <p className="text-xs text-tinta-500">Compra al por mayor con precios especiales.</p>
        </div>
      )}
    </div>
  );
}

// Datos de contacto que un empleado no puede ver
const OCULTO = '🔒 Oculto';
const ocultarContacto = (p) => ({ ...p, telefono: p.telefono ? OCULTO : '', correo: p.correo ? OCULTO : '', direccion: p.direccion ? OCULTO : '' });

/** Enlace de WhatsApp al cliente del pedido (celulares de Colombia sin indicativo reciben el 57). */
function enlaceWhatsApp(pedido) {
  let n = String(pedido?.telefono || '').replace(/\D/g, '');
  if (n.startsWith('00')) n = n.slice(2);
  if (n.length === 10 && n.startsWith('3')) n = `57${n}`;
  if (n.length < 10) return '';
  const nombre = String(pedido.nombre || '').trim().split(' ')[0];
  const nombreBonito = nombre ? nombre.charAt(0).toUpperCase() + nombre.slice(1).toLowerCase() : '';
  const texto = `¡Hola${nombreBonito ? ` ${nombreBonito}` : ''}! 💜 Te escribimos de Cosmos Cute por tu pedido ${numeroDePedido(pedido)}.`;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

/** Enlace de Waze a la dirección del pedido (solo domicilios: no en recogida ni en envío por transportadora). */
function enlaceWaze(pedido) {
  const dir = String(pedido?.direccion || '').trim();
  if (!dir || /recoge/i.test(dir) || ['tienda', 'recogida', 'nacional'].includes(pedido?.tipoEntrega)) return '';
  const partes = [dir, pedido.barrio, pedido.ciudad || 'Bogotá', 'Colombia']
    .map((x) => String(x || '').trim()).filter((x) => x && !/recoge|sin barrio/i.test(x));
  return `https://waze.com/ul?q=${encodeURIComponent(partes.join(', '))}&navigate=yes`;
}

function IconoWaze({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12.2 2.5c-4.9 0-8.6 3.6-8.6 8.1 0 1.4-.4 2.7-1.7 3.3a.6.6 0 0 0 0 1.1c1.4.7 2.9 1.4 4.3 1.7a2.3 2.3 0 0 0 4.4 1h3.5a2.3 2.3 0 0 0 4.4-.6c2.3-1.3 3.9-3.8 3.9-6.5 0-4.5-4-8.1-10.2-8.1Zm-2.3 6.1a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm5.2 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm-5.6 3.7c.2-.3.6-.4.9-.2 1 .7 2.6.7 3.6 0 .3-.2.7-.1.9.2.2.3.1.7-.2.9a4.5 4.5 0 0 1-5 0 .6.6 0 0 1-.2-.9Z" />
    </svg>
  );
}

function BotonWaze({ pedido, grande = false, soloIcono = false }) {
  const url = enlaceWaze(pedido);
  if (!url) return null;
  if (soloIcono) return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Abrir la dirección en Waze" aria-label="Abrir en Waze"
      className="w-8 h-8 rounded-xl bg-[#33CCFF] text-white flex items-center justify-center shadow-2xs"><IconoWaze className="h-4 w-4" /></a>
  );
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Abrir la dirección en Waze"
      className={grande
        ? 'mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#33CCFF] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:brightness-95'
        : 'flex-1 bg-[#33CCFF] hover:brightness-95 text-white font-extrabold px-1 py-1 rounded-md text-xs transition-all flex items-center justify-center gap-0.5 truncate'}>
      <IconoWaze className="h-3.5 w-3.5 shrink-0" /><span className="truncate">Waze</span>
    </a>
  );
}

function BotonWhatsApp({ pedido, grande = false, soloIcono = false }) {
  const url = enlaceWhatsApp(pedido);
  if (!url) return null;
  if (soloIcono) return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title={`Escribir por WhatsApp a ${pedido.telefono}`} aria-label="Escribir por WhatsApp"
      className="w-8 h-8 rounded-xl bg-[#25D366] text-white flex items-center justify-center shadow-2xs">
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z"/></svg>
    </a>
  );
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title={`Escribir por WhatsApp a ${pedido.telefono}`}
      className={grande
        ? 'mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:brightness-95'
        : 'flex-1 bg-[#25D366] hover:brightness-95 text-white font-extrabold px-1 py-1 rounded-md text-xs transition-all flex items-center justify-center gap-0.5 truncate'}>
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z"/></svg>
      <span className="truncate">WhatsApp</span>
    </a>
  );
}

export const PanelDePedidos = ({ triggerSuccessAlert, triggerErrorAlert, onCrearPedido, abrirPedidoId, onPedidoAbierto }) => {
  // Los empleados ven los pedidos sin teléfono, correo ni dirección, y no pueden editarlos, cancelarlos ni borrarlos
  const { esAdmin, perfil: perfilSesion, usuario: usuarioSesion } = useSesionActual();
  const usuarioActual = perfilSesion?.nombre || usuarioSesion?.email || '';
  const [pedidos, setPedidos] = useState([]);
  const [inventario, setInventario] = useState([]);
  const [filtroEstado, setFiltroEstado] = useState("por_aprobar");
  const [busqueda, setBusqueda] = useState("");
  const [filtroOrigen, setFiltroOrigen] = useState("todos");

  const navigate = useNavigate();
  
  // Estado para el Modal de Detalles ("Ver más")
  const [pedidoSeleccionado, setPedidoSeleccionado] = useState(null);
  const [isModalDetallesOpen, setIsModalDetallesOpen] = useState(false);

  // Estados para la Alerta Visual Central de Confirmación de Cambio de Estado
  const [confirmacionCambioEstado, setConfirmacionCambioEstado] = useState(null);
  const [medioPagoElegido, setMedioPagoElegido] = useState('');
  const [favorElegido, setFavorElegido] = useState(null); // pago opcional con saldo a favor
  const sobrantes = useSobrantes();
  // Guía de la transportadora (envíos nacionales)
  const [guia, setGuia] = useState({ archivo: null, vista: '', numero: '', transportadora: '' });
  const [subiendoGuia, setSubiendoGuia] = useState(false);
  const limpiarConfirmacion = () => { setConfirmacionCambioEstado(null); setMedioPagoElegido(''); setFavorElegido(null); setGuia({ archivo: null, vista: '', numero: '', transportadora: '' }); };
  const { cuentas: cuentasCaja } = useConfigCaja();

  // Estados para el Modal de Cancelación de Pedido con Motivo
  const [isModalCancelarOpen, setIsModalCancelarOpen] = useState(false);
  const [pedidoACancelar, setPedidoACancelar] = useState(null);
  const [pedidoADevolver, setPedidoADevolver] = useState(null);
  const [motivoCancelacion, setMotivoCancelacion] = useState("");

  // Estados para el Modal de Edición de Pedido
  const [isModalEditarOpen, setIsModalEditarOpen] = useState(false);
  const [pedidoAEditar, setPedidoAEditar] = useState(null);
  const [formEditar, setFormEditar] = useState({
    nombre: "",
    apellido: "",
    telefono: "",
    correo: "",
    direccion: "",
    barrio: "",
    ciudad: "",
    quienrecibe: "",
    categoria: "",
    productos: [],
    precio: 0
  });

  // Estado auxiliar para seleccionar y agregar un producto nuevo al pedido en edición
  const [selectorAbierto, setSelectorAbierto] = useState(false);

  // Estado de cada pedido para la página de reseñas: se mantiene al día con la lista de pedidos
  // (nuevos, aprobados, enviados, cancelados…) sin esperar a que alguien abra Admin › Reseñas.
  const accesosResenas = useRef(null);
  const sincronizarResenas = async (lista) => {
    try {
      if (!accesosResenas.current) {
        const snap = await getDocs(collection(db, COLECCION_ACCESO));
        accesosResenas.current = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
      }
      const guardados = accesosResenas.current;
      const faltan = lista.filter((p) => /^V-\d+$/.test(p.numero || '') && !accesoAlDia(guardados[p.numero], p));
      for (let i = 0; i < faltan.length; i += 400) {
        const lote = writeBatch(db);
        faltan.slice(i, i + 400).forEach((p) => {
          const datos = accesoDePedido(p);
          lote.set(doc(db, COLECCION_ACCESO, p.numero), { ...datos, fecha: serverTimestamp() }, { merge: true });
          guardados[p.numero] = { ...guardados[p.numero], ...datos };
        });
        await lote.commit();
      }
    } catch (e) {
      console.error('No se pudo actualizar el estado de los pedidos para reseñas:', e);
    }
  };

  // Cargar y escuchar pedidos desde Firestore en tiempo real con onSnapshot
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "pedidos"),
      (querySnapshot) => {
        const listaPedidos = querySnapshot.docs.map(document => ({
          firebaseId: document.id,
          ...document.data()
        }));

        // Función auxiliar para obtener el timestamp numérico
        const obtenerTiempo = (item) => {
          const f = item.fechaCreacion || item.fecha || item.createdAt;
          if (!f) return 0;
          if (typeof f.toMillis === 'function') return f.toMillis();
          if (f.seconds) return f.seconds * 1000;
          if (f instanceof Date) return f.getTime();
          if (typeof f === 'number') return f;
          const parsed = Date.parse(f);
          return isNaN(parsed) ? 0 : parsed;
        };

        // Ordenar los pedidos en orden de fecha y hora (más reciente primero)
        listaPedidos.sort((a, b) => obtenerTiempo(b) - obtenerTiempo(a));

        setPedidos(esAdmin ? listaPedidos : listaPedidos.map(ocultarContacto));
        sincronizarResenas(listaPedidos);

        // Pedidos que se guardaron sin número (conexión inestable): se les asigna el siguiente
        listaPedidos.filter((p) => p.numeroPendiente && !p.numero).forEach((p) => {
          const refContador = doc(db, "contadores_codigos", "pedidos");
          runTransaction(db, async (tx) => {
            const snap = await tx.get(refContador);
            const ped = await tx.get(doc(db, "pedidos", p.firebaseId));
            if (ped.data()?.numero) return;
            const n = (snap.exists() ? Number(snap.data().ultimo) || 0 : 0) + 1;
            tx.set(refContador, { ultimo: n });
            tx.update(doc(db, "pedidos", p.firebaseId), { numero: formatoNumero(n), consecutivo: n, numeroPendiente: false });
          }).catch(() => {});
        });

        // Ventas de dropshipping: se guarda la ganancia del dropshipper con los precios base de ese momento
        const sinGanancia = listaPedidos.filter((p) => p.origen === 'dropshipping' && typeof p.gananciaDrop !== 'number' && !['cancelado', 'devuelto'].includes(p.estado));
        if (sinGanancia.length) {
          Promise.all([getDocs(collection(db, "precios_socios")), getDoc(doc(db, "config_socios", "bonos_drop")).catch(() => null)]).then(([snap, bonosSnap]) => {
            const precios = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
            const bonos = bonosSnap?.data?.()?.porUid || {};
            sinGanancia.forEach((p) => {
              const bono = Number(bonos[p.dropshipperUid || p.dropshipper?.uid]) || 0;
              const productos = (p.productos || []).map((it) => (typeof it === 'object' && it.precioBase === undefined ? { ...it, precioBase: precioBaseDrop(Number(precios[idPrecioSocio(it)]?.dropshipping) || 0, bono) } : it));
              const gananciaDrop = productos.reduce((s, it) => s + Math.max(0, (Number(it.price) || 0) - (Number(it.precioBase) || 0)) * (Number(it.quantity) || 1), 0);
              updateDoc(doc(db, "pedidos", p.firebaseId), { productos, gananciaDrop }).catch(() => {});
            });
          }).catch(() => {});
        }
      },
      (error) => {
        console.error("Error al escuchar pedidos en tiempo real:", error);
        triggerErrorAlert("No se pudieron sincronizar los pedidos en tiempo real");
      }
    );

    return () => unsubscribe();
  }, []);

  // Una sola vez: las ventas cobradas antes de este cambio quedan con el costo de hoy guardado,
  // y desde ahí sus números ya no cambian. Solo lo hace la administradora.
  const costosRevisados = useRef(false);
  useEffect(() => {
    if (!esAdmin || costosRevisados.current || !pedidos.length || !inventario.length) return;
    costosRevisados.current = true;
    const faltan = pedidos.filter((p) => estaCobrado(p) && !p.costosFijados);
    if (!faltan.length) return;
    (async () => {
      try {
        for (let i = 0; i < faltan.length; i += 400) {
          const lote = writeBatch(db);
          for (const p of faltan.slice(i, i + 400)) {
            lote.update(doc(db, "pedidos", p.firebaseId), { productos: fijarCostosLineas(p.productos, inventario), costosFijados: true });
          }
          await lote.commit();
        }
      } catch (e) {
        console.error("No se pudieron fijar los costos de las ventas anteriores:", e);
      }
    })();
  }, [esAdmin, pedidos, inventario]);

  // Cargar inventario en tiempo real para opciones de edición
  useEffect(() => {
    const unsubscribeInv = onSnapshot(
      collection(db, "inventario"),
      (snapshot) => {
        const listaInv = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        setInventario(listaInv);
      },
      (err) => console.error("Error al cargar inventario:", err)
    );
    return () => unsubscribeInv();
  }, []);

  // Eliminar permanentemente un pedido cancelado en Firestore
  const eliminarPedidoCancelado = async (pedido) => {
    if (!esAdmin) return triggerErrorAlert("Solo el administrador puede eliminar pedidos");
    if (!pedido?.firebaseId) return;
    try {
      await deleteDoc(doc(db, "pedidos", pedido.firebaseId));
      triggerSuccessAlert("¡Pedido cancelado eliminado correctamente!");
    } catch (error) {
      console.error("Error al eliminar pedido cancelado:", error);
      triggerErrorAlert("No se pudo eliminar el pedido cancelado");
    }
  };

  // Función para manejar el cambio de estado con la validación solicitada y abrir alerta central
  const manejarCambioEstado = (pedido, siguienteEstado) => {
    if (siguienteEstado === "despachado") {
      const tieneBingoGalactico = pedido.productos && pedido.productos.some(
        prod => {
          const nombreProd = typeof prod === 'object' ? prod.name : prod;
          return String(nombreProd).trim().toUpperCase() === "BINGO GALACTICO";
        }
      );
      
      if (tieneBingoGalactico) {
        triggerErrorAlert("No olvides jugar bingo para asignar los productos de este cliente");
        return;
      }
    }

    const tabSiguiente = pestañas.find(t => t.id === grupoEstado(siguienteEstado));
    const nombreAccion = tabSiguiente ? tabSiguiente.label : siguienteEstado;

    setConfirmacionCambioEstado({
      pedido,
      siguienteEstado,
      textoAccion: nombreAccion
    });
  };

  const confirmarCambioEstadoGlobal = async () => {
    if (!confirmacionCambioEstado) return;
    const { pedido, siguienteEstado } = confirmacionCambioEstado;
    const extra = { productos: pedido.productos };
    // Al entregar el pedido se registra con qué cuenta se pagó (solo el valor de los productos: el domicilio no es de Cosmos).
    // Los pedidos que ya se habían cobrado con el sistema anterior conservan su pago.
    if (siguienteEstado === "despachado" && (String(pedido.estado).toLowerCase() === "pagado" || pedido.medioPago)) extra.pagadoAntes = true;
    // Entregado sin pago registrado, o envío nacional (se paga por adelantado: al enviarlo ya está cobrado)
    const pideCuenta = !pedido.medioPago && (siguienteEstado === "entregado" || (siguienteEstado === "despachado" && pedido.tipoEntrega === "nacional"));
    if (pideCuenta) {
      const total = subtotalPedido(pedido);
      const usaFavor = favorElegido ? Math.min(favorElegido.valor, total) : 0;
      if (!medioPagoElegido && usaFavor < total) {
        triggerErrorAlert(usaFavor ? "Elige la cuenta para lo que no cubre el saldo a favor" : "Elige con qué cuenta pagó el cliente");
        return;
      }
      extra.pagos = [
        ...(usaFavor ? [{ medio: favorElegido.cuenta, valor: usaFavor, sobranteId: favorElegido.sobranteId }] : []),
        ...(total - usaFavor > 0 ? [{ medio: medioPagoElegido, valor: total - usaFavor }] : []),
      ];
      extra.medioPago = extra.pagos[0].medio;
      extra.fechaPago = serverTimestamp();
      if (siguienteEstado === "despachado") extra.pagadoAntes = true;
    }
    // Envío nacional: hay que subir la foto de la guía, que le llega al cliente por correo
    if (siguienteEstado === "despachado" && pedido.tipoEntrega === "nacional") {
      if (!guia.archivo) {
        triggerErrorAlert("Sube la foto de la guía de la transportadora");
        return;
      }
      setSubiendoGuia(true);
      try {
        const url = await asegurarUrlImagen(await comprimirImagen(guia.archivo, 1600));
        extra.guia = { url, numero: guia.numero.trim(), transportadora: guia.transportadora.trim().toUpperCase() };
      } catch (e) {
        console.error(e);
        triggerErrorAlert("No se pudo subir la foto de la guía. Inténtalo de nuevo.");
        setSubiendoGuia(false);
        return;
      }
      setSubiendoGuia(false);
    }
    // Entregado: código para que el cliente confirme desde su correo si lo recibió
    if (siguienteEstado === "entregado") extra.tokenEntrega = Math.random().toString(36).slice(2) + Date.now().toString(36);
    limpiarConfirmacion();
    await cambiarEstadoPedido(pedido.firebaseId, siguienteEstado, extra);
  };

  const cambiarEstadoPedido = async (firebaseId, nuevoEstado, datosExtra = {}) => {
    try {
      const pedidoRef = doc(db, "pedidos", firebaseId);
      const pedidoSnap = await getDoc(pedidoRef);
      const pedidoData = pedidoSnap.exists() ? pedidoSnap.data() : {};
      const pedido = { ...pedidoData, ...datosExtra, firebaseId };
      const marcas = {};
      let mensaje = "¡Estado actualizado!";

      // Los productos salen del inventario al enviar el pedido (o al entregarlo si se saltó el envío).
      // Solo una vez por pedido; el valor que se suma es el de los productos, nunca el domicilio.
      const sale = ["despachado", "entregado"].includes(nuevoEstado);
      if (sale && !pedidoData.inventarioDescontado) {
        const n = await descontarProductosPedido(pedido, inventario);
        marcas.inventarioDescontado = true;
        if (n) mensaje = "¡Pedido enviado y stock descontado del inventario!";
      }
      if (sale && pedidoTieneCombos(pedido) && !pedidoData.combosDescontados) {
        await descontarCombosPedido(pedido);
        marcas.combosDescontados = true;
        mensaje = "¡Pedido enviado y productos de los combos descontados del inventario!";
      }

      // Cancelado o devuelto después de salir del inventario: las unidades vuelven.
      if (["cancelado", "devuelto"].includes(nuevoEstado) && !pedidoData.inventarioDevuelto && (pedidoData.inventarioDescontado || pedidoData.combosDescontados)) {
        const n = await devolverPedidoAlInventario(pedido, inventario, {
          productos: !!pedidoData.inventarioDescontado,
          combos: !!pedidoData.combosDescontados && pedidoTieneCombos(pedido),
          motivo: datosExtra.motivoDevolucion || datosExtra.categoria || '',
        });
        marcas.inventarioDevuelto = true;
        if (n) mensaje = nuevoEstado === "devuelto" ? "¡Devolución registrada y unidades devueltas al inventario!" : "¡Pedido cancelado y unidades devueltas al inventario!";
      }

      // Unidades apartadas al crear el pedido en la tienda: se liberan al cobrarlo
      // (el stock real ya se descontó) o al cancelarlo (vuelven a estar a la venta).
      // Si tiene combos, se liberan cuando también se descuentan los combos (al enviar).
      const descontado = (pedidoData.inventarioDescontado || marcas.inventarioDescontado)
        && (!pedidoTieneCombos(pedido) || pedidoData.combosDescontados || marcas.combosDescontados);
      if (pedidoData.reservas && !pedidoData.reservaLiberada && (descontado || nuevoEstado === "cancelado")) {
        try {
          await liberarReservas(pedidoData.reservas, pedidoData.reservasColor);
          marcas.reservaLiberada = true;
        } catch (e) {
          console.error("No se pudieron liberar las unidades apartadas:", e);
        }
      }

      // Venta cobrada: se guarda el costo de cada producto de este momento, así las
      // estadísticas de este pedido no cambian aunque después cambie el costo o el precio.
      if (sale && !pedidoData.costosFijados && inventario.length) {
        datosExtra = { ...datosExtra, productos: fijarCostosLineas(datosExtra.productos || pedidoData.productos, inventario) };
        marcas.costosFijados = true;
      }

      await updateDoc(pedidoRef, { estado: nuevoEstado, ...datosExtra, ...marcas });
      triggerSuccessAlert(mensaje);

      // Correos al cliente (con los datos completos del pedido, aunque la vista oculte el contacto)
      const completo = { ...pedidoData, ...datosExtra, numero: pedidoData.numero || numeroDePedido({ ...pedidoData, firebaseId }) };
      if (nuevoEstado === "despachado") correoPedidoEnviado(completo, datosExtra.guia ? { guiaUrl: datosExtra.guia.url, numeroGuia: datosExtra.guia.numero, transportadora: datosExtra.guia.transportadora } : {});
      // La página de reseñas sabe en qué va el pedido (solo nombre, apellido, estado y motivo si se canceló).
      // Al entregarlo queda habilitado para calificar, antes de enviar el correo con el enlace.
      if (/^V-\d+$/.test(completo.numero || "")) {
        await setDoc(doc(db, COLECCION_ACCESO, completo.numero), {
          ...accesoDePedido({ ...completo, estado: nuevoEstado }),
          fecha: serverTimestamp(),
          // invitado: el correo de entregado ya trae el botón para calificar
          ...(nuevoEstado === "entregado" && datosExtra.tokenEntrega && completo.correo ? { invitado: serverTimestamp() } : {}),
        }, { merge: true }).catch((e) => console.error("No se pudo actualizar el estado para reseñas:", e));
      }
      if (nuevoEstado === "entregado" && datosExtra.tokenEntrega) correoPedidoEntregado(completo, firebaseId, datosExtra.tokenEntrega);
    } catch (error) {
      console.error("Error al actualizar estado e inventario:", error);
      triggerErrorAlert("Error al actualizar el estado o el inventario");
    }
  };

  // Aprobar: recién aquí se apartan las unidades del inventario y el pedido pasa a Recibidos
  const aprobar = async (pedido) => {
    const lineas = (pedido.productos || []).filter((x) => x && typeof x === 'object');
    const ok = await confirmar({
      titulo: `¿Aprobar el pedido ${numeroDePedido(pedido)}?`,
      mensaje: `Se apartarán en el inventario las unidades de ${lineas.length} ${lineas.length === 1 ? 'producto' : 'productos'} y el pedido pasará a Recibidos.`,
      textoConfirmar: 'Sí, aprobar',
    });
    if (!ok) return;
    try {
      await aprobarPedido(db, { runTransaction, doc }, pedido.firebaseId, { fechaAprobacion: serverTimestamp(), aprobadoPor: usuarioActual || '' });
      triggerSuccessAlert(`¡Pedido ${numeroDePedido(pedido)} aprobado! Sus unidades quedaron apartadas.`);
      if (/^V-\d+$/.test(pedido.numero || '')) {
        setDoc(doc(db, COLECCION_ACCESO, pedido.numero), { ...accesoDePedido({ ...pedido, estado: 'recibido' }), fecha: serverTimestamp() }, { merge: true }).catch(() => {});
      }
    } catch (e) {
      if (e instanceof ErrorAgotado) {
        triggerErrorAlert(`No alcanzan las unidades para aprobarlo: ${e.faltantes.map((f) => `${f.nombre} (quedan ${f.disponibles})`).join(', ')}. Edita el pedido o cancélalo.`);
      } else {
        console.error('No se pudo aprobar el pedido:', e);
        triggerErrorAlert(e?.message || 'No se pudo aprobar el pedido');
      }
    }
  };

  const abrirModalCancelar = (pedido) => {
    if (!esAdmin) return;
    setPedidoACancelar(pedido);
    setMotivoCancelacion("");
    setIsModalCancelarOpen(true);
  };

  const confirmarCancelacionPedido = async () => {
    if (!pedidoACancelar) return;
    if (!motivoCancelacion.trim()) {
      triggerErrorAlert("Por favor escribe el motivo de la cancelación");
      return;
    }

    const firebaseId = pedidoACancelar.firebaseId;
    setIsModalCancelarOpen(false);
    setPedidoACancelar(null);

    await cambiarEstadoPedido(firebaseId, "cancelado", { categoria: motivoCancelacion.trim() });
  };

  const abrirDetallesPedido = (pedido) => {
    setPedidoSeleccionado(pedido);
    setIsModalDetallesOpen(true);
  };

  // FUNCIONALIDAD DE EDICIÓN DE PEDIDO
  const abrirModalEditar = (pedido) => {
    if (!esAdmin) return;
    setPedidoAEditar(pedido);
    const productosNormalizados = Array.isArray(pedido.productos)
      ? pedido.productos.map(p => typeof p === 'object' ? { ...p } : { name: String(p), cantidad: 1, precio: 0 })
      : [];

    setFormEditar({
      nombre: pedido.nombre || "",
      apellido: pedido.apellido || "",
      telefono: pedido.telefono || "",
      correo: pedido.correo || "",
      direccion: pedido.direccion || "",
      barrio: pedido.barrio || "",
      ciudad: pedido.ciudad || "",
      quienrecibe: pedido.quienrecibe || "",
      categoria: pedido.categoria || "",
      productos: productosNormalizados,
      precio: Number(pedido.precio || 0)
    });

    setIsModalEditarOpen(true);
  };

  // Total = productos + domicilio (el domicilio se mantiene tal como estaba en el pedido)
  const calcularPrecioTotalEdicion = (listaProds) => {
    const subtotal = listaProds.reduce((acc, p) => {
      const pr = Number(p.precio || p.price || 0);
      const cant = Number(p.cantidad || p.quantity || 1);
      return acc + (pr * cant);
    }, 0);
    return subtotal + Number(pedidoAEditar?.costoEnvio || 0);
  };

  const manejarCambioCantidadProd = (idx, nuevaCant) => {
    const c = Math.max(1, Number(nuevaCant));
    const prodsActualizados = formEditar.productos.map((item, index) => {
      if (index === idx) {
        return { ...item, cantidad: c, quantity: c };
      }
      return item;
    });
    setFormEditar({
      ...formEditar,
      productos: prodsActualizados,
      precio: calcularPrecioTotalEdicion(prodsActualizados)
    });
  };

  const eliminarProductoEdicion = (idx) => {
    const prodsActualizados = formEditar.productos.filter((_, index) => index !== idx);
    setFormEditar({
      ...formEditar,
      productos: prodsActualizados,
      precio: calcularPrecioTotalEdicion(prodsActualizados)
    });
  };

  // Productos elegidos en el selector visual: si ya está en el pedido se suman unidades
  const agregarProductosElegidos = (items) => {
    const prods = [...(formEditar.productos || [])];
    items.forEach(({ producto: prodInv, cantidad }) => {
      const i = prods.findIndex((x) => typeof x === 'object' && x && x.inventarioId === prodInv.id && !x.color && x.tipo !== 'combo');
      if (i >= 0) {
        const n = Number(prods[i].cantidad || prods[i].quantity || 1) + cantidad;
        prods[i] = { ...prods[i], cantidad: n, quantity: n };
        return;
      }
      const nombre = prodInv.nombre || prodInv.name || 'Producto sin nombre';
      const precio = Number(prodInv.precio || prodInv.price || 0);
      prods.push({ inventarioId: prodInv.id, name: nombre, nombre, precio, price: precio, cantidad, quantity: cantidad });
    });
    setFormEditar({ ...formEditar, productos: prods, precio: calcularPrecioTotalEdicion(prods) });
  };

  const guardarCambiosPedido = async () => {
    if (!pedidoAEditar) return;
    try {
      const pedidoRef = doc(db, "pedidos", pedidoAEditar.firebaseId);
      await updateDoc(pedidoRef, {
        nombre: formEditar.nombre,
        apellido: formEditar.apellido,
        telefono: formEditar.telefono,
        correo: formEditar.correo,
        direccion: formEditar.direccion,
        barrio: formEditar.barrio,
        ciudad: formEditar.ciudad,
        quienrecibe: formEditar.quienrecibe,
        categoria: formEditar.categoria,
        productos: formEditar.productos,
        precio: Number(formEditar.precio || 0)
      });

      // Si cambió el correo, se le reenvía al cliente el correo de su pedido (y el de enviado si ya salió)
      const correoAntes = String(pedidoAEditar.correo || "").trim().toLowerCase();
      const correoNuevo = String(formEditar.correo || "").trim().toLowerCase();
      const reenviar = correoNuevo !== correoAntes && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoNuevo);
      if (reenviar) {
        const completo = {
          ...pedidoAEditar, ...formEditar,
          correo: String(formEditar.correo).trim(),
          precio: Number(formEditar.precio || 0),
          numero: pedidoAEditar.numero || numeroDePedido(pedidoAEditar),
        };
        correosPedidoNuevo(completo, { aviso: false });
        if (grupoEstado(pedidoAEditar.estado) === "enviado") {
          const g = pedidoAEditar.guia;
          correoPedidoEnviado(completo, g ? { guiaUrl: g.url, numeroGuia: g.numero, transportadora: g.transportadora } : {});
        }
      }

      triggerSuccessAlert(reenviar ? `¡Pedido actualizado! Reenviamos el correo a ${String(formEditar.correo).trim()}` : "¡Pedido actualizado exitosamente!");
      setIsModalEditarOpen(false);
      setPedidoAEditar(null);
    } catch (err) {
      console.error("Error al editar pedido:", err);
      triggerErrorAlert("No se pudieron guardar los cambios del pedido");
    }
  };

  // Pestaña de cada pedido: los de la tienda esperan aprobación antes de tocar el inventario
  const grupoTab = (p) => { if (estaPorAprobar(p)) return "por_aprobar"; const g = grupoEstado(p.estado); return g === "devuelto" ? "cancelado" : g; };
  const avanzar = (pedido, siguiente) => (estaPorAprobar(pedido) ? aprobar(pedido) : manejarCambioEstado(pedido, siguiente));

  // Llegó desde otra sección pidiendo abrir un pedido: se va a su pestaña y se abre su detalle
  useEffect(() => {
    if (!abrirPedidoId || !pedidos.length) return;
    const p = pedidos.find((x) => x.firebaseId === abrirPedidoId);
    if (p) {
      setFiltroOrigen("todos");
      setBusqueda("");
      setFiltroEstado(grupoTab(p));
      abrirDetallesPedido(p);
    }
    onPedidoAbierto?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirPedidoId, pedidos.length]);

  const pedidosFiltrados = pedidos.filter(p => {
    const coincideEstado = grupoTab(p) === filtroEstado;
    
    const textoBusqueda = `${p.numero || ""} ${p.firebaseId || ""} ${p.id || ""} ${p.nombre || ""} ${p.apellido || ""} ${p.correo || ""} ${p.telefono || ""} ${p.barrio || ""} ${p.categoria || ""}`.toLowerCase();
    const coincideBusqueda = textoBusqueda.includes(busqueda.toLowerCase().trim());

    const coincideOrigen = filtroOrigen === "todos" || origenPedido(p) === filtroOrigen;

    return coincideEstado && coincideBusqueda && coincideOrigen;
  });

  // Niña / niño / surtido de un combo del pedido (se puede corregir en cualquier estado)
  const guardarGeneroCombo = async (idx, generos) => {
    const pedido = pedidoSeleccionado;
    if (!pedido?.firebaseId) return;
    const productos = (pedido.productos || []).map((x, j) => (j === idx && typeof x === 'object' ? { ...x, generos } : x));
    setPedidoSeleccionado({ ...pedido, productos });
    try {
      await updateDoc(doc(db, "pedidos", pedido.firebaseId), { productos });
    } catch (e) {
      console.error(e);
      triggerErrorAlert("No se pudo guardar si el combo es de niña, niño o surtido");
      setPedidoSeleccionado(pedido);
    }
  };

  // Reporte de la lista que se ve (pestaña, origen y búsqueda aplicados)
  const imprimirLista = (titulo) => {
    const lista = pedidosFiltrados;
    const total = lista.reduce((a, p) => a + subtotalPedido(p), 0);
    imprimirReporte({
      titulo: `Pedidos · ${titulo}`,
      lineas: [[filtroOrigen !== 'todos' ? `Origen: ${ORIGEN_TXT[filtroOrigen] || filtroOrigen}` : '', busqueda.trim() ? `Búsqueda: “${busqueda.trim()}”` : ''].filter(Boolean).join(' · '), `${lista.length} pedidos`].filter(Boolean),
      horizontal: true,
      bloques: [{
        tipo: 'tabla', columnas: ['Pedido', 'Fecha', 'Cliente', 'Entrega', 'Productos', { t: 'Productos $', der: true }, { t: 'Domicilio', der: true }],
        filas: lista.map((p) => [{ t: numeroDePedido(p), nota: ORIGEN_TXT[origenPedido(p)] || '' }, fechaPedidoTxt(p), { t: `${p.nombre || ''} ${p.apellido || ''}`.trim(), nota: p.telefono || '' },
          { t: textoEntrega(p), nota: [p.direccion, p.localidad || p.barrio].filter(Boolean).join(' · ') },
          (p.productos || []).map((x) => (typeof x === 'object' ? `${x.quantity || x.cantidad || 1}× ${x.name || x.nombre}` : x)).join(', '), { t: $(subtotalPedido(p)), b: true }, $(p.costoEnvio || 0)]),
        total: [`${lista.length} pedidos`, '', '', '', '', $(total), $(lista.reduce((a, p) => a + Number(p.costoEnvio || 0), 0))],
      }],
    });
  };

  const pestañas = [
    { id: "por_aprobar", label: "Por aprobar", icon: "🕒", siguienteEstado: "recibido", textoBoton: "Aprobar", iconoBoton: "✔️" },
    { id: "recibido", label: "Recibidos", icon: "📥", siguienteEstado: "despachado", textoBoton: "Enviar", iconoBoton: "🚚" },
    { id: "enviado", label: "Enviados", icon: "🚚", siguienteEstado: "entregado", textoBoton: "Entregado", iconoBoton: "✅" },
    { id: "entregado", label: "Entregados", icon: "✅", siguienteEstado: null, textoBoton: null },
    { id: "cancelado", label: "Cancelados", icon: "❌", siguienteEstado: null, textoBoton: null },
  ];

  // Solo se edita antes de enviarlo: después ya salió del inventario.
  const permiteEditar = esAdmin && ["por_aprobar", "recibido"].includes(filtroEstado);

  return (
    <div className="flex-1 flex flex-col overflow-hidden p-2 sm:p-4 bg-gradient-to-br from-white via-lavanda-50 to-chicle-50 text-tinta">
      
      {/* Cabecera del Panel */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4 pb-3 border-b border-rose-100 shadow-xs px-3 bg-white/80 backdrop-blur-md rounded-2xl">
        <div>
          <h2 className="text-xs sm:text-sm font-extrabold text-tinta flex items-center gap-2 uppercase tracking-wider">
            <span className="p-1.5 rounded-xl bg-rose-100 text-rose-500 shadow-2xs text-sm sm:text-base">📦</span> Pedidos en tiempo real
          </h2>
          <p className="text-xs sm:text-[11px] text-tinta-300 ml-1">Gestiona el flujo de estados de tus clientes de forma sincronizada ✨</p>
        </div>
        {onCrearPedido && (
          <button onClick={onCrearPedido} className="btn-primario shrink-0 py-2 text-sm">＋ Crear pedido nuevo</button>
        )}
        
        <div className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-rose-400">🔍</span>
          <input 
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por ID, nombre, correo, barrio..."
            className="w-full md:w-72 bg-white border border-rose-200 rounded-xl pl-9 pr-4 py-2 text-[11px] sm:text-xs font-bold text-tinta shadow-inner focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-500/20 transition-all"
          />
        </div>
      </div>

      {/* Filtro por origen del pedido */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5 px-1">
        <button type="button" onClick={() => imprimirLista(pestañas.find((t) => t.id === filtroEstado)?.label || 'Lista')} disabled={!pedidosFiltrados.length}
          className="order-last ml-auto rounded-full border border-tinta-100 bg-white px-2.5 py-1 text-[11px] font-extrabold text-tinta-500 hover:border-lavanda-300 disabled:opacity-40" title="Imprimir o guardar en PDF la lista que ves">🖨️ Imprimir lista</button>
        <span className="text-[11px] font-bold text-tinta-300">Origen:</span>
        {[["todos", "Todos", "✨"], ["web", "Web", "🌐"], ["interno", "Internos", "🪐"], ["bingo", "Bingo", "🎮"], ["mayorista", "Mayoristas", "📦"], ["dropshipping", "Dropshipping", "🚀"]].map(([id, texto, icono]) => (
          <button key={id} onClick={() => setFiltroOrigen(id)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold transition ${filtroOrigen === id ? "border-lavanda-500 bg-lavanda-500 text-white" : "border-tinta-100 bg-white text-tinta-500 hover:border-lavanda-300"}`}>
            {icono} {texto} <span className="opacity-70">{pedidos.filter(p => id === "todos" || origenPedido(p) === id).length}</span>
          </button>
        ))}
      </div>

      {/* Pestañas de Estados */}
      <div className="flex gap-2 sm:gap-2.5 overflow-x-auto pb-3 mb-3 px-1">
        {pestañas.map((tab) => {
          const count = pedidos.filter(p => grupoTab(p) === tab.id).length;
          return (
            <button
              key={tab.id}
              onClick={() => setFiltroEstado(tab.id)}
              className={`flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all shrink-0 shadow-xs ${
                filtroEstado === tab.id
                  ? 'bg-gradient-to-r from-rose-500 to-lavanda-500 text-white shadow-md shadow-rose-500/20 scale-[1.02]'
                  : 'bg-white text-tinta-500 border border-rose-100 hover:bg-rose-50/50 hover:text-rose-600'
              }`}
            >
              <span className="text-xs sm:text-sm">{tab.icon}</span>
              <span>{tab.label}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs sm:text-xs font-extrabold ${filtroEstado === tab.id ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-600'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Contenedor de Pedidos (Lista sofisticada en teléfono / Cuadrícula de 7 columnas en PC) */}
      <div className="flex-1 overflow-y-auto p-1">
        {pedidosFiltrados.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-tinta-300 border-2 border-dashed border-rose-200 rounded-3xl bg-white/50 shadow-inner gap-3">
            <span className="text-3xl animate-bounce">🛍️</span>
            <p className="text-[11px] sm:text-xs font-bold text-rose-400">No hay pedidos que coincidan con la búsqueda en esta categoría.</p>
          </div>
        ) : (
          <div className="flex flex-col lg:grid lg:grid-cols-7 gap-2">
            {pedidosFiltrados.map((pedido) => {
              const pestañaActual = pestañas.find(t => t.id === filtroEstado);

              // Pedidos del bingo: hay que jugar antes de enviarlos
              const faltaBingo = filtroEstado === "recibido" && (pedido.productos || []).some((prod) => {
                const nombreProd = typeof prod === 'object' ? prod.name : prod;
                return String(nombreProd).trim().toUpperCase() === "BINGO GALACTICO";
              });
              const esTarjetaVerde = filtroEstado === "entregado";
              const esCanceladoTab = filtroEstado === "cancelado";
              const esDevuelto = grupoEstado(pedido.estado) === "devuelto";
              const esVentaDirecta = String(pedido.estadoventa || "").toLowerCase().trim() === "venta";
              const puedeAvanzar = pestañaActual?.siguienteEstado && !faltaBingo;
              const puedeCancelar = esAdmin && ["por_aprobar", "recibido", "enviado"].includes(filtroEstado);
              const jugarBingo = () => {
                const participantData = {
                  participantId: pedido.id || pedido.firebaseId || pedido.uid || 'ID-GENERICO',
                  participantName: pedido.nombre || pedido.nombres || pedido.name || 'Invitado',
                  participantLastName: pedido.apellido || pedido.apellidos || pedido.lastName || ''
                };
                localStorage.setItem('cosmos_participant', JSON.stringify(participantData));
                navigate('/boxgame', { state: participantData });
              };

              const badgePrecioClass = esCanceladoTab
                ? 'bg-gradient-to-r from-red-500 to-rose-600'
                : esVentaDirecta
                  ? 'bg-gradient-to-r from-lavanda-500 to-lavanda-600'
                  : esTarjetaVerde 
                    ? 'bg-gradient-to-r from-menta-500 to-menta-600' 
                    : 'bg-gradient-to-r from-rose-500 to-chicle-500';

              const barraSuperiorClass = esCanceladoTab
                ? 'bg-gradient-to-r from-red-400 via-rose-500 to-red-600'
                : esVentaDirecta
                  ? 'bg-gradient-to-r from-lavanda-500 via-lavanda-500 to-lavanda-600'
                  : esTarjetaVerde 
                    ? 'bg-gradient-to-r from-menta-400 via-menta-400 to-menta-500' 
                    : 'bg-gradient-to-r from-rose-400 via-chicle-400 to-lavanda-500';

              return (
                <div 
                  key={pedido.firebaseId} 
                  className={`rounded-2xl lg:rounded-xl p-2.5 lg:p-2 shadow-xs hover:shadow-md transition-all duration-200 flex flex-row lg:flex-col items-center lg:items-stretch justify-between gap-2 lg:gap-1.5 relative overflow-hidden group min-w-0 ${
                    esCanceladoTab
                      ? 'bg-gradient-to-br from-red-50/90 via-white to-rose-100/60 border border-red-300 shadow-red-500/10'
                      : esVentaDirecta
                        ? 'bg-gradient-to-br from-lavanda-50/90 via-white to-lavanda-50/60 border border-lavanda-500/40 shadow-lavanda-500/10'
                        : esTarjetaVerde 
                          ? 'bg-gradient-to-br from-menta-50/90 via-white to-menta-50/60 border border-menta-300 shadow-menta-500/10' 
                          : 'bg-white border border-rose-100 hover:border-lavanda-500/40'
                  }`}
                >
                  <div className={`absolute top-0 left-0 right-0 h-1 ${barraSuperiorClass}`}></div>

                  {/* Vista Teléfono: Fila de lista sofisticada + botones solo con íconos */}
                  <div className="flex lg:hidden items-center justify-between gap-2 w-full min-w-0 pt-0.5">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-mono font-bold bg-lavanda-50 text-lavanda-500 px-1.5 py-0.5 rounded border border-lavanda-100 shrink-0">
                          {numeroDePedido(pedido)}
                        </span>
                        <h3 className={`text-xs font-extrabold truncate ${
                          esCanceladoTab ? 'text-red-900' : esVentaDirecta ? 'text-lavanda-600' : esTarjetaVerde ? 'text-menta-600' : 'text-tinta'
                        }`}>
                          {pedido.nombre} {pedido.apellido} <EtiquetaOrigen pedido={pedido} /><ChipGenero pedido={pedido} />
                        </h3>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-tinta-500 min-w-0">
                        <span className={`font-extrabold text-white px-2 py-0.5 rounded-md shrink-0 ${badgePrecioClass}`}>
                          ${Number(pedido.precio || 0).toLocaleString()}
                        </span>
                        <span className="truncate">📍 {pedido.barrio || pedido.direccion || "Sin barrio"}</span>
                        <ChipConfirmacion pedido={pedido} />
                      </div>
                    </div>

                    {/* Botones en teléfono: solo íconos sin letras */}
                    <div className="flex items-center gap-1 shrink-0">
                      {permiteEditar && (
                        <button
                          onClick={() => abrirModalEditar(pedido)}
                          className="w-8 h-8 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-700 flex items-center justify-center text-xs shadow-2xs transition-all"
                          title="Editar pedido"
                          aria-label="Editar pedido"
                        >
                          ✏️
                        </button>
                      )}

                      <button
                        onClick={() => abrirDetallesPedido(pedido)}
                        className="w-8 h-8 rounded-xl bg-lavanda-50 hover:bg-lavanda-100 text-lavanda-600 border border-lavanda-100 flex items-center justify-center text-xs shadow-2xs transition-all"
                        title="Ver detalles"
                        aria-label="Ver detalles"
                      >
                        👁️
                      </button>
                      {esAdmin && <BotonWhatsApp pedido={pedido} soloIcono />}
                      {esAdmin && <BotonWaze pedido={pedido} soloIcono />}

                      {faltaBingo && !esVentaDirecta && (
                        <button onClick={jugarBingo} className="w-8 h-8 rounded-xl bg-menta-50 hover:bg-menta-100 text-menta-600 border border-menta-100 flex items-center justify-center text-xs shadow-2xs transition-all" title="Bingo" aria-label="Bingo">🎮</button>
                      )}

                      {puedeAvanzar && (
                        <button
                          onClick={() => avanzar(pedido, pestañaActual.siguienteEstado)}
                          className={`w-8 h-8 rounded-xl text-white flex items-center justify-center text-xs shadow-2xs transition-all ${filtroEstado === "enviado" ? 'bg-gradient-to-r from-menta-500 to-menta-600' : 'bg-gradient-to-r from-rose-500 to-lavanda-500'}`}
                          title={pestañaActual.textoBoton}
                          aria-label={pestañaActual.textoBoton}
                        >
                          {pestañaActual.iconoBoton}
                        </button>
                      )}

                      {filtroEstado === "entregado" && (
                        <button onClick={() => setPedidoADevolver(pedido)} className="w-8 h-8 rounded-xl bg-durazno-50 hover:bg-durazno-100 text-durazno-500 border border-durazno-200 flex items-center justify-center text-xs shadow-2xs transition-all" title="Devolución" aria-label="Devolución">↩️</button>
                      )}

                      {puedeCancelar && (
                        <button
                          onClick={() => abrirModalCancelar(pedido)}
                          className="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center text-xs shadow-2xs transition-all"
                          title="Cancelar pedido"
                          aria-label="Cancelar pedido"
                        >
                          ❌
                        </button>
                      )}

                      {esAdmin && esCanceladoTab && (
                        <button
                          onClick={() => eliminarPedidoCancelado(pedido)}
                          className="w-8 h-8 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center text-xs shadow-2xs transition-all"
                          title="Eliminar pedido cancelado"
                          aria-label="Eliminar pedido cancelado"
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Vista PC (lg+): Tarjeta en cuadrícula de 7 columnas intacta */}
                  <div className="hidden lg:flex lg:flex-col lg:justify-between lg:gap-1.5 lg:w-full lg:h-full min-w-0">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-0.5 min-w-0">
                        <span className={`text-[11px] font-extrabold uppercase tracking-tight px-1 py-0.5 rounded-full truncate max-w-[60%] ${
                          esCanceladoTab
                            ? 'text-red-700 bg-red-100/90 border border-red-200'
                            : esVentaDirecta
                              ? 'text-lavanda-500 bg-lavanda-50 border border-lavanda-200'
                              : esTarjetaVerde 
                                ? 'text-menta-600 bg-menta-100/80 border border-menta-200' 
                                : 'text-rose-600 bg-rose-50 border border-rose-100'
                        }`} title={pedido.categoria || "General"}>
                          {esDevuelto ? `Devuelto: ${pedido.motivoDevolucion || "Sin motivo"}` : esCanceladoTab ? `Motivo: ${pedido.categoria || "Sin motivo"}` : (pedido.categoria || "General")} {esTarjetaVerde && "✨"}
                        </span>
                        
                        <div className="flex items-center gap-0.5 shrink-0">
                          {permiteEditar && (
                            <button
                              onClick={() => abrirModalEditar(pedido)}
                              className="p-0.5 rounded bg-amber-100 text-amber-700 hover:bg-amber-200 text-xs font-bold transition-all"
                              title="Editar pedido"
                            >
                              ✏️
                            </button>
                          )}
                          <span className="text-[11px] font-mono font-bold bg-lavanda-50 text-lavanda-500 px-1 py-0.5 rounded border border-lavanda-100 truncate max-w-[56px]" title={`Pedido ${numeroDePedido(pedido)}`}>
                            {numeroDePedido(pedido)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5 min-w-0">
                        <h3 className={`text-xs font-extrabold transition-colors truncate ${
                          esCanceladoTab ? 'text-red-900 group-hover:text-red-600' : esVentaDirecta ? 'text-lavanda-600 group-hover:text-lavanda-500' : esTarjetaVerde ? 'text-menta-600 group-hover:text-menta-600' : 'text-tinta group-hover:text-lavanda-500'
                        }`} title={`${pedido.nombre} ${pedido.apellido}`}>
                          {pedido.nombre} {pedido.apellido} <EtiquetaOrigen pedido={pedido} /><ChipGenero pedido={pedido} />
                        </h3>
                        <span className={`text-xs font-extrabold text-white px-1.5 py-0.5 rounded-md self-start shrink-0 ${badgePrecioClass}`}>
                          ${Number(pedido.precio || 0).toLocaleString()}
                        </span>
                        <ChipConfirmacion pedido={pedido} />
                      </div>

                      <div className={`space-y-0.5 text-xs p-1.5 rounded-md min-w-0 ${
                        esCanceladoTab ? 'bg-red-50/50 text-red-900/80 border border-red-100/50' : esVentaDirecta ? 'bg-lavanda-50/40 text-lavanda-600/80 border border-lavanda-100/50' : esTarjetaVerde ? 'bg-menta-50/50 text-menta-600/80 border border-menta-100/50' : 'text-tinta-500 border-t border-rose-50 bg-lavanda-50/50'
                      }`}>
                        <p className="flex items-center gap-0.5 truncate" title={pedido.correo}>
                          <span className="shrink-0">✉</span> <span className="truncate">{pedido.correo}</span>
                        </p>
                        <p className="flex items-center gap-0.5 truncate" title={pedido.telefono}>
                          <span className="shrink-0">📱</span> <span className="truncate">{pedido.telefono}</span>
                        </p>
                        <p className="flex items-center gap-0.5 truncate" title={`${pedido.direccion} (${pedido.barrio || "Sin barrio"})`}>
                          <span className="shrink-0">📍</span> <span className="truncate">{pedido.direccion} ({pedido.barrio || "Sin barrio"})</span>
                        </p>
                      </div>
                    </div>

                    <div className={`pt-1 border-t flex flex-col gap-1 ${esCanceladoTab ? 'border-red-100' : esVentaDirecta ? 'border-lavanda-100' : esTarjetaVerde ? 'border-menta-100' : 'border-rose-50'}`}>
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={() => abrirDetallesPedido(pedido)}
                          className="flex-1 bg-lavanda-50 hover:bg-lavanda-100 text-lavanda-600 font-extrabold px-1 py-1 rounded-md text-xs transition-all flex items-center justify-center gap-0.5 border border-lavanda-100 truncate"
                          title="Ver todos los detalles del pedido"
                        >
                          <span>👁️</span> <span className="truncate">Ver más</span>
                        </button>
                        {esAdmin && <BotonWhatsApp pedido={pedido} />}
                        {esAdmin && <BotonWaze pedido={pedido} />}
                        {faltaBingo && !esVentaDirecta && (
                          <button onClick={jugarBingo} className="flex-1 bg-menta-50 hover:bg-menta-100 text-menta-600 font-extrabold px-1 py-1 rounded-md text-xs transition-all flex items-center justify-center gap-0.5 border border-menta-100 truncate" title="Jugar Bingo con los datos de este cliente">
                            <span>🎮</span> <span className="truncate">Bingo</span>
                          </button>
                        )}
                      </div>
                      {puedeAvanzar && (
                        <button
                          onClick={() => avanzar(pedido, pestañaActual.siguienteEstado)}
                          className={`w-full font-extrabold py-1 px-1 rounded-md text-xs transition-all text-center text-white truncate ${filtroEstado === "enviado" ? 'bg-gradient-to-r from-menta-500 to-menta-600' : 'bg-gradient-to-r from-rose-500 to-lavanda-500 hover:opacity-90'}`}
                        >
                          {pestañaActual.textoBoton} {pestañaActual.iconoBoton}
                        </button>
                      )}
                      {filtroEstado === "entregado" && (
                        <button onClick={() => setPedidoADevolver(pedido)} className="w-full bg-durazno-50 hover:bg-durazno-100 text-durazno-500 border border-durazno-200 font-extrabold py-1 px-1 rounded-md text-xs transition-all text-center truncate">
                          Devolución ↩️
                        </button>
                      )}
                      {puedeCancelar && (
                        <button onClick={() => abrirModalCancelar(pedido)} className="w-full bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-extrabold py-1 px-1 rounded-md text-xs transition-all text-center truncate">
                          Cancelar ❌
                        </button>
                      )}
                      {esAdmin && esCanceladoTab && (
                        <button onClick={() => eliminarPedidoCancelado(pedido)} className="w-full bg-red-600 hover:bg-red-700 text-white font-extrabold px-1 py-1 rounded-md text-xs transition-all flex items-center justify-center gap-0.5 truncate" title="Eliminar pedido cancelado">
                          <span>🗑️</span> <span className="truncate">Eliminar</span>
                        </button>
                      )}
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ALERTA VISUAL CENTRAL DE CONFIRMACIÓN DE CAMBIO DE ESTADO */}
      {confirmacionCambioEstado && (
        <CapaModal fondo="bg-black/60">
          <div className="bg-white rounded-3xl max-w-sm w-full max-h-full overflow-y-auto p-6 shadow-2xl border-2 border-rose-200 text-center space-y-4">
            <div className="w-14 h-14 bg-rose-100 text-rose-500 rounded-2xl mx-auto flex items-center justify-center text-2xl shadow-inner">
              ✨
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xs sm:text-sm font-extrabold text-tinta uppercase tracking-wider">Confirmar Cambio de Estado</h3>
              <p className="text-[11px] sm:text-xs text-tinta-500 leading-relaxed">
                ¿Estás seguro de pasar el pedido de <strong className="text-lavanda-500">{(confirmacionCambioEstado.pedido.nombre || "")}</strong> a la pestaña <strong className="text-rose-500">"{confirmacionCambioEstado.textoAccion}"</strong>?
              </p>
            </div>
            {!confirmacionCambioEstado.pedido.medioPago && (confirmacionCambioEstado.siguienteEstado === "entregado" || (confirmacionCambioEstado.siguienteEstado === "despachado" && confirmacionCambioEstado.pedido.tipoEntrega === "nacional")) && (
              <div className="space-y-2 text-left">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-tinta-500">¿Con qué cuenta pagó? 💳</p>
                {confirmacionCambioEstado.siguienteEstado === "despachado" && (
                  <p className="rounded-xl bg-cielo-100 px-3 py-2 text-[11px] text-tinta-600">📦 Envío nacional: se paga por adelantado, así que al enviarlo queda <strong>cobrado</strong> y se suma a Caja.</p>
                )}
                <OpcionSaldoAFavor saldos={saldosConUso(sobrantes, pedidos)} total={subtotalPedido(confirmacionCambioEstado.pedido)} valor={favorElegido} onCambiar={setFavorElegido} />
                <div className="grid grid-cols-2 gap-2">
                  {cuentasCaja.map((c) => (
                    <button key={c} type="button" onClick={() => setMedioPagoElegido(c)}
                      className={`rounded-xl border-2 px-2 py-2 text-xs font-extrabold transition ${medioPagoElegido === c ? "border-tinta bg-lavanda-100 text-tinta" : "border-tinta-100 text-tinta-500 hover:border-lavanda-300"}`}>
                      {c}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-tinta-300">
                  Entra a caja: <strong className="text-tinta">{pesos(subtotalPedido(confirmacionCambioEstado.pedido))}</strong>
                  {Number(confirmacionCambioEstado.pedido.costoEnvio || 0) > 0 && ` (sin el domicilio de ${pesos(confirmacionCambioEstado.pedido.costoEnvio)})`}. Si pagó en varias cuentas, divídelo después en Caja › Ventas.
                </p>
              </div>
            )}
            {confirmacionCambioEstado.siguienteEstado === "entregado" && confirmacionCambioEstado.pedido.medioPago && (
              <p className="rounded-xl bg-menta-50 px-3 py-2 text-[11px] text-menta-600">Este pedido ya estaba pagado con <strong>{confirmacionCambioEstado.pedido.medioPago}</strong>.</p>
            )}
            {confirmacionCambioEstado.siguienteEstado === "despachado" && confirmacionCambioEstado.pedido.tipoEntrega === "nacional" && (
              <div className="space-y-2 text-left">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-tinta-500">📦 Guía de la transportadora</p>
                <label className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-lavanda-300 bg-lavanda-50 p-2.5">
                  {guia.vista ? <img src={guia.vista} alt="Guía" className="h-16 w-16 rounded-xl object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-xl bg-white text-2xl">🧾</span>}
                  <span className="text-xs font-bold text-lavanda-600">{guia.archivo ? 'Cambiar foto' : 'Subir foto de la guía *'}<span className="block font-normal text-tinta-300">Le llega al cliente por correo</span></span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setGuia((g) => ({ ...g, archivo: f, vista: URL.createObjectURL(f) })); }} />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input value={guia.transportadora} onChange={(e) => setGuia((g) => ({ ...g, transportadora: e.target.value }))} placeholder="Transportadora" className="campo py-2 text-sm" />
                  <input value={guia.numero} onChange={(e) => setGuia((g) => ({ ...g, numero: e.target.value }))} placeholder="N.º de guía" className="campo py-2 text-sm" />
                </div>
              </div>
            )}
            {confirmacionCambioEstado.siguienteEstado === "despachado" && (
              <p className="rounded-xl bg-lavanda-50 px-3 py-2 text-[11px] text-lavanda-600">Al enviarlo, sus productos se descuentan del inventario y le avisamos al cliente por correo.</p>
            )}
            {confirmacionCambioEstado.siguienteEstado === "entregado" && (
              <p className="rounded-xl bg-menta-50 px-3 py-2 text-[11px] text-menta-600">Le llega un correo al cliente para que confirme si recibió su pedido.</p>
            )}
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={limpiarConfirmacion}
                className="flex-1 bg-tinta-100 hover:bg-tinta-100 text-tinta-500 font-extrabold py-2.5 rounded-xl text-[11px] sm:text-xs transition-all shadow-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarCambioEstadoGlobal}
                disabled={subiendoGuia}
                className="flex-1 bg-gradient-to-r from-rose-500 to-lavanda-500 hover:opacity-90 disabled:opacity-60 text-white font-extrabold py-2.5 rounded-xl text-[11px] sm:text-xs transition-all shadow-md shadow-rose-500/25"
              >
                {subiendoGuia ? 'Subiendo guía…' : 'Confirmar 🚀'}
              </button>
            </div>
          </div>
        </CapaModal>
      )}

      {/* DEVOLUCIÓN DE UN PEDIDO ENTREGADO: con motivo y la clave de autorización */}
      {pedidoADevolver && (
        <ModalAutorizacion
          titulo={`Devolución del pedido ${numeroDePedido(pedidoADevolver)}`}
          mensaje={<>El pedido de <strong>{pedidoADevolver.nombre} {pedidoADevolver.apellido}</strong> por <strong>{pesos(pedidoADevolver.precio)}</strong> pasa a <strong>Devuelto</strong>: sus productos vuelven al inventario y la venta deja de contar en Caja.</>}
          textoConfirmar="Registrar devolución"
          onClose={() => setPedidoADevolver(null)}
          onConfirmar={async ({ autorizadoPor, motivo }) => {
            const p = pedidoADevolver;
            setPedidoADevolver(null);
            await cambiarEstadoPedido(p.firebaseId, "devuelto", { motivoDevolucion: motivo, devolucionAutorizadaPor: autorizadoPor, fechaDevolucion: serverTimestamp() });
          }}
        />
      )}

      {/* MODAL PARA SOLICITAR MOTIVO DE CANCELACIÓN */}
      {isModalCancelarOpen && pedidoACancelar && (
        <CapaModal fondo="bg-black/60">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border-2 border-red-200 space-y-4">
            <div className="flex items-center justify-between border-b border-red-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-xs sm:text-sm p-1.5 rounded-xl bg-red-100 text-red-600 shadow-xs">❌</span>
                <h3 className="text-xs sm:text-sm font-extrabold text-tinta">Cancelar Pedido</h3>
              </div>
              <button 
                onClick={() => setIsModalCancelarOpen(false)} 
                className="w-7 h-7 rounded-full bg-red-50 text-red-500 hover:bg-red-100 font-bold flex items-center justify-center text-xs sm:text-sm transition-colors"
              >
                ✕
              </button>
            </div>
            
            <div className="space-y-2.5">
              <p className="text-[11px] sm:text-xs text-tinta-500 leading-relaxed">
                Por favor, escribe el motivo por el cual se cancela el pedido de <strong className="text-tinta">{pedidoACancelar.nombre} {pedidoACancelar.apellido}</strong>:
              </p>
              <textarea
                value={motivoCancelacion}
                onChange={(e) => setMotivoCancelacion(e.target.value)}
                placeholder="Escribe el motivo de la cancelación aquí..."
                rows="3.5"
                className="w-full bg-red-50/40 border border-red-200 rounded-xl p-3 text-[11px] sm:text-xs font-bold text-tinta shadow-inner focus:outline-none focus:border-red-400 focus:ring-2 focus:ring-red-400/20 transition-all resize-none"
              ></textarea>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsModalCancelarOpen(false)}
                className="flex-1 bg-tinta-100 hover:bg-tinta-100 text-tinta-500 font-extrabold py-2.5 rounded-xl text-[11px] sm:text-xs transition-all shadow-xs"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={confirmarCancelacionPedido}
                className="flex-1 bg-gradient-to-r from-red-500 to-rose-600 hover:opacity-90 text-white font-extrabold py-2.5 rounded-xl text-[11px] sm:text-xs transition-all shadow-md shadow-red-500/25"
              >
                Confirmar Cancelación
              </button>
            </div>
          </div>
        </CapaModal>
      )}

      {/* MODAL DE EDICIÓN DE PEDIDO */}
      {selectorAbierto && isModalEditarOpen && (
        <SelectorProductos inventario={inventario} onAgregar={agregarProductosElegidos} onClose={() => setSelectorAbierto(false)} />
      )}
      {isModalEditarOpen && pedidoAEditar && (
        <CapaModal fondo="bg-black/60">
          <div className="bg-white rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border-2 border-amber-200 space-y-4 max-h-full flex flex-col">
            
            <div className="flex items-center justify-between border-b border-amber-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-xs sm:text-sm p-2 rounded-xl bg-amber-100 text-amber-600 shadow-xs">✏️</span>
                <h3 className="text-xs sm:text-sm font-extrabold text-tinta">Editar pedido {numeroDePedido(pedidoAEditar)}</h3>
              </div>
              <button 
                onClick={() => setIsModalEditarOpen(false)} 
                className="w-7 h-7 rounded-full bg-amber-50 text-amber-600 hover:bg-amber-100 font-bold flex items-center justify-center text-xs sm:text-sm transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-[11px] sm:text-xs">
              
              {/* Sección Datos del Cliente */}
              <div className="bg-amber-50/40 p-3.5 rounded-2xl border border-amber-100 space-y-2.5">
                <p className="text-xs font-extrabold uppercase text-amber-700 tracking-wider">Datos del Cliente</p>
                
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-tinta-300 text-xs">Nombre:</label>
                    <input 
                      type="text" 
                      value={formEditar.nombre} 
                      onChange={(e) => setFormEditar({ ...formEditar, nombre: e.target.value })}
                      className="w-full bg-white border border-amber-200 rounded-lg p-1.5 font-bold text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-tinta-300 text-xs">Apellido:</label>
                    <input 
                      type="text" 
                      value={formEditar.apellido} 
                      onChange={(e) => setFormEditar({ ...formEditar, apellido: e.target.value })}
                      className="w-full bg-white border border-amber-200 rounded-lg p-1.5 font-bold text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-tinta-300 text-xs">Teléfono:</label>
                    <input 
                      type="text" 
                      value={formEditar.telefono} 
                      onChange={(e) => setFormEditar({ ...formEditar, telefono: e.target.value })}
                      className="w-full bg-white border border-amber-200 rounded-lg p-1.5 font-bold text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-tinta-300 text-xs">Correo:</label>
                    <input 
                      type="text" 
                      value={formEditar.correo} 
                      onChange={(e) => setFormEditar({ ...formEditar, correo: e.target.value })}
                      className="w-full bg-white border border-amber-200 rounded-lg p-1.5 font-bold text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-tinta-300 text-xs">Dirección:</label>
                    <CampoDireccion mayusculas={false} value={formEditar.direccion} ciudad={formEditar.ciudad}
                      onChange={(e) => setFormEditar({ ...formEditar, direccion: e.target.value })}
                      onElegir={(d) => setFormEditar((f) => ({ ...f, direccion: d.direccion, barrio: d.barrio || f.barrio, ciudad: d.ciudad || f.ciudad }))} />
                  </div>
                  <div>
                    <label className="block text-tinta-300 text-xs">Barrio:</label>
                    <input 
                      type="text" 
                      value={formEditar.barrio} 
                      onChange={(e) => setFormEditar({ ...formEditar, barrio: e.target.value })}
                      className="w-full bg-white border border-amber-200 rounded-lg p-1.5 font-bold text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-tinta-300 text-xs">Ciudad:</label>
                    <input 
                      type="text" 
                      value={formEditar.ciudad} 
                      onChange={(e) => setFormEditar({ ...formEditar, ciudad: e.target.value })}
                      className="w-full bg-white border border-amber-200 rounded-lg p-1.5 font-bold text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-tinta-300 text-xs">¿Quién recibe?:</label>
                    <input 
                      type="text" 
                      value={formEditar.quienrecibe} 
                      onChange={(e) => setFormEditar({ ...formEditar, quienrecibe: e.target.value })}
                      className="w-full bg-white border border-amber-200 rounded-lg p-1.5 font-bold text-tinta"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-tinta-300 text-xs">Categoría / Motivo 🧸:</label>
                    <input 
                      type="text" 
                      value={formEditar.categoria} 
                      onChange={(e) => setFormEditar({ ...formEditar, categoria: e.target.value })}
                      className="w-full bg-white border border-amber-200 rounded-lg p-1.5 font-bold text-tinta"
                    />
                  </div>
                </div>
              </div>

              {/* Sección Gestión de Productos */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold uppercase text-amber-700 tracking-wider">Productos del Pedido</p>
                  <span className="font-extrabold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-lg border border-rose-100 text-xs">
                    Total: ${Number(formEditar.precio || 0).toLocaleString()}
                    {Number(pedidoAEditar?.costoEnvio || 0) > 0 && <span className="ml-1 font-bold text-tinta-300">(incluye domicilio ${Number(pedidoAEditar.costoEnvio).toLocaleString()})</span>}
                  </span>
                </div>

                {/* Agregar productos: abre el selector visual con fotos y buscador */}
                <button type="button" onClick={() => setSelectorAbierto(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/60 px-3 py-3 font-extrabold text-amber-700 transition hover:bg-amber-100">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white">+</span>
                  Agregar productos
                </button>

                {/* Lista de productos actuales */}
                <div className="border border-rose-100 rounded-2xl overflow-hidden divide-y divide-rose-50 bg-white">
                  {formEditar.productos && formEditar.productos.length > 0 ? (
                    formEditar.productos.map((prod, idx) => {
                      const nombreProd = typeof prod === 'object' ? (prod.name || prod.nombre || 'Producto sin nombre') : prod;
                      const precioProd = typeof prod === 'object' ? Number(prod.precio || prod.price || 0) : 0;
                      const cantProd = typeof prod === 'object' ? Number(prod.cantidad || prod.quantity || 1) : 1;

                      return (
                        <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                          <span className="font-bold text-tinta flex-1 truncate">{nombreProd}</span>

                          <div className="flex items-center gap-2">
                            <input 
                              type="number"
                              min="1"
                              value={cantProd}
                              onChange={(e) => manejarCambioCantidadProd(idx, e.target.value)}
                              className="w-14 bg-amber-50 border border-amber-200 rounded-lg p-1 text-center font-bold text-tinta"
                            />
                            {precioProd > 0 && (
                              <span className="font-mono font-bold text-lavanda-500 text-xs sm:text-xs">
                                ${(precioProd * cantProd).toLocaleString()}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => eliminarProductoEdicion(idx)}
                              className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg transition-colors font-bold"
                              title="Quitar producto"
                            >
                              🗑️
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="p-4 text-center text-tinta-300">Sin productos en el pedido.</p>
                  )}
                </div>

              </div>

            </div>

            <div className="pt-2 border-t border-amber-100 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setIsModalEditarOpen(false)}
                className="bg-tinta-100 hover:bg-tinta-100 text-tinta-500 font-extrabold px-4 py-2 rounded-xl text-[11px] sm:text-xs transition-all shadow-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarCambiosPedido}
                className="bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-white font-extrabold px-5 py-2 rounded-xl text-[11px] sm:text-xs transition-all shadow-md shadow-amber-500/20"
              >
                Guardar Cambios 💾
              </button>
            </div>

          </div>
        </CapaModal>
      )}

      {/* MODAL DE DETALLES DEL PEDIDO ("VER MÁS") */}
      {isModalDetallesOpen && pedidoSeleccionado && (
        <CapaModal fondo="bg-black/50">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-rose-200 space-y-4 max-h-full flex flex-col">
            
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-rose-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-xs sm:text-sm p-2 rounded-xl bg-rose-100 text-rose-600 shadow-xs">📋</span>
                <h3 className="text-xs sm:text-sm font-extrabold text-tinta">Detalles del Pedido</h3>
              </div>
              <button 
                onClick={() => setIsModalDetallesOpen(false)} 
                className="w-7 h-7 rounded-full bg-rose-50 text-rose-500 hover:bg-rose-100 font-bold flex items-center justify-center text-xs sm:text-sm transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Contenido de los Detalles */}
            <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
              <ProcedenciaPedido pedido={pedidoSeleccionado} />
              
              {/* Información del cliente */}
              <div className="bg-lavanda-50 p-4 rounded-2xl border border-lavanda-500/15 shadow-inner space-y-2.5">
                <p className="text-xs font-extrabold uppercase text-lavanda-500 tracking-wider">Información del Cliente</p>
                <div className="grid grid-cols-2 gap-2.5 text-[11px] sm:text-xs">
                  <div className="col-span-2">
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">ID del Pedido:</span>
                    <span className="font-mono font-bold text-lavanda-500 bg-lavanda-50 px-2.5 py-1 rounded-md inline-block">{numeroDePedido(pedidoSeleccionado)}</span>
                  </div>
                  <div>
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">Nombre completo:</span>
                    <span className="font-bold text-tinta">{pedidoSeleccionado.nombre} {pedidoSeleccionado.apellido}</span>
                  </div>
                  <div>
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">Teléfono:</span>
                    <span className="font-bold text-tinta">{pedidoSeleccionado.telefono}</span>
                    {esAdmin && <div><BotonWhatsApp pedido={pedidoSeleccionado} grande /></div>}
                  </div>
                  <div className="col-span-2">
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">Correo Electrónico:</span>
                    <span className="font-bold text-tinta">{pedidoSeleccionado.correo}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">Forma de entrega:</span>
                    <span className="font-bold text-lavanda-600">{textoEntrega(pedidoSeleccionado)}{pedidoSeleccionado.tipoEntrega === 'nacional' ? ' · el envío lo cobra la transportadora' : ''}</span>
                  </div>
                  <div>
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">Dirección:</span>
                    <span className="font-bold text-tinta">{pedidoSeleccionado.direccion}</span>
                    {esAdmin && <div><BotonWaze pedido={pedidoSeleccionado} grande /></div>}
                  </div>
                  <div>
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">{pedidoSeleccionado.localidad ? 'Localidad:' : 'Barrio:'}</span>
                    <span className="font-bold text-tinta">{pedidoSeleccionado.barrio || "No especificado"}</span>
                  </div>
                  <div>
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">Ciudad:</span>
                    <span className="font-bold text-tinta">{pedidoSeleccionado.ciudad || "No especificada"}</span>
                  </div>
                  <div>
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">Categoría / Motivo 🧸:</span>
                    <span className="font-bold text-chicle-500">{pedidoSeleccionado.categoria || "No especificada"}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">¿Quién recibe?:</span>
                    <span className="font-bold text-tinta">{pedidoSeleccionado.quienrecibe || "No especificado"}</span>
                  </div>

                  {pedidoSeleccionado.guia?.url && (
                    <div className="col-span-2 rounded-xl bg-lavanda-50 p-2">
                      <span className="text-lavanda-600 block text-xs font-bold">🧾 Guía {pedidoSeleccionado.guia.transportadora} {pedidoSeleccionado.guia.numero}</span>
                      <a href={pedidoSeleccionado.guia.url} target="_blank" rel="noreferrer"><img src={pedidoSeleccionado.guia.url} alt="Guía" className="mt-1 max-h-40 rounded-lg" /></a>
                    </div>
                  )}
                  {pedidoSeleccionado.confirmacionCliente?.respuesta && (
                    <div className={`col-span-2 rounded-xl p-2 text-xs font-bold ${pedidoSeleccionado.confirmacionCliente.respuesta === 'si' ? 'bg-menta-50 text-menta-600' : 'bg-red-50 text-red-600'}`}>
                      {pedidoSeleccionado.confirmacionCliente.respuesta === 'si' ? '✅ El cliente confirmó que lo recibió' : '⚠️ El cliente dice que NO lo recibió'}
                    </div>
                  )}
                  {pedidoSeleccionado.estado === 'devuelto' && (
                    <div className="col-span-2 rounded-xl bg-durazno-50 p-2">
                      <span className="text-durazno-500 block text-xs font-bold">↩️ Devuelto</span>
                      <span className="text-tinta">{pedidoSeleccionado.motivoDevolucion || 'Sin motivo'}{pedidoSeleccionado.devolucionAutorizadaPor ? ` · autorizó ${pedidoSeleccionado.devolucionAutorizadaPor}` : ''}</span>
                    </div>
                  )}
                  <div className="col-span-2">
                    {pedidoSeleccionado.estadoventa === 'bingo' ? (
                      <div>
                        <span className="text-tinta-300 block text-xs sm:text-[11px]">Cantidad de Partidas:</span>
                        <span className="font-bold text-lavanda-500">{pedidoSeleccionado.cantidadPartidas || 1} Partida(s)</span>
                      </div>
                    ) : (
                      <div>
                        <span className="text-tinta-300 block text-xs sm:text-[11px]">Total de Productos:</span>
                        <span className="font-bold text-lavanda-500">
                          {pedidoSeleccionado.productos ? pedidoSeleccionado.productos.length : (pedidoSeleccionado.cantidadPartidas || 1)} Producto(s)
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="col-span-2">
                    <span className="text-tinta-300 block text-xs sm:text-[11px]">Fecha de Creación:</span>
                    <span className="font-bold text-tinta">
                      {pedidoSeleccionado.fechaCreacion?.seconds 
                        ? new Date(pedidoSeleccionado.fechaCreacion.seconds * 1000).toLocaleString('es-CO') 
                        : "Fecha reciente"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Lista de productos solicitados con cantidad y cálculo de precio total */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs font-extrabold uppercase text-lavanda-500 tracking-wider">
                    {pedidoSeleccionado.estadoventa === 'bingo' ? 'Partidas del Bingo' : 'Productos Solicitados'} ({pedidoSeleccionado.productos ? pedidoSeleccionado.productos.length : 0})
                  </p>
                  <span className="text-[11px] font-extrabold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-lg border border-rose-100">
                    Total: ${Number(
                      pedidoSeleccionado.precio || 
                      (pedidoSeleccionado.productos && pedidoSeleccionado.productos.reduce((acc, p) => acc + (Number(p.precio || p.price || 0) * Number(p.quantity || p.cantidad || 1)), 0)) || 0
                    ).toLocaleString()}
                  </span>
                </div>
                
                <div className="border border-rose-100 rounded-2xl overflow-hidden divide-y divide-rose-50 bg-white shadow-xs">
                  <p className={`px-3 py-1.5 text-[11px] font-bold ${origenPedido(pedidoSeleccionado) === 'interno' ? 'bg-lavanda-50 text-lavanda-600' : origenPedido(pedidoSeleccionado) === 'bingo' ? 'bg-chicle-50 text-chicle-600' : 'bg-cielo-100 text-cielo-400'}`}>
                    {origenPedido(pedidoSeleccionado) === 'interno' ? '🪐 Pedido interno creado por Cosmos Cute' : origenPedido(pedidoSeleccionado) === 'bingo' ? '🎮 Pedido del bingo' : '🌐 Pedido hecho por el cliente en la página web'}
                  </p>
                  {pedidoSeleccionado.productos && pedidoSeleccionado.productos.length > 0 ? (
                    pedidoSeleccionado.productos.map((prod, idx) => {
                      const nombreProd = typeof prod === 'object' ? (prod.name || prod.nombre || 'Producto sin nombre') : prod;
                      const precioProd = typeof prod === 'object' ? Number(prod.precio || prod.price || 0) : 0;
                      const cantidadProd = typeof prod === 'object' ? Number(prod.quantity || prod.cantidad || 1) : 1;
                      
                      return (
                        <div key={idx} className="p-2.5 sm:p-3 flex flex-wrap items-center justify-between text-[11px] sm:text-xs">
                          <div className="flex items-center gap-2">
                            <span className="bg-lavanda-50 text-lavanda-500 font-extrabold px-2 py-0.5 rounded-md text-xs border border-lavanda-100">
                              {cantidadProd}x
                            </span>
                            <span className="font-bold text-tinta">
                              {nombreProd}
                              {prod?.tipo === 'combo' && !esAdmin && textoGeneros(prod.generos) && <span className="block text-[10px] font-extrabold text-chicle-600">Para: {textoGeneros(prod.generos)}</span>}
                              {prod?.tipo === 'combo' && Array.isArray(prod.componentes) && (
                                <span className="block text-[10px] font-semibold text-lavanda-500">🎁 Combo: {prod.componentes.map(c => `${c.cantidad || 1}× ${c.nombre}`).join(' · ')}</span>
                              )}
                            </span>
                          </div>
                          {precioProd > 0 && (
                            <span className="font-mono font-bold text-lavanda-500">${(precioProd * cantidadProd).toLocaleString()}</span>
                          )}
                          {esAdmin && prod?.tipo === 'combo' && (
                            <div className="mt-2 w-full"><SelectorGenero generos={prod.generos} cantidad={cantidadProd} compacto resaltar onCambiar={(g) => guardarGeneroCombo(idx, g)} /></div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <p className="p-4 text-center text-[11px] text-tinta-300">No hay productos registrados en este pedido.</p>
                  )}
                  {Number(pedidoSeleccionado.costoEnvio || 0) > 0 && (() => {
                    const envio = Number(pedidoSeleccionado.costoEnvio || 0);
                    const total = Number(pedidoSeleccionado.precio || 0);
                    return (
                      <div className="space-y-1 bg-papel-100 p-3 text-[11px] sm:text-xs">
                        <div className="flex justify-between text-tinta-500"><span>Subtotal productos</span><span className="font-mono font-bold">${Math.max(0, total - envio).toLocaleString()}</span></div>
                        <div className="flex justify-between text-tinta-500"><span>🛵 Domicilio <span className="text-tinta-300">(para el domiciliario, no suma a estadísticas)</span></span><span className="font-mono font-bold">${envio.toLocaleString()}</span></div>
                        <div className="flex justify-between border-t border-tinta-50 pt-1 font-extrabold text-tinta"><span>Total a cobrar</span><span className="font-mono">${total.toLocaleString()}</span></div>
                      </div>
                    );
                  })()}
                </div>
              </div>

            </div>

            {/* Footer Modal */}
            <div className="pt-2 border-t border-rose-100 flex justify-end gap-2">
              <button onClick={() => imprimirPedido(pedidoSeleccionado)} className="rounded-xl bg-lavanda-50 px-4 py-2.5 text-[11px] font-extrabold text-lavanda-600 hover:bg-lavanda-100 sm:text-xs">🖨️ Imprimir factura</button>
              <button
                onClick={() => setIsModalDetallesOpen(false)}
                className="bg-gradient-to-r from-rose-500 to-lavanda-500 text-white font-extrabold px-5 py-2.5 rounded-xl text-[11px] sm:text-xs shadow-md shadow-rose-500/20 hover:opacity-90 transition-all"
              >
                Cerrar
              </button>
            </div>

          </div>
        </CapaModal>
      )}

    </div>
  );
};
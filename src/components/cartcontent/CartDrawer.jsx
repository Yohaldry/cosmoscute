import { useEffect, useState } from 'react';
import SelectorGenero from '../ui/SelectorGenero';
import { ajustarGeneros, faltaGenero } from '../../lib/generoCombo';
import { useNavigate } from 'react-router-dom';
import CampoDireccion from '../ui/CampoDireccion';
import { X, Trash2, ShoppingBag, Truck, Store, ArrowLeft, Plus, Minus, PartyPopper, ArrowRight, Lock, Package } from 'lucide-react';
import { ENTREGAS, LOCALIDADES_BOGOTA, COSTO_DOMICILIO_BOGOTA } from '../../lib/entregas';
import { buscarClientePorTelefono, guardarClienteTienda, normalizarTelefono, telefonoValido } from '../../lib/clientesTienda';
import { useCart } from './CartContext';
import { useSesionCliente } from '../cliente/SesionCliente';
import { direccionElegida } from '../../lib/clientes';
import { db } from '../../firebaseTienda';
import { collection, addDoc, doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore/lite';
import { crearPedidoNumerado, ErrorAgotado } from '../../lib/numeroPedido';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';
import { formatearPrecio, disponiblesDe, disponiblesColor, obtenerCombos } from '../../lib/tienda';
import { notificar } from '../ui/Notificaciones';
import { correosListos, correosPedidoNuevo, correoPedidoAnterior, SITIO } from '../../lib/correos';
import TarjetasMediosPago from '../tienda/TarjetasMediosPago';
import { useMediosPago, MENSAJE_POR_DEFECTO } from '../tienda/PaginaMediosPago';


const initialFormData = {
  nombre: '',
  apellido: '',
  telefono: '',
  correo: '',
  direccion: '',
  barrio: '',
  ciudad: '',
  localidad: '',
  quienrecibe: ''
};

// Descuento por cantidad: 5% al llevar 10 o más unidades de la misma referencia (solo en la tienda de Cosmos)
const DESCUENTO_MINIMO = 10;
const DESCUENTO_PORCENTAJE = 5;
const precioConDescuento = (precio) => Math.round(precio * (1 - DESCUENTO_PORCENTAJE / 100));

function Campo({ etiqueta, className = '', ...props }) {
  return (
    <label className={`block ${className}`}>
      <span className="etiqueta">{etiqueta}</span>
      <input {...props} className="campo uppercase placeholder:normal-case" />
    </label>
  );
}

/** Medios de pago al terminar el pedido (los que se publican desde el admin). */
function PagosDelPedido() {
  const datos = useMediosPago();
  if (!datos?.metodos?.length) return null;
  return (
    <div className="mt-6 w-full max-w-sm text-left">
      <p className="mb-2 text-center font-display text-base font-bold text-tinta">💳 Así puedes pagar</p>
      <TarjetasMediosPago metodos={datos.metodos} compacto />
      <p className="mt-2.5 rounded-2xl bg-menta-50 px-3 py-2 text-xs text-tinta-600">{datos.mensaje || MENSAJE_POR_DEFECTO}</p>
    </div>
  );
}

function Pasos({ paso }) {
  const pasos = ['Carrito', 'Tus datos', '¡Listo!'];
  return (
    <ol className="flex items-center gap-2 px-5 pb-3">
      {pasos.map((p, i) => (
        <li key={p} className="flex flex-1 items-center gap-2">
          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-[11px] font-black transition-colors ${i <= paso ? 'border-tinta bg-lavanda-300 text-tinta' : 'border-tinta-100 bg-white text-tinta-300'}`}>{i + 1}</span>
          <span className={`hidden font-display text-xs font-semibold min-[380px]:inline ${i <= paso ? 'text-tinta' : 'text-tinta-300'}`}>{p}</span>
          {i < pasos.length - 1 && <span className={`h-0.5 flex-1 rounded-full transition-colors ${i < paso ? 'bg-lavanda-300' : 'bg-tinta-100'}`} />}
        </li>
      ))}
    </ol>
  );
}

export default function CartDrawer() {
  const { cartItems, addToCart, removeFromCart, deleteItem, vaciarCarrito, actualizarTopes, setGenerosCombo, totalItems, productsPrice, isCartOpen, setIsCartOpen, tiendaDrop } = useCart();

  // Productos del inventario (los combos no tienen stock propio)
  const esDeInventario = (item) => typeof item.id === 'string' && !item.id.startsWith('combo-');
  const sinStock = (item) => Number.isFinite(item.maximo) && item.quantity > item.maximo;
  const hayFaltantes = cartItems.some(sinStock);

  // Al abrir el carrito se consulta el stock real: otro cliente pudo llevarse las últimas unidades
  // Cada línea con su producto del inventario y, si aplica, su color: "lineaId|inventarioId|color"
  const lineasStock = cartItems.filter(esDeInventario).map((i) => [i.id, i.inventarioId || i.id, i.color || ''].join('|')).sort().join(',');
  useEffect(() => {
    if (!isCartOpen || !lineasStock) return;
    let activo = true;
    const lineas = lineasStock.split(',').map((l) => l.split('|'));
    const ids = [...new Set(lineas.map((l) => l[1]))];
    Promise.all(ids.map((id) => getDoc(doc(db, 'inventario', id)).then((s) => [id, s.exists() ? s.data() : null]).catch(() => [id, undefined])))
      .then((pares) => {
        if (!activo) return;
        const datos = Object.fromEntries(pares);
        const topes = {};
        lineas.forEach(([lineaId, id, color]) => {
          if (datos[id] === undefined) return; // sin conexión: se deja el tope que tenía
          topes[lineaId] = !datos[id] ? 0 : color ? disponiblesColor(datos[id], color) : disponiblesDe(datos[id]);
        });
        actualizarTopes(topes);
      });
    return () => { activo = false; };
  }, [isCartOpen, lineasStock, actualizarTopes]);
  // Combos del carrito: se actualiza su tope con el combo de ahora (si lo encendieron como
  // "siempre disponible" después de agregarlo, deja de salir agotado)
  const lineasCombo = cartItems.filter((i) => i.tipo === 'combo').map((i) => i.id).sort().join(',');
  useEffect(() => {
    if (!isCartOpen || !lineasCombo) return;
    let activo = true;
    obtenerCombos().then((combos) => {
      if (!activo) return;
      const topes = {};
      combos.forEach((c) => { if (lineasCombo.split(',').includes(`combo-${c.id}`)) topes[`combo-${c.id}`] = c.disponibles; });
      actualizarTopes(topes, Object.fromEntries(combos.map((c) => [`combo-${c.id}`, { siempreDisponible: !!c.siempreDisponible }])));
    }).catch(() => {});
    return () => { activo = false; };
  }, [isCartOpen, lineasCombo, actualizarTopes]);
  // Si quien compra es una socia con sesión, se llenan sus datos; si no, se compra sin cuenta como siempre
  const { usuario, perfil } = useSesionCliente();
  const [direccionIndice, setDireccionIndice] = useState(0);

  // Llena el formulario con los datos del perfil y la dirección elegida
  const llenarDesdePerfil = (p, indice = p?.direccionPrincipal ?? 0) => {
    const d = direccionElegida(p, indice) || {};
    setDireccionIndice(indice);
    setFormData((f) => ({
      ...f,
      nombre: p.nombre || f.nombre,
      apellido: p.apellido || f.apellido,
      telefono: p.telefono || f.telefono,
      correo: p.correo || f.correo,
      direccion: d.direccion || '',
      barrio: d.barrio || '',
      ciudad: d.ciudad || '',
      quienrecibe: f.quienrecibe || 'TITULAR',
    }));
  };

  const [pedirGenero, setPedirGenero] = useState(false);
  const continuarCompra = () => {
    if (cartItems.some(faltaGenero)) {
      setPedirGenero(true);
      notificar.aviso('Elige para quién es cada combo: niña, niño o surtido 👧👦🌈', { titulo: 'Falta un dato' });
      return;
    }
    if (hayFaltantes) {
      notificar.error('Algunos productos ya no tienen las unidades que pediste. Ajusta las cantidades para continuar.', { titulo: 'Revisa tu carrito' });
      return;
    }
    if (perfil && !formData.nombre) llenarDesdePerfil(perfil);
    setShowCheckoutForm(true);
  };

  // Tipo de entrega: 'tienda' (recoger), 'envio' (domicilio contra entrega en Bogotá) o 'nacional' (transportadora)
  const [tipoEntrega, setTipoEntrega] = useState('envio');
  const [showCheckoutForm, setShowCheckoutForm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [successAlert, setSuccessAlert] = useState(false);
  const [formData, setFormData] = useState(initialFormData);

  // Solo el domicilio en Bogotá tiene costo fijo; el envío nacional lo cobra la transportadora
  const shippingCost = tipoEntrega === 'envio' ? COSTO_DOMICILIO_BOGOTA : 0;
  const entrega = ENTREGAS[tipoEntrega];
  const conDescuento = (item) => !tiendaDrop && item.tipo !== 'combo' && (item.quantity || 1) >= DESCUENTO_MINIMO;
  const descuentoDe = (item) => (conDescuento(item) ? (item.price - precioConDescuento(item.price)) * item.quantity : 0);
  const descuento = cartItems.reduce((s, i) => s + descuentoDe(i), 0);
  const totalPrice = productsPrice - descuento + shippingCost;

  // Cliente que ya compró: se busca por celular y se llenan sus datos
  const [telVerificado, setTelVerificado] = useState(false);
  const [buscandoTel, setBuscandoTel] = useState(false);
  const [clienteGuardado, setClienteGuardado] = useState(null);
  const [dirElegida, setDirElegida] = useState('nueva');
  const direccionesGuardadas = (clienteGuardado?.direcciones || []).filter((d) => d.tipo === tipoEntrega);
  const usarDireccion = (d, i) => {
    setDirElegida(i);
    setFormData((f) => ({ ...f, direccion: d?.direccion || '', localidad: d?.localidad || '', ciudad: d?.ciudad || '', barrio: d?.barrio || '' }));
  };
  const buscarTelefono = async () => {
    const tel = normalizarTelefono(formData.telefono);
    if (!telefonoValido(tel)) { notificar.error('Escribe tu número de celular de 10 dígitos (ej. 3001234567).'); return; }
    setBuscandoTel(true);
    const c = await buscarClientePorTelefono(tel);
    setBuscandoTel(false);
    setClienteGuardado(c);
    setFormData((f) => ({ ...f, telefono: tel, ...(c ? { nombre: c.nombre || f.nombre, apellido: c.apellido || f.apellido, correo: c.correo || f.correo } : {}) }));
    const propias = (c?.direcciones || []).filter((d) => d.tipo === tipoEntrega);
    if (propias.length) usarDireccion(propias[0], 0); else usarDireccion(null, 'nueva');
    setTelVerificado(true);
  };
  const pedirTelefono = !perfil && !telVerificado;
  // Si cambia la forma de entrega, se ofrece la dirección guardada de ese tipo
  useEffect(() => {
    if (!telVerificado || perfil) return;
    const propias = (clienteGuardado?.direcciones || []).filter((d) => d.tipo === tipoEntrega);
    if (propias.length) usarDireccion(propias[0], 0); else usarDireccion(null, 'nueva');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoEntrega]);
  const paso = successAlert ? 2 : showCheckoutForm ? 1 : 0;

  // Bloquea el scroll de la página y permite cerrar con Escape
  useEffect(() => {
    if (!isCartOpen) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const tecla = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', tecla);
    return () => { document.body.style.overflow = anterior; window.removeEventListener('keydown', tecla); };
  });

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value.toUpperCase() });
  };

  // Envía el correo de confirmación mediante EmailJS
  const enviarCorreoCliente = async (datosOrden) => {
    try {
      const detalleProductosHTML = datosOrden.productos
        .map(p => `• ${p.quantity}x ${p.name} - $${p.price.toLocaleString()} COP`)
        .join('\n');

      const templateParams = {
        to_email: datosOrden.correo,
        reply_to: datosOrden.correo,
        nombre: datosOrden.nombre,
        apellido: datosOrden.apellido,
        telefono: datosOrden.telefono,
        tipo_entrega: ENTREGAS[datosOrden.tipoEntrega]?.correo || '',
        direccion: datosOrden.tipoEntrega === 'envio' ? `${datosOrden.direccion}${datosOrden.localidad ? `, localidad ${datosOrden.localidad}` : ''} (Bogotá)`
          : datosOrden.tipoEntrega === 'nacional' ? `${datosOrden.direccion} (${datosOrden.ciudad})` : 'Pasa a recoger en tienda física',
        barrio: datosOrden.barrio || 'N/A',
        ciudad: datosOrden.ciudad || 'N/A',
        quienrecibe: datosOrden.quienrecibe,
        productos: detalleProductosHTML,
        order_id: datosOrden.numero || datosOrden.id,
        numero_pedido: datosOrden.numero || '',
        envio_costo: datosOrden.costoEnvio.toLocaleString(),
        precio: datosOrden.precio.toLocaleString(),
        web_url: 'https://www.cosmoscute.com'
      };

      await correoPedidoAnterior(templateParams);
    } catch (error) {
      console.error('❌ Error en EmailJS:', error?.text || error);
    }
  };

  // Guardar en Firebase y disparar correo
  const handleFinalizeOrder = async (e) => {
    e.preventDefault();
    if (pedirTelefono) { buscarTelefono(); return; }
    setIsLoading(true);

    const nuevaOrden = {
      id: Date.now(),
      fechaCreacion: serverTimestamp(),
      fecha: new Date().toLocaleDateString('es-CO'),
      tipoEntrega: tipoEntrega,
      costoEnvio: shippingCost,
      nombre: formData.nombre,
      apellido: formData.apellido,
      telefono: formData.telefono,
      correo: formData.correo,
      direccion: tipoEntrega === 'tienda' ? 'RECOGE EN TIENDA' : formData.direccion,
      // En Bogotá la localidad hace de barrio; en el envío nacional, la ciudad
      barrio: tipoEntrega === 'envio' ? formData.localidad : tipoEntrega === 'nacional' ? formData.ciudad : 'RECOGE EN TIENDA',
      ciudad: tipoEntrega === 'envio' ? 'Bogotá' : tipoEntrega === 'nacional' ? formData.ciudad : 'RECOGE EN TIENDA',
      ...(tipoEntrega === 'envio' ? { localidad: formData.localidad } : {}),
      ...(tipoEntrega === 'nacional' ? { envioPorTransportadora: true } : {}),
      quienrecibe: `${formData.nombre} ${formData.apellido}`.trim(),
      ...(descuento ? { descuentoCantidad: descuento } : {}),
      productos: cartItems.map(item => ({
        // id del inventario para descontar el producto exacto; los combos llevan sus productos
        ...(typeof item.id === 'string' && !item.id.startsWith('combo-') ? { inventarioId: item.inventarioId || item.id } : {}),
        ...(item.color ? { color: item.color } : {}),
        ...(item.tipo === 'combo' ? { tipo: 'combo', comboId: item.comboId, componentes: item.componentes || [], generos: ajustarGeneros(item.generos, item.quantity), ...(item.siempreDisponible ? { siempreDisponible: true } : {}) } : {}),
        name: (item.nombre || item.name || '').toUpperCase(),
        ...(item.codigo ? { codigo: item.codigo } : {}),
        quantity: item.quantity || 1,
        // Con 10 o más unidades se guarda el precio con el 5% de descuento
        ...(conDescuento(item) ? { price: precioConDescuento(item.price || 0), precioLista: item.price || 0, descuento: DESCUENTO_PORCENTAJE } : { price: item.price || 0 }),
      })),
      cantidadPartidas: totalItems,
      precio: totalPrice,
      estado: 'recibido',
      origen: tiendaDrop ? 'dropshipping' : 'web',
      estadoventa: 'venta',
      clienteUid: usuario?.uid || null,
      clienteFoto: perfil?.foto || '',
      ...(tiendaDrop ? { dropshipperUid: tiendaDrop.uid, dropshipper: tiendaDrop } : {}),
    };

    try {
      const { numero } = await crearPedidoNumerado(db, { runTransaction, doc, collection, addDoc }, nuevaOrden, { porAprobar: true });
      guardarClienteTienda(formData.telefono, {
        nombre: formData.nombre, apellido: formData.apellido, correo: formData.correo,
        direccion: tipoEntrega === 'tienda' ? null : { tipo: tipoEntrega, direccion: formData.direccion, ...(tipoEntrega === 'envio' ? { localidad: formData.localidad, ciudad: 'Bogotá' } : { ciudad: formData.ciudad }) },
      }, clienteGuardado?.direcciones || []);
      if (correosListos()) {
        // Factura al cliente (con las fotos de los productos) y aviso a la tienda
        const fotos = Object.fromEntries(cartItems.map((i) => [String(i.nombre || i.name || '').toUpperCase(), i.img || i.image || '']));
        await correosPedidoNuevo(
          { ...nuevaOrden, numero, productos: nuevaOrden.productos.map((l) => ({ ...l, imagen: fotos[l.name] || '' })) },
          { socio: tiendaDrop ? { nombre: tiendaDrop.duenoNombre || tiendaDrop.nombre, tienda: tiendaDrop.nombre, link: `${SITIO}/t/${tiendaDrop.slug}`, nota: 'Teléfono, correo y datos bancarios del dropshipper: en el panel, Socios › Dropshippers.' } : null },
        );
      } else {
        await enviarCorreoCliente({ ...nuevaOrden, numero });
      }
      vaciarCarrito();
      setFormData(initialFormData);
      setTelVerificado(false);
      setClienteGuardado(null);
      setTipoEntrega('envio');
      setSuccessAlert(true);
    } catch (error) {
      if (error instanceof ErrorAgotado) {
        // Otro cliente alcanzó a llevarse las unidades: se ajusta el carrito y se avisa
        const topes = Object.fromEntries(error.faltantes.map((f) => [f.color ? `${f.id}::${f.color}` : f.id, f.disponibles]));
        // Un combo alcanza para tantos como permita el producto que más le falte
        cartItems.filter((i) => i.tipo === 'combo' && !i.siempreDisponible).forEach((i) => {
          const limites = (i.componentes || []).filter((c) => c.id in topes).map((c) => Math.floor(topes[c.id] / (Number(c.cantidad) || 1)));
          if (limites.length) topes[i.id] = Math.min(...limites);
        });
        actualizarTopes(topes);
        setShowCheckoutForm(false);
        const lista = error.faltantes.map((f) => (f.disponibles ? `${f.nombre} (solo ${f.disponibles === 1 ? 'queda 1' : `quedan ${f.disponibles}`})` : `${f.nombre} (agotado)`)).join(', ');
        notificar.error(`Mientras comprabas se acabaron unidades: ${lista}. Ajusta tu carrito para continuar.`, { titulo: 'Producto agotado' });
        return;
      }
      console.error('Error al procesar el pedido:', error);
      notificar.error('No pudimos procesar tu pedido. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCloseSuccess = () => {
    setSuccessAlert(false);
    setShowCheckoutForm(false);
    setFormData(initialFormData);
    setIsCartOpen(false);
  };

  const navigate = useNavigate();
  // Ruta de la vista de detalle de un producto del carrito (los combos no tienen).
  const rutaDe = (item) => {
    if (String(item.id).startsWith('combo-')) return null;
    const id = item.inventarioId || item.id;
    const conColor = item.color ? `color=${encodeURIComponent(item.color)}` : '';
    if (item.tiendaDrop?.slug) return `/t/${item.tiendaDrop.slug}?p=${encodeURIComponent(id)}${conColor ? `&${conColor}` : ''}`;
    return `/producto/${id}${conColor ? `?${conColor}` : ''}`;
  };
  const verProducto = (item) => {
    const ruta = rutaDe(item);
    if (!ruta) return;
    handleClose();
    navigate(ruta);
  };

  function handleClose() {
    if (successAlert) return handleCloseSuccess();
    setShowCheckoutForm(false);
    setIsCartOpen(false);
  }

  return (
    <div className={`fixed inset-0 z-50 ${isCartOpen ? 'pointer-events-auto' : 'pointer-events-none'}`} aria-hidden={!isCartOpen}>
      {/* Fondo */}
      <div className={`absolute inset-0 bg-tinta-900/40 backdrop-blur-sm transition-opacity duration-300 ${isCartOpen ? 'opacity-100' : 'opacity-0'}`} onClick={handleClose} />

      {/* Panel: hoja inferior en teléfono, panel lateral en computadora */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Carrito de compras"
        className={`absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-5xl border-2 border-b-0 border-tinta bg-papel shadow-flotante transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] sm:inset-y-3 sm:left-auto sm:right-3 sm:max-h-none sm:w-[440px] sm:rounded-4xl sm:border-b-2 ${
          isCartOpen ? 'translate-y-0 sm:translate-x-0' : 'translate-y-full sm:translate-x-[110%] sm:translate-y-0'
        }`}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-tinta-100 sm:hidden" aria-hidden="true" />

        {/* Encabezado */}
        <header className="flex items-center gap-3 px-5 pb-3 pt-3 sm:pt-5">
          {showCheckoutForm && !successAlert ? (
            <button type="button" onClick={() => setShowCheckoutForm(false)} className="grid h-10 w-10 place-items-center rounded-xl border border-tinta-100 bg-white text-tinta transition hover:-translate-x-0.5" aria-label="Volver al carrito">
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <span className="grid h-10 w-10 place-items-center rounded-xl border-2 border-tinta bg-lavanda-200 text-tinta"><ShoppingBag className="h-5 w-5" /></span>
          )}
          <div className="flex-1 leading-tight">
            <h2 className="font-display text-xl font-semibold text-tinta">{successAlert ? '¡Pedido enviado!' : showCheckoutForm ? 'Tus datos' : 'Tu carrito'}</h2>
            <p className="text-xs text-tinta-300">{successAlert ? 'Gracias por tu compra' : showCheckoutForm ? 'Casi listo, solo un paso más' : `${totalItems} ${totalItems === 1 ? 'producto' : 'productos'}`}</p>
          </div>
          <button type="button" onClick={handleClose} className="grid h-10 w-10 place-items-center rounded-xl text-tinta-300 transition hover:bg-tinta-50 hover:text-tinta" aria-label="Cerrar carrito">
            <X className="h-5 w-5" />
          </button>
        </header>
        {cartItems.length > 0 || successAlert ? <Pasos paso={paso} /> : null}
        <div className="h-px bg-[repeating-linear-gradient(90deg,#E9E3F1_0_8px,transparent_8px_14px)]" />

        {/* Éxito */}
        {successAlert ? (
          <div className="flex flex-1 flex-col items-center overflow-y-auto px-6 py-10 text-center animate-zoom-in [&>*:first-child]:mt-auto [&>*:last-child]:mb-auto">
            <span className="grid h-20 w-20 place-items-center rounded-3xl border-2 border-tinta bg-menta-200 shadow-sticker animate-float"><PartyPopper className="h-9 w-9 text-tinta" /></span>
            <h3 className="mt-5 font-display text-2xl font-bold text-tinta">¡Pedido recibido! 🎉</h3>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-tinta-500">
              Te enviamos un correo con el detalle de tu pedido. Muy pronto te contactaremos por WhatsApp para coordinar la entrega. 💌
            </p>
            <PagosDelPedido />
            <button type="button" onClick={handleCloseSuccess} className="btn-primario mt-6 w-full max-w-xs py-3.5">Seguir comprando</button>
          </div>
        ) : !showCheckoutForm ? (
          <>
            <div className="scroll-suave flex-1 overflow-y-auto px-5 py-4">
              {cartItems.length === 0 ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                  <span className="grid h-20 w-20 rotate-[-6deg] place-items-center rounded-3xl border-2 border-dashed border-tinta-300 bg-white text-4xl">🛍️</span>
                  <p className="mt-4 font-display text-lg font-semibold text-tinta">Tu carrito está vacío</p>
                  <p className="text-sm text-tinta-300">¡Llénalo de cositas lindas!</p>
                  <button onClick={handleClose} className="btn-primario mt-5">Explorar productos</button>
                </div>
              ) : (
                <ul className="space-y-3">
                  {cartItems.map((item) => (
                    <li key={item.id} className={`flex gap-3 rounded-3xl border bg-white p-2.5 animate-fade-up ${sinStock(item) ? 'border-chicle-300 bg-chicle-50/40' : 'border-tinta-100'}`}>
                      <button type="button" onClick={() => verProducto(item)} disabled={!rutaDe(item)} className="shrink-0 rounded-2xl transition active:scale-95 disabled:cursor-default disabled:active:scale-100" aria-label={`Ver ${item.nombre || item.name}`}>
                        <img src={optimizarImg(item.img || item.image || IMAGEN_POR_DEFECTO, 160)} loading="lazy" alt={item.nombre || item.name} className="h-20 w-20 rounded-2xl bg-lavanda-50 object-cover" />
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <button type="button" onClick={() => verProducto(item)} disabled={!rutaDe(item)} className="text-left disabled:cursor-default">
                            <h4 className="line-clamp-2 text-sm font-bold leading-snug text-tinta hover:text-lavanda-700">{item.nombre || item.name}</h4>
                          </button>
                          <button type="button" onClick={() => deleteItem(item.id)} className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-tinta-300 transition hover:bg-chicle-50 hover:text-chicle-600" aria-label="Quitar del carrito">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="text-xs text-tinta-300">
                          {conDescuento(item) ? <><s>{formatearPrecio(item.price)}</s> <strong className="text-menta-600">{formatearPrecio(precioConDescuento(item.price))}</strong></> : formatearPrecio(item.price)} c/u
                        </p>
                        {conDescuento(item) && <p className="mt-0.5 w-fit rounded-full bg-menta-100 px-2 py-0.5 text-[11px] font-extrabold text-menta-600">🎉 −{DESCUENTO_PORCENTAJE}% por llevar {DESCUENTO_MINIMO} o más</p>}
                        {!tiendaDrop && item.tipo !== 'combo' && item.quantity >= 5 && item.quantity < DESCUENTO_MINIMO && (
                          <p className="mt-0.5 text-[11px] font-bold text-lavanda-600">✨ Lleva {DESCUENTO_MINIMO - item.quantity} más y ahorra {DESCUENTO_PORCENTAJE}%</p>
                        )}
                        {sinStock(item) && (
                          <p className="mt-0.5 text-xs font-bold text-chicle-600">
                            {item.maximo <= 0 ? '😿 Agotado: quítalo para continuar' : `Solo ${item.maximo === 1 ? 'queda 1' : `quedan ${item.maximo}`}: baja la cantidad`}
                          </p>
                        )}
                        {item.tipo === 'combo' && (
                          <div className="mt-1.5"><SelectorGenero generos={item.generos} cantidad={item.quantity} onCambiar={(g) => setGenerosCombo(item.id, g)} compacto resaltar={pedirGenero} /></div>
                        )}
                        <div className="mt-auto flex items-center justify-between pt-1.5">
                          <div className="flex items-center rounded-xl border border-tinta-100 bg-papel">
                            <button type="button" onClick={() => removeFromCart(item.id)} className="grid h-8 w-8 place-items-center text-tinta transition active:scale-90" aria-label="Menos"><Minus className="h-3.5 w-3.5" /></button>
                            <span className="w-6 text-center text-sm font-black text-tinta">{item.quantity}</span>
                            <button type="button" onClick={() => addToCart(item, { silencioso: true })} disabled={Number.isFinite(item.maximo) && item.quantity >= item.maximo} className="grid h-8 w-8 place-items-center text-tinta transition active:scale-90 disabled:opacity-30" aria-label="Más"><Plus className="h-3.5 w-3.5" /></button>
                          </div>
                          <span className="font-display text-base font-bold text-tinta">{formatearPrecio(item.price * item.quantity - descuentoDe(item))}</span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cartItems.length > 0 && (
              <footer className="space-y-3 border-t border-tinta-100 bg-white px-5 pb-6 pt-4 sm:rounded-b-4xl sm:pb-5">
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Método de entrega">
                  {[
                    { id: 'tienda', icono: Store },
                    { id: 'envio', icono: Truck },
                    { id: 'nacional', icono: Package },
                  ].map((op) => (
                    <button key={op.id} type="button" role="radio" aria-checked={tipoEntrega === op.id} onClick={() => setTipoEntrega(op.id)}
                      className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-1.5 py-2 text-center transition ${tipoEntrega === op.id ? 'border-tinta bg-lavanda-50 shadow-sticker-sm' : 'border-tinta-100 bg-white hover:border-tinta-300'}`}>
                      <span className={`grid h-8 w-8 place-items-center rounded-xl ${tipoEntrega === op.id ? 'bg-lavanda-300 text-tinta' : 'bg-tinta-50 text-tinta-300'}`}><op.icono className="h-4 w-4" /></span>
                      <span className="leading-tight">
                        <span className="block font-display text-[13px] font-semibold text-tinta">{ENTREGAS[op.id].corto}</span>
                        <span className="block text-[11px] text-tinta-300">{ENTREGAS[op.id].sub}</span>
                      </span>
                    </button>
                  ))}
                </div>
                {tipoEntrega === 'nacional' && (
                  <p className="rounded-2xl bg-cielo-50 px-3 py-2 text-xs text-tinta-500">📦 Enviamos a cualquier ciudad de Colombia. El valor del envío lo define la transportadora y se paga al recibir.</p>
                )}
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between text-tinta-500"><dt>Subtotal</dt><dd className="font-bold">{formatearPrecio(productsPrice)}</dd></div>
                  {descuento > 0 && <div className="flex justify-between font-bold text-menta-600"><dt>Descuento por cantidad ({DESCUENTO_PORCENTAJE}%)</dt><dd>−{formatearPrecio(descuento)}</dd></div>}
                  <div className="flex justify-between text-tinta-500"><dt>{entrega.titulo}</dt><dd className="font-bold">{shippingCost ? formatearPrecio(shippingCost) : tipoEntrega === 'nacional' ? 'Lo cobra la transportadora' : 'Gratis'}</dd></div>
                  <div className="flex items-end justify-between border-t border-dashed border-tinta-100 pt-2"><dt className="font-display font-semibold text-tinta">Total</dt><dd className="font-display text-2xl font-bold text-tinta">{formatearPrecio(totalPrice)}</dd></div>
                </dl>
                {tiendaDrop && <p className="text-center text-xs text-tinta-300">Compras en la tienda de <strong className="text-tinta">{tiendaDrop.nombre}</strong> · despacha Cosmos Cute 🪐</p>}
                <button type="button" onClick={continuarCompra} className="btn-primario w-full py-3.5 text-base">
                  Continuar <ArrowRight className="h-4 w-4" />
                </button>
              </footer>
            )}
          </>
        ) : (
          <form onSubmit={handleFinalizeOrder} className="flex min-h-0 flex-1 flex-col">
            <div className="scroll-suave flex-1 space-y-4 overflow-y-auto px-5 py-4 animate-fade-in">
              <div className="flex items-center gap-3 rounded-2xl bg-lavanda-50 p-3 text-sm">
                {tipoEntrega === 'envio' ? <Truck className="h-5 w-5 text-lavanda-500" /> : tipoEntrega === 'nacional' ? <Package className="h-5 w-5 text-lavanda-500" /> : <Store className="h-5 w-5 text-lavanda-500" />}
                <span className="flex-1 font-semibold text-tinta">{entrega.titulo} · {shippingCost ? `+${formatearPrecio(shippingCost)}` : entrega.sub}</span>
                <button type="button" onClick={() => setShowCheckoutForm(false)} className="text-xs font-bold text-lavanda-600 underline">Cambiar</button>
              </div>
              {pedirTelefono ? (
                <div className="space-y-3 animate-fade-in">
                  <Campo etiqueta="Tu celular / WhatsApp *" type="tel" name="telefono" required placeholder="Ej. 3001234567" value={formData.telefono} onChange={handleInputChange} autoComplete="tel" inputMode="tel" autoFocus />
                  <p className="text-xs text-tinta-300">Si ya nos compraste antes, llenamos tus datos automáticamente ✨</p>
                </div>
              ) : (
                <>
              {!perfil && (
                <div className={`flex items-center gap-2 rounded-2xl p-3 text-sm ${clienteGuardado ? 'bg-menta-50' : 'bg-papel'}`}>
                  <span className="flex-1 text-tinta">{clienteGuardado ? <>👋 <strong>¡Hola de nuevo, {String(clienteGuardado.nombre || '').split(' ')[0]}!</strong> Llenamos tus datos.</> : <>📱 <strong>{formData.telefono}</strong> · completa tus datos</>}</span>
                  <button type="button" onClick={() => { setTelVerificado(false); setClienteGuardado(null); }} className="shrink-0 text-xs font-bold text-lavanda-600 underline">Cambiar número</button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="Nombre *" name="nombre" required placeholder="Ej. Laura" value={formData.nombre} onChange={handleInputChange} autoComplete="given-name" />
                <Campo etiqueta="Apellido" name="apellido" placeholder="Ej. Pérez" value={formData.apellido} onChange={handleInputChange} autoComplete="family-name" />
              </div>
              {perfil && <Campo etiqueta="Teléfono / WhatsApp *" type="tel" name="telefono" required placeholder="Ej. 3001234567" value={formData.telefono} onChange={handleInputChange} autoComplete="tel" inputMode="tel" />}
              <Campo etiqueta="Correo electrónico *" type="email" name="correo" required placeholder="tucorreo@gmail.com" value={formData.correo} onChange={handleInputChange} autoComplete="email" />
              {tipoEntrega !== 'tienda' && !perfil && direccionesGuardadas.length > 0 && (
                <div>
                  <span className="etiqueta">¿Te lo enviamos a la misma dirección?</span>
                  <div className="space-y-2" role="radiogroup">
                    {direccionesGuardadas.map((d, i) => (
                      <button key={i} type="button" role="radio" aria-checked={dirElegida === i} onClick={() => usarDireccion(d, i)}
                        className={`w-full rounded-2xl border-2 p-2.5 text-left transition ${dirElegida === i ? 'border-tinta bg-lavanda-50 shadow-sticker-sm' : 'border-tinta-100 bg-white'}`}>
                        <span className="block text-sm font-bold text-tinta">📍 {d.direccion}</span>
                        <span className="text-xs text-tinta-500">{d.localidad ? `${d.localidad}, Bogotá` : d.ciudad}</span>
                      </button>
                    ))}
                    <button type="button" role="radio" aria-checked={dirElegida === 'nueva'} onClick={() => usarDireccion(null, 'nueva')}
                      className={`w-full rounded-2xl border-2 border-dashed p-2.5 text-left text-sm font-bold transition ${dirElegida === 'nueva' ? 'border-tinta bg-lavanda-50 text-tinta' : 'border-tinta-100 text-lavanda-600'}`}>
                      ➕ Enviar a una dirección nueva
                    </button>
                  </div>
                </div>
              )}
              {tipoEntrega !== 'tienda' ? (
                (perfil || dirElegida === 'nueva' || !direccionesGuardadas.length) && <>
                  {(perfil?.direcciones || []).length > 1 && (
                    <div>
                      <span className="etiqueta">¿A cuál dirección lo enviamos?</span>
                      <div className="grid grid-cols-2 gap-2" role="radiogroup">
                        {perfil.direcciones.map((d, i) => (
                          <button key={i} type="button" role="radio" aria-checked={direccionIndice === i} onClick={() => llenarDesdePerfil(perfil, i)}
                            className={`rounded-2xl border-2 p-2.5 text-left transition ${direccionIndice === i ? 'border-tinta bg-lavanda-50 shadow-sticker-sm' : 'border-tinta-100 bg-white'}`}>
                            <span className="block font-display text-sm font-semibold text-tinta">📍 {d.alias || `Dirección ${i + 1}`}</span>
                            <span className="line-clamp-2 text-xs text-tinta-500">{d.direccion}, {d.barrio}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <CampoDireccion etiqueta="Dirección exacta *" name="direccion" required placeholder="Ej. Calle 23 #23-09" value={formData.direccion} onChange={handleInputChange}
                    ciudad={tipoEntrega === 'envio' ? 'Bogotá' : formData.ciudad}
                    onElegir={(d) => setFormData((f) => ({ ...f, direccion: d.direccion, ...(tipoEntrega === 'nacional' && d.ciudad ? { ciudad: d.ciudad } : {}) }))} />
                  {tipoEntrega === 'envio' ? (
                    <label className="block">
                      <span className="etiqueta">Localidad <span className="normal-case text-tinta-300">(opcional)</span></span>
                      <select name="localidad" value={formData.localidad} onChange={handleInputChange} className="campo">
                        <option value="">Elige tu localidad (opcional)</option>
                        {LOCALIDADES_BOGOTA.map((l) => <option key={l} value={l.toUpperCase()}>{l}</option>)}
                      </select>
                      <span className="mt-1 block text-[11px] text-tinta-400">¿No estás en Bogotá? Elige <button type="button" onClick={() => setTipoEntrega('nacional')} className="font-bold text-lavanda-600 underline">Envío nacional</button>.</span>
                    </label>
                  ) : (
                    <Campo etiqueta="Ciudad *" name="ciudad" required placeholder="Ej. Medellín" value={formData.ciudad} onChange={handleInputChange} autoComplete="address-level2" />
                  )}
                  <p className="rounded-2xl border border-dashed border-lavanda-300 bg-lavanda-50 p-3 text-xs text-tinta-700">
                    {tipoEntrega === 'envio'
                      ? <>🛵 <strong>Domicilio contra entrega en Bogotá:</strong> pagas cuando recibes tu pedido.</>
                      : <>📦 <strong>Envío nacional:</strong> lo despachamos por transportadora; el valor del envío lo define la transportadora y se paga al recibir.</>}
                  </p>
                </>
              ) : (
                <p className="rounded-2xl border border-dashed border-menta-300 bg-menta-50 p-3 text-sm text-tinta-700">
                  📍 <strong>Recogida en tienda:</strong> te avisaremos cuando tu pedido esté listo para retirar.
                </p>
              )}
                </>
              )}
            </div>
            <footer className="space-y-2 border-t border-tinta-100 bg-white px-5 pb-6 pt-4 sm:rounded-b-4xl sm:pb-5">
              <div className="flex items-end justify-between"><span className="font-display font-semibold text-tinta">Total a pagar</span><span className="font-display text-2xl font-bold text-tinta">{formatearPrecio(totalPrice)}</span></div>
              {pedirTelefono ? (
                <button type="button" onClick={buscarTelefono} disabled={buscandoTel} className="btn-primario w-full py-3.5 text-base">
                  {buscandoTel ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> Buscando tus datos…</> : <>Continuar <ArrowRight className="h-4 w-4" /></>}
                </button>
              ) : (
              <button type="submit" disabled={isLoading} className="btn-primario w-full py-3.5 text-base">
                {isLoading ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> Enviando pedido…</> : <><Lock className="h-4 w-4" /> Finalizar pedido</>}
              </button>
              )}
            </footer>
          </form>
        )}
      </aside>
    </div>
  );
}

import { useState, useEffect } from 'react';
import CampoDireccion from './ui/CampoDireccion';
import emailjs from '@emailjs/browser';
import { correosListos, correosPedidoNuevo } from '../lib/correos';
import { collection, addDoc, doc, runTransaction } from 'firebase/firestore/lite';
import { crearPedidoNumerado } from '../lib/numeroPedido';
import { db } from '../firebaseTienda';
import { useSesionCliente } from './cliente/SesionCliente';
import { direccionElegida } from '../lib/clientes';
import { X, Rocket, Minus, Plus, PartyPopper, AlertCircle } from 'lucide-react';

const ModalPedido = ({ isOpen, onClose, onConfirm }) => {
  const [cantidad, setCantidad] = useState(1);
  const [formData, setFormData] = useState({
    nombreApellido: '',
    email: '',
    direccion: '',
    barrio: '',
    ciudad: '',
    categoria: '',
    quienRecibe: '',
    whatsapp: ''
  });
  const [errorValidacion, setErrorValidacion] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  // Si es una socia con sesión se llenan sus datos; cualquiera puede comprar sin cuenta
  const { usuario, perfil } = useSesionCliente();
  useEffect(() => {
    if (!isOpen || !perfil) return;
    const d = direccionElegida(perfil) || {};
    setFormData((f) => ({
      ...f,
      nombreApellido: `${perfil.nombre} ${perfil.apellido}`.trim(),
      email: perfil.correo || '',
      whatsapp: perfil.telefono || '',
      direccion: d.direccion || '',
      barrio: d.barrio || '',
      ciudad: d.ciudad || '',
    }));
  }, [isOpen, perfil]);

  useEffect(() => {
    if (isOpen) {
      setCantidad(1);
      setFormData({
        nombreApellido: '',
        email: '',
        direccion: '',
        barrio: '',
        ciudad: '',
        categoria: '',
        quienRecibe: '',
        whatsapp: ''
      });
      setErrorValidacion('');
      setLoading(false);
      setShowSuccessAlert(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    let processedValue = value;

    if (name === 'whatsapp') {
      processedValue = value.replace(/\D/g, '').slice(0, 10);
    } else if (name === 'email') {
      processedValue = value;
    } else {
      processedValue = value.toUpperCase();
    }

    setFormData(prev => ({ ...prev, [name]: processedValue }));
    if (errorValidacion) setErrorValidacion('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !cantidad ||
      !formData.nombreApellido.trim() ||
      !formData.email.trim() ||
      !formData.direccion.trim() ||
      !formData.barrio.trim() ||
      !formData.ciudad.trim() ||
      !formData.categoria.trim() ||
      !formData.quienRecibe.trim() ||
      !formData.whatsapp.trim()
    ) {
      setErrorValidacion('Por favor, completa todos los campos del formulario, incluyendo la categoría.');
      return;
    }

    setErrorValidacion('');
    setLoading(true);

    const precioUnitario = cantidad >= 2 ? 65000 : 68000;
    const precioTotal = cantidad * precioUnitario;
    const detallePartidas = `- ${cantidad}x Partida(s) de Bingo Galáctico [Categoría: ${formData.categoria}] ($${precioUnitario.toLocaleString()} c/u) = $${precioTotal.toLocaleString()} COP`;

    const orderId = Math.floor(100000 + Math.random() * 900000);
    const fechaActual = new Date().toLocaleDateString('es-CO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const templateParams = {
      order_id: orderId,
      nombre: formData.nombreApellido.split(' ')[0] || '',
      apellido: formData.nombreApellido.split(' ').slice(1).join(' ') || '',
      cantidad: cantidad,
      cantidadPartidas: cantidad,
      customer_name: formData.nombreApellido,
      customer_email: formData.email,
      customer_phone: formData.whatsapp,
      telefono: formData.whatsapp,
      direccion: formData.direccion,
      barrio: formData.barrio,
      ciudad: formData.ciudad,
      categoria: formData.categoria,
      quienrecibe: formData.quienRecibe,
      productos: "BINGO GALACTICO",
      fecha: fechaActual,
      customer_address: `${formData.direccion}, Barrio: ${formData.barrio}, Ciudad: ${formData.ciudad}`,
      customer_notes: `Categoría: ${formData.categoria} | Quién recibe: ${formData.quienRecibe}`,
      cart_items: detallePartidas,
      cart_total: `${precioTotal.toLocaleString()} COP`
    };

    try {
      const SERVICE_ID = "service_lmc7ztk";
      const TEMPLATE_INTERNO = "template_tgxm0cp"; 
      const TEMPLATE_CLIENTE = "template_w2hvo5m"; 
      const PUBLIC_KEY = "gJ7hwekEH8jm6KLye";


      const partesNombre = formData.nombreApellido.trim().split(' ');
      const nombre = partesNombre[0] || '';
      const apellido = partesNombre.slice(1).join(' ') || '';

      const { numero } = await crearPedidoNumerado(db, { runTransaction, doc, collection, addDoc }, {
        id: orderId,
        nombre: nombre,
        apellido: apellido,
        correo: formData.email,
        direccion: formData.direccion,
        barrio: formData.barrio,
        ciudad: formData.ciudad,
        categoria: formData.categoria,
        quienrecibe: formData.quienRecibe,
        telefono: formData.whatsapp,
        cantidadPartidas: cantidad,
        precio: precioTotal,
        estado: "recibido",
        productos: ["BINGO GALACTICO"],
        fechaCreacion: new Date(),
        clienteUid: usuario?.uid || null,
        clienteFoto: perfil?.foto || '',
      });
      templateParams.order_id = numero || orderId;
      templateParams.numero_pedido = numero;
      if (correosListos()) {
        await correosPedidoNuevo({
          numero, nombre, apellido, correo: formData.email, telefono: formData.whatsapp,
          direccion: formData.direccion, barrio: formData.barrio, ciudad: formData.ciudad, tipoEntrega: 'envio',
          nota: `Categoría del bingo: ${formData.categoria} · Recibe: ${formData.quienRecibe}`,
          estadoventa: 'bingo', precio: precioTotal, costoEnvio: 0,
          productos: [{ name: 'PARTIDA DE BINGO GALÁCTICO', quantity: cantidad, price: precioUnitario }],
        });
      } else {
        await emailjs.send(SERVICE_ID, TEMPLATE_INTERNO, templateParams, PUBLIC_KEY);
        await emailjs.send(SERVICE_ID, TEMPLATE_CLIENTE, templateParams, PUBLIC_KEY);
      }

      if (onConfirm) {
        onConfirm({ ...formData, cantidad, precioTotal });
      }

      setShowSuccessAlert(true);
    } catch (error) {
      console.error("Error al procesar el pedido:", error);
      setErrorValidacion('Hubo un error al enviar el pedido. Por favor intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handleFinalizarExito = () => {
    setShowSuccessAlert(false);
    onClose();
  };

  const precioUnitario = cantidad >= 2 ? 65000 : 68000;
  const total = (Number(cantidad) || 0) * precioUnitario;
  const campo = (etiqueta, name, props = {}) => (
    <label className={`block ${props.full ? 'sm:col-span-2' : ''}`}>
      <span className="etiqueta">{etiqueta}</span>
      <input name={name} value={formData[name]} onChange={handleChange} className="campo" {...props} full={undefined} />
    </label>
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-tinta-900/50 backdrop-blur-sm animate-fade-in sm:items-center sm:p-4" onClick={() => !loading && onClose()}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Comprar partida de Bingo Galáctico"
        className="relative flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-5xl border-2 border-b-0 border-tinta bg-papel shadow-flotante animate-slide-up sm:rounded-5xl sm:border-b-2 sm:animate-zoom-in">

        {/* ÉXITO */}
        {showSuccessAlert ? (
          <div className="flex flex-col items-center px-6 py-12 text-center animate-zoom-in">
            <span className="grid h-20 w-20 place-items-center rounded-3xl border-2 border-tinta bg-menta-200 shadow-sticker animate-float"><PartyPopper className="h-9 w-9 text-tinta" /></span>
            <h3 className="mt-5 font-display text-2xl font-bold text-tinta">¡Partida reservada! 🪐</h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-tinta-500">
              Te enviamos un correo con la confirmación. Muy pronto te escribiremos por WhatsApp para coordinar el pago. ¡Nos vemos en el bingo! ✨
            </p>
            <button type="button" onClick={handleFinalizarExito} className="btn-primario mt-6 w-full max-w-xs py-3.5">¡Genial!</button>
          </div>
        ) : (
          <>
            {/* Cabecera */}
            <div className="relative overflow-hidden bg-tinta px-6 pb-6 pt-7 text-white">
              <div className="bg-puntos absolute inset-0 opacity-25 [filter:invert(1)]" aria-hidden="true" />
              <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lavanda-500/40 blur-2xl" aria-hidden="true" />
              <button type="button" onClick={onClose} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-white transition hover:bg-white/20" aria-label="Cerrar">
                <X className="h-5 w-5" />
              </button>
              <div className="relative">
                <span className="chip bg-white/10 text-limon-200 ring-1 ring-white/20"><Rocket className="h-3 w-3" /> Bingo galáctico</span>
                <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Compra tu partida 🎟️</h2>
                <p className="mt-1 text-sm text-white/75">
                  1 partida <b className="text-limon-200">$68.000</b> · 2 o más <b className="text-limon-200">$65.000 c/u</b>
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="scroll-suave flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {errorValidacion && (
                  <p className="flex items-start gap-2 rounded-2xl border border-chicle-200 bg-chicle-50 p-3 text-sm font-semibold text-chicle-700 animate-shake" role="alert">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {errorValidacion}
                  </p>
                )}

                <div className="flex items-center justify-between gap-4 rounded-3xl border-2 border-tinta bg-white p-3 shadow-sticker-sm">
                  <div>
                    <span className="etiqueta mb-0">¿Cuántas partidas?</span>
                    <span className="text-xs text-tinta-300">Máximo 10 por pedido</span>
                  </div>
                  <div className="flex items-center gap-1 rounded-2xl bg-papel p-1">
                    <button type="button" onClick={() => setCantidad((c) => Math.max(1, (Number(c) || 1) - 1))} className="grid h-10 w-10 place-items-center rounded-xl text-tinta transition hover:bg-white active:scale-90" aria-label="Menos"><Minus className="h-4 w-4" /></button>
                    <span className="w-8 text-center font-display text-2xl font-bold text-tinta" aria-live="polite">{cantidad || 1}</span>
                    <button type="button" onClick={() => setCantidad((c) => Math.min(10, (Number(c) || 0) + 1))} className="grid h-10 w-10 place-items-center rounded-xl text-tinta transition hover:bg-white active:scale-90" aria-label="Más"><Plus className="h-4 w-4" /></button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {campo('Nombre y apellido *', 'nombreApellido', { placeholder: 'Ej. Laura Pérez', autoComplete: 'name', full: true })}
                  {campo('Correo (para confirmación) *', 'email', { type: 'email', placeholder: 'tucorreo@gmail.com', autoComplete: 'email' })}
                  {campo('WhatsApp *', 'whatsapp', { type: 'tel', inputMode: 'numeric', placeholder: '3001234567', autoComplete: 'tel' })}
                  <CampoDireccion className="sm:col-span-2" mayusculas={false} etiqueta="Dirección de entrega *" name="direccion" placeholder="Ej. Calle 23 #23-09" value={formData.direccion} onChange={handleChange} ciudad={formData.ciudad} onElegir={(d) => setFormData((f) => ({ ...f, direccion: d.direccion, barrio: d.barrio || f.barrio, ciudad: d.ciudad || f.ciudad }))} />
                  {campo('Barrio *', 'barrio', { placeholder: 'Ej. Rosales' })}
                  {campo('Ciudad *', 'ciudad', { placeholder: 'Ej. Cúcuta' })}
                  <div>
                    <span className="etiqueta">Categoría 🧸 *</span>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup">
                      {[['NIÑO', '👦'], ['NIÑA', '👧']].map(([valor, emoji]) => (
                        <button key={valor} type="button" role="radio" aria-checked={formData.categoria === valor}
                          onClick={() => { setFormData((prev) => ({ ...prev, categoria: valor })); if (errorValidacion) setErrorValidacion(''); }}
                          className={`rounded-2xl border-2 py-2.5 font-display text-sm font-semibold transition ${formData.categoria === valor ? 'border-tinta bg-lavanda-100 text-tinta shadow-sticker-sm' : 'border-tinta-100 bg-white text-tinta-500 hover:border-tinta-300'}`}>
                          {emoji} {valor === 'NIÑO' ? 'Niño' : 'Niña'}
                        </button>
                      ))}
                    </div>
                  </div>
                  {campo('¿Quién recibe? *', 'quienRecibe', { placeholder: 'Ej. Mamá / titular' })}
                </div>
              </div>

              <div className="flex items-center gap-4 border-t border-tinta-100 bg-white px-6 pb-6 pt-4 sm:pb-5">
                <div className="leading-tight">
                  <span className="text-xs text-tinta-300">Total</span>
                  <p className="font-display text-2xl font-bold text-tinta">${total.toLocaleString('es-CO')}</p>
                </div>
                <button type="submit" disabled={loading} className="btn-primario flex-1 py-3.5 text-base">
                  {loading ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> Procesando…</> : <><Rocket className="h-4 w-4" /> Reservar partida</>}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default ModalPedido;

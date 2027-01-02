// Correos de la plataforma con EmailJS.
// Todos los avisos usan UNA sola plantilla de EmailJS: la plantilla solo pone el destinatario,
// el asunto y el contenido ({{{contenido}}}); el diseño de cada correo se arma aquí.
import emailjs from '@emailjs/browser';
import { textoGeneros } from './generoCombo';
import { LOGO_URL } from '../components/ui/Logo';

// ───────── Configuración de EmailJS (no son datos secretos: viajan en la página) ─────────
const SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE || 'service_qkvvba6';
const PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY || 'kPMeA1fNIYKxqISZB';
/** Plantilla general (Para: {{to_email}} · Asunto: {{asunto}} · Contenido: {{{contenido}}}). */
const TEMPLATE_GENERAL = import.meta.env.VITE_EMAILJS_TEMPLATE || 'template_zw4j7lg';
/** Correo de la tienda, donde llegan los avisos internos. */
export const CORREO_TIENDA = import.meta.env.VITE_CORREO_TIENDA || 'cosmoscute.info@gmail.com';
/** Plantilla anterior del pedido de la tienda: se usa solo mientras no exista la general. */
const TEMPLATE_PEDIDO_ANTERIOR = 'template_zw4j7lg';

export const SITIO = 'https://www.cosmoscute.com';
export const correosListos = () => Boolean(TEMPLATE_GENERAL);

const COLOR = { lila: '#8b5cf6', lilaSuave: '#f3eefe', tinta: '#3b2f4a', gris: '#8a7f99', linea: '#ece6f5', menta: '#10b981', mentaSuave: '#e7f8f1', rosa: '#ec4899', durazno: '#f59e0b', duraznoSuave: '#fff5e6' };

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const pesosCorreo = (v) => `$${Math.round(Number(v) || 0).toLocaleString('es-CO')}`;
const miniatura = (url) => (url && /res\.cloudinary\.com/.test(url) ? url.replace('/upload/', '/upload/w_120,h_120,c_fill,f_jpg,q_auto/') : url);

/** Envía un correo con la plantilla general. Nunca lanza error: un correo que falla no frena el pedido. */
export async function enviarCorreo({ para, asunto, html, responderA = '' }) {
  if (!para || !TEMPLATE_GENERAL) return false;
  try {
    await emailjs.send(SERVICE_ID, TEMPLATE_GENERAL, {
      to_email: para,
      asunto,
      contenido: html,
      reply_to: responderA || CORREO_TIENDA || para,
    }, { publicKey: PUBLIC_KEY });
    return true;
  } catch (e) {
    console.error('No se pudo enviar el correo:', asunto, e?.text || e);
    return false;
  }
}

/** Aviso a la tienda. */
export const avisarTienda = (asunto, html, responderA) => enviarCorreo({ para: CORREO_TIENDA, asunto, html, responderA });

// ───────── Diseño base ─────────
export function marco({ titulo, saludo = '', cuerpo, preencabezado = '' }) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f6f2fc;font-family:Arial,Helvetica,sans-serif;color:${COLOR.tinta};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preencabezado || titulo)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f2fc;padding:24px 10px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;overflow:hidden;border:2px solid ${COLOR.linea};">
<tr><td align="center" style="background:linear-gradient(135deg,#c4b5fd,#f9a8d4);background-color:#c4b5fd;padding:22px 20px 18px;">
<img src="${LOGO_URL}" width="84" height="84" alt="Cosmos Cute" style="display:block;border-radius:50%;background:#fff;border:3px solid #fff;">
<p style="margin:10px 0 0;font-size:20px;font-weight:bold;color:${COLOR.tinta};">${esc(titulo)}</p>
</td></tr>
<tr><td style="padding:22px 22px 8px;font-size:15px;line-height:1.55;">
${saludo ? `<p style="margin:0 0 12px;">${saludo}</p>` : ''}
${cuerpo}
</td></tr>
<tr><td align="center" style="padding:16px 22px 22px;font-size:12px;color:${COLOR.gris};border-top:1px dashed ${COLOR.linea};">
🪐 <a href="${SITIO}" style="color:${COLOR.lila};font-weight:bold;text-decoration:none;">cosmoscute.com</a> · Cosas cute para tu día a día ✨
</td></tr>
</table></td></tr></table></body></html>`;
}

export const caja = (contenido, fondo = COLOR.lilaSuave, borde = COLOR.linea) =>
  `<div style="background:${fondo};border:1px solid ${borde};border-radius:16px;padding:12px 14px;margin:12px 0;">${contenido}</div>`;
export const boton = (texto, url, color = COLOR.lila) =>
  `<a href="${esc(url)}" style="display:inline-block;background:${color};color:#ffffff;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:999px;margin:4px;">${texto}</a>`;
const filaDato = (etiqueta, valor) => (valor ? `<tr><td style="padding:3px 8px 3px 0;color:${COLOR.gris};font-size:13px;white-space:nowrap;vertical-align:top;">${esc(etiqueta)}</td><td style="padding:3px 0;font-size:13px;font-weight:bold;">${esc(valor)}</td></tr>` : '');
export const tablaDatos = (pares) => `<table role="presentation" cellpadding="0" cellspacing="0">${pares.map(([e, v]) => filaDato(e, v)).join('')}</table>`;

// ───────── Pedidos ─────────
const lineasDe = (pedido) => (pedido.productos || []).map((it) => (typeof it === 'object'
  ? { nombre: `${it.name || it.nombre || 'Producto'}${it.tipo === 'combo' && textoGeneros(it.generos) ? ` (${textoGeneros(it.generos)})` : ''}`, cantidad: Number(it.quantity || it.cantidad) || 1, precio: Number(it.price ?? it.precio) || 0, imagen: it.imagen || '', combo: it.tipo === 'combo' ? (it.componentes || []) : null }
  : { nombre: String(it), cantidad: 1, precio: 0, imagen: '' }));

export function textoEntregaCorreo(p) {
  if (p.tipoEntrega === 'tienda' || p.direccion === 'RECOGE EN TIENDA') return 'Recoger en tienda';
  if (p.tipoEntrega === 'nacional') return `Envío nacional por transportadora · ${p.direccion}, ${p.ciudad}`;
  return `Domicilio · ${p.direccion}${p.localidad ? `, localidad ${p.localidad}` : p.barrio ? `, ${p.barrio}` : ''}${p.ciudad ? ` (${p.ciudad})` : ''}`;
}

/** Factura: productos, cantidades, subtotal, envío y total. */
export function facturaHtml(pedido) {
  const lineas = lineasDe(pedido);
  const subtotal = lineas.reduce((s, l) => s + l.precio * l.cantidad, 0);
  const envio = Number(pedido.costoEnvio) || 0;
  const filas = lineas.map((l) => `<tr>
<td style="padding:8px 0;border-bottom:1px solid ${COLOR.linea};width:52px;vertical-align:top;">${l.imagen ? `<img src="${esc(miniatura(l.imagen))}" width="44" height="44" alt="" style="border-radius:10px;display:block;">` : `<div style="width:44px;height:44px;border-radius:10px;background:${COLOR.lilaSuave};text-align:center;line-height:44px;">🎀</div>`}</td>
<td style="padding:8px 6px;border-bottom:1px solid ${COLOR.linea};font-size:13px;vertical-align:top;"><strong>${esc(l.nombre)}</strong><br><span style="color:${COLOR.gris};">${l.cantidad} × ${pesosCorreo(l.precio)}</span>${l.combo?.length ? `<br><span style="color:${COLOR.gris};font-size:12px;">Incluye: ${esc(l.combo.map((c) => `${c.cantidad || 1}× ${c.nombre || ''}`).join(', '))}</span>` : ''}</td>
<td align="right" style="padding:8px 0;border-bottom:1px solid ${COLOR.linea};font-size:13px;font-weight:bold;vertical-align:top;white-space:nowrap;">${pesosCorreo(l.precio * l.cantidad)}</td></tr>`).join('');
  const envioTexto = pedido.tipoEntrega === 'nacional' ? 'Lo cobra la transportadora' : envio ? pesosCorreo(envio) : 'Gratis';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0;">${filas}
<tr><td></td><td style="padding:8px 6px 2px;font-size:13px;color:${COLOR.gris};">Subtotal</td><td align="right" style="padding:8px 0 2px;font-size:13px;">${pesosCorreo(subtotal)}</td></tr>
<tr><td></td><td style="padding:2px 6px;font-size:13px;color:${COLOR.gris};">Envío</td><td align="right" style="padding:2px 0;font-size:13px;">${envioTexto}</td></tr>
<tr><td></td><td style="padding:8px 6px;font-size:16px;font-weight:bold;border-top:2px dashed ${COLOR.linea};">Total</td><td align="right" style="padding:8px 0;font-size:18px;font-weight:bold;color:${COLOR.lila};border-top:2px dashed ${COLOR.linea};">${pesosCorreo(pedido.precio)}</td></tr>
</table>`;
}

const datosCliente = (p) => tablaDatos([
  ['Nombre', `${p.nombre || ''} ${p.apellido || ''}`.trim()],
  ['Teléfono', p.telefono],
  ['Correo', p.correo],
  ['Entrega', textoEntregaCorreo(p)],
  ['Indicaciones', p.indicaciones],
  ['Nota', p.nota],
]);

const ORIGEN = {
  web: ['🌐 Tienda web', COLOR.lilaSuave],
  dropshipping: ['🚀 Dropshipping', COLOR.mentaSuave],
  mayorista: ['📦 Mayorista', COLOR.duraznoSuave],
  interno: ['🪐 Pedido interno', COLOR.lilaSuave],
  bingo: ['🎮 Bingo Galáctico', COLOR.lilaSuave],
};

/** Al crear un pedido: factura para el cliente y aviso para la tienda. `socio` = datos del mayorista o dropshipper. */
export async function correosPedidoNuevo(pedido, { socio = null, aviso = true } = {}) {
  const numero = pedido.numero || '';
  const nombre = esc(pedido.nombre || '');
  const pago = pedido.tipoEntrega === 'envio' ? 'Pagas cuando recibes tu pedido (contra entrega).'
    : pedido.tipoEntrega === 'nacional' ? 'Te escribimos por WhatsApp para coordinar el pago. El envío lo cobra la transportadora al recibir.'
      : 'Te escribimos por WhatsApp para coordinar el pago y la entrega.';
  const cliente = enviarCorreo({
    para: pedido.correo,
    asunto: `¡Recibimos tu pedido ${numero}! 🛍️ Cosmos Cute`,
    html: marco({
      titulo: `¡Gracias por tu pedido${nombre ? `, ${nombre}` : ''}!`,
      preencabezado: `Tu pedido ${numero} está confirmado`,
      saludo: `Ya tenemos tu pedido <strong style="color:${COLOR.lila};">${esc(numero)}</strong> y empezamos a prepararlo con mucho amor 💜`,
      cuerpo: `${facturaHtml(pedido)}${caja(`<p style="margin:0 0 6px;font-weight:bold;">🚚 Entrega</p><p style="margin:0;font-size:14px;">${esc(textoEntregaCorreo(pedido))}</p><p style="margin:8px 0 0;font-size:13px;color:${COLOR.gris};">${pago}</p>`)}
<p style="margin:12px 0 0;font-size:13px;color:${COLOR.gris};">Te avisaremos por correo cuando tu pedido salga. Si tienes dudas, responde este correo.</p>`,
    }),
  });
  if (!aviso) return cliente;
  const origen = pedido.origen === 'mayorista' || pedido.origen === 'dropshipping' || pedido.origen === 'interno' ? pedido.origen : (pedido.estadoventa === 'bingo' || (pedido.productos || []).includes('BINGO GALACTICO')) ? 'bingo' : 'web';
  const [rotulo, fondo] = ORIGEN[origen];
  const bloqueSocio = socio ? caja(`<p style="margin:0 0 6px;font-weight:bold;">${origen === 'mayorista' ? '📦 Datos del mayorista' : '🚀 Datos del dropshipper'}</p>${tablaDatos([
    ['Nombre', socio.nombre],
    ['Tienda', socio.tienda],
    ['Link', socio.link],
    ['Teléfono', socio.telefono],
    ['Correo', socio.correo],
    ['Documento', socio.documento],
    ['Ciudad', socio.ciudad],
  ])}${socio.nota ? `<p style="margin:8px 0 0;font-size:12px;color:${COLOR.gris};">${esc(socio.nota)}</p>` : ''}`, fondo) : '';
  const tienda = avisarTienda(
    `🛍️ Nuevo pedido ${numero} · ${rotulo.replace(/^\S+\s/, '')}${socio?.nombre ? ` · ${socio.nombre}` : ''} · ${pesosCorreo(pedido.precio)}`,
    marco({
      titulo: `Nuevo pedido ${numero}`,
      cuerpo: `<p style="margin:0 0 8px;"><span style="display:inline-block;background:${fondo};border:1px solid ${COLOR.linea};border-radius:999px;padding:4px 12px;font-weight:bold;font-size:13px;">${rotulo}</span></p>
${bloqueSocio}${caja(`<p style="margin:0 0 6px;font-weight:bold;">👤 Cliente</p>${datosCliente(pedido)}`, '#ffffff')}
${facturaHtml(pedido)}<p style="text-align:center;margin:14px 0 0;">${boton('Abrir el panel de pedidos', `${SITIO}/admin`)}</p>`,
    }),
    pedido.correo,
  );
  return Promise.all([cliente, tienda]);
}

/** Respaldo: mientras no exista la plantilla general, la factura del cliente sale con la plantilla anterior. */
export async function correoPedidoAnterior(templateParams) {
  try { await emailjs.send(SERVICE_ID, TEMPLATE_PEDIDO_ANTERIOR, templateParams, { publicKey: PUBLIC_KEY }); } catch (e) { console.error('EmailJS:', e?.text || e); }
}

/** Pedido enviado. En envíos nacionales lleva la foto de la guía. */
export function correoPedidoEnviado(pedido, { guiaUrl = '', numeroGuia = '', transportadora = '' } = {}) {
  const numero = esc(pedido.numero || '');
  let cuerpo;
  let asunto;
  if (pedido.tipoEntrega === 'nacional') {
    asunto = `📦 Tu pedido ${pedido.numero || ''} ya va en camino`;
    cuerpo = `<p style="margin:0 0 10px;">Tu pedido <strong>${numero}</strong> ya salió por transportadora hacia <strong>${esc(pedido.ciudad || '')}</strong>.</p>
${caja(tablaDatos([['Transportadora', transportadora], ['N.º de guía', numeroGuia], ['Destino', `${pedido.direccion || ''}, ${pedido.ciudad || ''}`]]))}
${guiaUrl ? `<p style="margin:12px 0 6px;font-weight:bold;">🧾 Foto de tu guía</p><a href="${esc(guiaUrl)}"><img src="${esc(guiaUrl)}" alt="Guía de envío" width="100%" style="max-width:100%;border-radius:14px;border:1px solid ${COLOR.linea};display:block;"></a>
<p style="margin:6px 0 0;font-size:12px;color:${COLOR.gris};">Toca la imagen para verla en grande. Con el número de guía puedes rastrear tu paquete en la página de la transportadora.</p>` : ''}
<p style="margin:12px 0 0;font-size:13px;color:${COLOR.gris};">Recuerda: el valor del envío lo cobra la transportadora al recibir.</p>`;
  } else if (pedido.tipoEntrega === 'tienda' || pedido.direccion === 'RECOGE EN TIENDA') {
    asunto = `🛍️ Tu pedido ${pedido.numero || ''} está listo para recoger`;
    cuerpo = `<p style="margin:0;">¡Tu pedido <strong>${numero}</strong> ya está listo! Puedes pasar a recogerlo cuando quieras. Escríbenos por WhatsApp si necesitas la dirección o el horario.</p>`;
  } else {
    asunto = `🛵 Tu pedido ${pedido.numero || ''} salió para entregarse`;
    cuerpo = `<p style="margin:0 0 10px;">¡Tu pedido <strong>${numero}</strong> ya salió y va camino a tu casa! 🛵💨</p>
${caja(tablaDatos([['Dirección', pedido.direccion], [pedido.localidad ? 'Localidad' : 'Barrio', pedido.localidad || pedido.barrio], ['Total', pesosCorreo(pedido.precio)]]))}
<p style="margin:0;font-size:13px;color:${COLOR.gris};">${pedido.medioPago ? 'Tu pedido ya está pagado.' : 'Ten listo el pago para cuando llegue el domiciliario 💜'}</p>`;
  }
  return enviarCorreo({ para: pedido.correo, asunto, html: marco({ titulo: '¡Tu pedido va en camino!', saludo: `Hola ${esc(pedido.nombre || '')} 👋`, cuerpo }) });
}

/** Pedido entregado: el cliente confirma con Sí o No. */
export function correoPedidoEntregado(pedido, firebaseId, token) {
  const base = `${SITIO}/confirmar-entrega?p=${encodeURIComponent(firebaseId)}&t=${encodeURIComponent(token)}&n=${encodeURIComponent(pedido.numero || '')}`;
  return enviarCorreo({
    para: pedido.correo,
    asunto: `💜 ¿Recibiste tu pedido ${pedido.numero || ''}?`,
    html: marco({
      titulo: '¡Tu pedido fue entregado!',
      saludo: `Hola ${esc(pedido.nombre || '')} 👋`,
      cuerpo: `<p style="margin:0 0 10px;">Marcamos tu pedido <strong>${esc(pedido.numero || '')}</strong> como <strong>entregado</strong>. ¿Nos confirmas que lo recibiste?</p>
<p style="text-align:center;margin:18px 0;">${boton('✅ Sí, lo recibí', `${base}&r=si`, COLOR.menta)}${boton('❌ No lo he recibido', `${base}&r=no`, COLOR.rosa)}</p>
${caja(`<p style="margin:0 0 6px;font-weight:bold;text-align:center;">⭐ ¿Qué tal tu pedido?</p><p style="margin:0 0 12px;font-size:14px;text-align:center;">Déjanos tus estrellas, un comentario y, si quieres, fotos de lo que recibiste. ¡Nos ayudas muchísimo! 💜</p><p style="text-align:center;margin:0;">${boton('⭐ Calificar mi pedido', `${SITIO}/resenas?pedido=${encodeURIComponent(pedido.numero || '')}`)}</p>`)}
<p style="margin:0;font-size:13px;color:${COLOR.gris};">¡Gracias por comprar en Cosmos Cute! Esperamos que ames tus cositas ✨</p>`,
    }),
  });
}

/** Invitación a calificar los pedidos entregados (una por cliente, con todos sus pedidos sin reseña). */
export function correoInvitarResena({ correo, nombre, numeros = [] }) {
  const primero = esc(String(nombre || '').trim().split(/\s+/)[0] || '');
  const varios = numeros.length > 1;
  const botones = numeros.map((n) => boton(varios ? `⭐ Calificar ${esc(n)}` : '⭐ Calificar mi pedido', `${SITIO}/resenas?pedido=${encodeURIComponent(n)}`)).join('');
  return enviarCorreo({
    para: correo,
    asunto: '⭐ ¿Nos regalas tu opinión? Califica tu pedido de Cosmos Cute',
    html: marco({
      titulo: '¡Tu opinión nos ayuda muchísimo!',
      preencabezado: 'Estrenamos reseñas en Cosmos Cute y queremos saber qué tal te fue',
      saludo: `Hola${primero ? ` ${primero}` : ''} 👋💜`,
      cuerpo: `<p style="margin:0 0 10px;">¡Estrenamos la sección de <strong>reseñas</strong> en Cosmos Cute! ✨ Como ya recibiste ${varios ? 'tus pedidos' : 'tu pedido'} <strong>${numeros.map(esc).join(', ')}</strong>, nos encantaría saber qué tal te fue.</p>
<p style="margin:0 0 10px;">Solo toma un minuto: elige tus estrellas, cuéntanos qué te gustó y, si quieres, sube fotos de lo que recibiste. Tu reseña sería de <strong>gran apoyo para Cosmos Cute</strong> y ayuda a que más personas conozcan nuestro universo 🪐</p>
<p style="text-align:center;margin:18px 0;">${botones}</p>
<p style="margin:0;font-size:13px;color:${COLOR.gris};">¡Gracias por ser parte de Cosmos Cute! Te queremos mucho 💜</p>`,
    }),
  });
}

/** Respuesta del cliente al correo de entregado. */
export function avisoConfirmacionTienda(numero, respuesta) {
  const si = respuesta === 'si';
  return avisarTienda(
    si ? `✅ El cliente confirmó que recibió el pedido ${numero}` : `⚠️ El cliente dice que NO recibió el pedido ${numero}`,
    marco({
      titulo: si ? 'Pedido recibido ✅' : 'Pedido no recibido ⚠️',
      cuerpo: si
        ? `<p style="margin:0;">El cliente del pedido <strong>${esc(numero)}</strong> confirmó que <strong style="color:${COLOR.menta};">SÍ lo recibió</strong>. 🎉</p>`
        : `${caja(`<p style="margin:0;">El cliente del pedido <strong>${esc(numero)}</strong> respondió que <strong style="color:${COLOR.rosa};">NO lo ha recibido</strong>. Revisa con el domiciliario o la transportadora y escríbele.</p>`, COLOR.duraznoSuave)}
<p style="text-align:center;margin:12px 0 0;">${boton('Abrir el panel de pedidos', `${SITIO}/admin`)}</p>`,
    }),
  );
}

// ───────── Mayoristas y dropshippers ─────────
const NOMBRE_TIPO = { mayorista: 'mayorista', dropshipping: 'dropshipper' };

/** Al postularse: bienvenida para la persona y aviso para la tienda. */
export function correosNuevaPostulacion(tipo, datos) {
  const t = NOMBRE_TIPO[tipo] || tipo;
  const explicacion = tipo === 'mayorista'
    ? 'Como mayorista vas a tener precios especiales para comprar al por mayor y revender en tu negocio.'
    : 'Como dropshipper vas a tener tu propia tienda con tu link: tú pones tus precios, Cosmos Cute empaca y envía, y tú te quedas con la ganancia.';
  return Promise.all([
    enviarCorreo({
      para: datos.correo,
      asunto: `¡Bienvenid@ a Cosmos Cute! Recibimos tu postulación como ${t} ✨`,
      html: marco({
        titulo: `¡Bienvenid@ al equipo cute!`,
        saludo: `Hola ${esc(datos.nombre || '')} 💜`,
        cuerpo: `<p style="margin:0 0 10px;">¡Gracias por querer trabajar con nosotros! Recibimos tu postulación como <strong>${t}</strong>.</p>
${caja(`<p style="margin:0;font-size:14px;">${explicacion}</p>`)}
<p style="margin:0 0 6px;font-weight:bold;">¿Qué sigue?</p>
<p style="margin:0;font-size:14px;">1️⃣ Revisamos tus datos.<br>2️⃣ Te avisamos por correo apenas te aprobemos.<br>3️⃣ Entras con tu cuenta y empiezas a ${tipo === 'mayorista' ? 'hacer tus pedidos' : 'armar tu tienda'}.</p>`,
      }),
    }),
    avisarTienda(
      `🌟 Nuevo ${t}: ${datos.nombre || ''} se postuló`,
      marco({
        titulo: `Nueva postulación de ${t}`,
        cuerpo: `${caja(tablaDatos([
          ['Nombre', datos.nombre], ['Teléfono', datos.telefono], ['Correo', datos.correo],
          ['Documento', `${datos.tipoDocumento || ''} ${datos.documento || ''}`.trim()], ['Ciudad', datos.ciudad], ['Motivo', datos.motivo],
        ]), tipo === 'mayorista' ? COLOR.duraznoSuave : COLOR.mentaSuave)}
<p style="text-align:center;margin:12px 0 0;">${boton('Revisar en Socios › Postulaciones', `${SITIO}/admin`)}</p>`,
      }),
      datos.correo,
    ),
  ]);
}

/** Cuando la administradora aprueba la postulación. */
export function correoSocioAprobado(tipo, datos) {
  const t = NOMBRE_TIPO[tipo] || tipo;
  const panel = tipo === 'mayorista' ? `${SITIO}/mayorista` : `${SITIO}/dropshipping`;
  return enviarCorreo({
    para: datos.correo,
    asunto: `🎉 ¡Ya eres ${t} de Cosmos Cute!`,
    html: marco({
      titulo: `¡Ya eres ${t}! 🎉`,
      saludo: `Hola ${esc(datos.nombre || '')} 💜`,
      cuerpo: `<p style="margin:0 0 10px;">¡Aprobamos tu postulación! Ya tienes acceso a tu panel de <strong>${t}</strong>.</p>
${caja(`<p style="margin:0;font-size:14px;">${tipo === 'mayorista'
    ? 'Entra a tu panel, mira los precios mayoristas y haz tu primer pedido.'
    : 'Entra a tu panel, completa tus datos bancarios (ahí te pagamos tus ganancias), arma tu tienda con tus precios y comparte tu link.'}</p>`)}
<p style="text-align:center;margin:14px 0 0;">${boton('Ir a mi panel', panel)}</p>`,
    }),
  });
}

/** Un dropshipper pide retirar sus ganancias: aviso a la tienda. */
export function avisoSolicitudRetiro({ nombre, correo, telefono, monto, banco, tipoCuenta, numero }) {
  const final = String(numero || '').replace(/\D/g, '').slice(-4);
  return avisarTienda(
    `💰 ${nombre || 'Un dropshipper'} quiere retirar ${pesosCorreo(monto)}`,
    marco({
      titulo: 'Solicitud de retiro de ganancias',
      cuerpo: `${caja(tablaDatos([
        ['Dropshipper', nombre], ['Teléfono', telefono], ['Correo', correo],
        ['Saldo disponible', pesosCorreo(monto)],
        ['Cuenta', `${banco || ''} · ${tipoCuenta || ''}${final ? ` · termina en ${final}` : ''}`],
      ]), COLOR.mentaSuave)}
<p style="margin:0 0 10px;font-size:14px;">Ya subió su certificado bancario. Los datos completos de la cuenta están en Socios.</p>
<p style="text-align:center;margin:12px 0 0;">${boton('Registrar el pago en Socios', `${SITIO}/admin`)}</p>`,
    }),
    correo,
  );
}

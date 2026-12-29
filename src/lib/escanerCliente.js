// Escáner de datos del cliente: lee el texto de una foto o captura (gratis, en el mismo navegador)
// y saca de ahí nombre, teléfono, correo, dirección, barrio y ciudad.
// Los archivos del lector viven en /public/ocr y solo se descargan la primera vez que se usa.

let trabajador = null;

/** Prepara la imagen para leerla mejor: la agranda si es pequeña, la pasa a grises y aclara los fondos oscuros. */
async function prepararImagen(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = url; });
    const escala = Math.min(3, Math.max(1, 1600 / Math.max(img.width, 1)));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.width * escala);
    lienzo.height = Math.round(img.height * escala);
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const datos = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
    const px = datos.data;
    let suma = 0;
    for (let i = 0; i < px.length; i += 4) {
      const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      px[i] = px[i + 1] = px[i + 2] = g;
      suma += g;
    }
    // Modo oscuro de WhatsApp: letras claras sobre fondo oscuro → se invierte
    if (suma / (px.length / 4) < 120) for (let i = 0; i < px.length; i += 4) { px[i] = px[i + 1] = px[i + 2] = 255 - px[i]; }
    ctx.putImageData(datos, 0, 0);
    return lienzo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Texto de una imagen. `onProgreso(0..1, texto)` informa el avance. */
export async function leerTextoDeImagen(archivo, onProgreso) {
  const { createWorker } = await import('tesseract.js');
  if (!trabajador) {
    onProgreso?.(0.05, 'Preparando el lector (solo la primera vez)…');
    trabajador = await createWorker('spa', 1, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr/core',
      langPath: '/ocr/lang',
      logger: (m) => {
        if (m.status === 'recognizing text') onProgreso?.(0.3 + m.progress * 0.7, 'Leyendo la imagen…');
        else if (m.status?.startsWith('loading')) onProgreso?.(0.05 + (m.progress || 0) * 0.25, 'Preparando el lector (solo la primera vez)…');
      },
    });
  }
  onProgreso?.(0.3, 'Leyendo la imagen…');
  const lienzo = await prepararImagen(archivo);
  const { data } = await trabajador.recognize(lienzo);
  onProgreso?.(1, 'Listo');
  return data.text || '';
}

/* ─────────────────────────── Sacar los datos del texto ─────────────────────────── */

const CIUDADES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Cúcuta', 'Bucaramanga', 'Pereira', 'Manizales', 'Ibagué',
  'Villavicencio', 'Soacha', 'Chía', 'Zipaquirá', 'Funza', 'Mosquera', 'Madrid', 'Facatativá', 'Cajicá', 'Cota', 'Tocancipá', 'Sopó', 'La Calera',
  'Fusagasugá', 'Girardot', 'Santa Marta', 'Pasto', 'Neiva', 'Armenia', 'Montería', 'Valledupar', 'Sincelejo', 'Popayán', 'Tunja', 'Yopal',
  'Riohacha', 'Quibdó', 'Florencia', 'Arauca', 'Leticia', 'San Andrés', 'Bello', 'Itagüí', 'Envigado', 'Sabaneta', 'Rionegro', 'Palmira',
  'Buenaventura', 'Tuluá', 'Jamundí', 'Floridablanca', 'Girón', 'Piedecuesta', 'Dosquebradas', 'Soledad', 'Malambo', 'Barrancabermeja',
  'Sogamoso', 'Duitama', 'Chiquinquirá', 'Ocaña', 'Pamplona', 'Villa del Rosario', 'Los Patios', 'Apartadó', 'Turbo', 'Magangué', 'Cartago', 'Buga', 'Ipiales', 'Tumaco'];
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const ETIQUETAS = [
  ['correo', /^(correo( electr[oó]nico)?|e-?mail|email|mail|gmail)$/],
  ['telefono', /^(cel(ular)?|tel([eé]fono)?|tele?f|whats?app|wpp|n[uú]mero( de (contacto|celular|tel[eé]fono))?|contacto|m[oó]vil|movil)$/],
  ['apellido', /^apellidos?$/],
  ['nombre', /^(nombres?( (y|completo|completos)( apellidos?)?)?|nombre completo|cliente|para)$/],
  ['direccion', /^(direcci[oó]n( de (entrega|env[ií]o|domicilio))?|dir|domicilio|entrega|env[ií]o)$/],
  ['barrio', /^(barrio|b\/|sector|conjunto|localidad)$/],
  ['ciudad', /^(ciudad|municipio|ciudad ?y ?departamento|depto|departamento)$/],
  ['quienrecibe', /^(qui[eé]n recibe|recibe)$/],
  ['ignorar', /^(c[eé]dula|cc|c\.c\.?|documento|nit|ti|pedido|producto|productos|valor|total|pago|forma de pago|medio de pago|observaciones?|nota)$/],
];
const tipoEtiqueta = (t) => {
  const e = sinTildes(t).replace(/[.:*_\-•]+$/g, '').replace(/\s+/g, ' ').trim();
  return ETIQUETAS.find(([, re]) => re.test(e))?.[0] || null;
};

const RE_CORREO = /[a-z0-9._%+-]+\s?@\s?[a-z0-9.-]+\.[a-z]{2,}/i;
// El lector a veces confunde la @ con "o", "oo", "©" o "Q": se repara con los correos más comunes
const DOMINIOS = 'gmail|hotmail|outlook|yahoo|icloud|live|msn|unal|me';
const repararCorreo = (t) => String(t || '').replace(new RegExp(`([a-z0-9._%+-]+?)\\s?(?:oo|o|0|©|®|Q|a|\\(a\\))\\s?(${DOMINIOS})(\\s?[.,]\\s?)(com|co|es|edu)`, 'gi'), '$1@$2.$4');
const correoDe = (t) => (String(t || '').match(RE_CORREO)?.[0] || repararCorreo(t).match(RE_CORREO)?.[0] || '').replace(/\s/g, '').toLowerCase();
const RE_DIRECCION = /\b(calle|cl|cll|clle|carrera|cra|cr|kr|kra|carera|avenida|av|ak|ac|diagonal|dg|diag|transversal|tv|tr|trans|autopista|manzana|mz|vereda|km|circular|circ)\b\.?\s*\d/i;
const RUIDO = /^(\d{1,2}:\d{2}\s*(a|p)?\.?\s*m?\.?.*|hoy|ayer|escribiendo.*|en l[ií]nea|visto.*|mensaje|\W*)$/i;

/** Celular de Colombia (o fijo de 10 dígitos) dentro de un texto. */
function buscarTelefono(texto) {
  const limpio = String(texto).replace(/[Oo](?=\d)|(?<=\d)[Oo]/g, '0');
  const m = limpio.match(/(?:\+?57[\s.-]*)?(3\d{2})[\s.-]*(\d{3})[\s.-]*(\d{2})[\s.-]*(\d{2})/) || limpio.match(/(?:\+?57[\s.-]*)?(60\d)[\s.-]*(\d{3})[\s.-]*(\d{4})()/);
  return m ? m.slice(1).join('') : '';
}
function buscarCiudad(texto) {
  const t = ` ${sinTildes(texto)} `;
  return CIUDADES.find((c) => new RegExp(`[^a-z]${sinTildes(c)}[^a-z]`).test(t)) || '';
}
const limpiarValor = (v) => String(v || '').replace(/^[\s:;,.\-–—*•>]+|[\s;,*•]+$/g, '').replace(/\s{2,}/g, ' ').trim();
const esNombre = (l) => /^[a-záéíóúñü]+(\s+[a-záéíóúñü]+){1,4}$/i.test(l) && !buscarCiudad(l)
  && !/^(hola|buen[oa]s?|gracias|quiero|quisiera|me|el|la|los|las|por|para|mi|tu|su|si|no|ok|listo|claro|pedido|combo|envio|enviar|cosmos)\b/i.test(sinTildes(l));

/**
 * Saca los datos del cliente de un texto (de la foto o pegado de WhatsApp).
 * @returns { nombre, apellido, telefono, correo, direccion, barrio, ciudad, quienrecibe } (lo que no encuentre queda vacío)
 */
export function extraerDatosCliente(texto) {
  const lineas = String(texto || '').replace(/\r/g, '').split('\n').map((l) => l.replace(/[|¦]/g, ' ').replace(/\s+/g, ' ').trim()).filter((l) => l && !RUIDO.test(l));
  const d = { nombre: '', apellido: '', telefono: '', correo: '', direccion: '', barrio: '', ciudad: '', quienrecibe: '' };
  const usadas = new Set();

  // 1. Datos con etiqueta: "Nombre: Laura", "Cel 300…", o la etiqueta en una línea y el dato en la siguiente
  const RE_ETIQUETA = /^([a-záéíóúñü./ ]{2,40}?)\s*[:=\-–]\s*(.*)$/i;
  const RE_ETIQUETA_SIN_DOS_PUNTOS = /^(cel(?:ular)?|tel(?:[eé]fono)?|correo|email|direcci[oó]n|barrio|ciudad|nombre(?: completo)?|apellidos?|localidad)\s+(.+)$/i;
  const esEtiqueta = (l) => Boolean(tipoEtiqueta(l) || tipoEtiqueta((l.match(RE_ETIQUETA) || [])[1] || ''));
  lineas.forEach((l, i) => {
    if (usadas.has(i)) return;
    const m = (tipoEtiqueta(l) ? [l, l, ''] : null) || l.match(RE_ETIQUETA) || l.match(RE_ETIQUETA_SIN_DOS_PUNTOS);
    if (!m) return;
    const tipo = tipoEtiqueta(m[1]);
    if (!tipo) return;
    let valor = limpiarValor(m[2]);
    usadas.add(i);
    if (!valor && lineas[i + 1] && !esEtiqueta(lineas[i + 1])) { valor = limpiarValor(lineas[i + 1]); usadas.add(i + 1); }
    if (!valor || tipo === 'ignorar') return;
    if (tipo === 'telefono') { if (!d.telefono) d.telefono = buscarTelefono(valor) || valor.replace(/\D/g, ''); return; }
    if (tipo === 'correo') { if (!d.correo) d.correo = correoDe(valor) || valor.replace(/\s/g, '').toLowerCase(); return; }
    if (tipo === 'ciudad') { if (!d.ciudad) d.ciudad = buscarCiudad(valor) || valor.split(/[,(-]/)[0].trim(); return; }
    if (!d[tipo]) d[tipo] = valor;
  });

  // 2. Lo que no tenía etiqueta, por su forma
  const resto = lineas.filter((_, i) => !usadas.has(i));
  const todo = lineas.join('\n');
  if (!d.correo) d.correo = correoDe(todo);
  if (!d.telefono) d.telefono = buscarTelefono(resto.join(' ')) || buscarTelefono(todo);
  if (!d.direccion) d.direccion = resto.find((l) => RE_DIRECCION.test(l) && !RE_CORREO.test(l)) || '';
  if (!d.barrio) {
    const b = todo.match(/\bbarrio\s*:?\s*([a-záéíóúñü0-9 ]{3,40})/i) || todo.match(/\bb\/\s*([a-záéíóúñü0-9 ]{3,40})/i);
    if (b) d.barrio = limpiarValor(b[1].split(/,| en | ciudad /i)[0]);
  }
  if (!d.ciudad) d.ciudad = buscarCiudad(todo);
  if (!d.nombre) d.nombre = resto.find((l) => esNombre(l) && !RE_DIRECCION.test(l)) || '';

  // 3. Dirección con barrio y ciudad en la misma línea: "Calle 23 #23-09, Rosales, Bogotá"
  if (d.direccion) {
    let dir = d.direccion.replace(/\bbarrio\s*:?.*$/i, '').trim();
    const partes = dir.split(/\s*,\s*/);
    if (partes.length > 1) {
      dir = partes[0];
      partes.slice(1).forEach((p) => {
        if (buscarCiudad(p)) { if (!d.ciudad) d.ciudad = buscarCiudad(p); } else if (/^(apto|apartamento|torre|int|interior|casa|piso|bloque|of|oficina|local)\b/i.test(p)) dir += ` ${p}`;
        else if (!d.barrio && /^[a-záéíóúñü0-9 ]{3,30}$/i.test(p)) d.barrio = p;
      });
    }
    const ciudadDentro = buscarCiudad(dir);
    if (ciudadDentro) { dir = dir.replace(new RegExp(`\\s*${ciudadDentro}.*$`, 'i'), '').trim() || dir; if (!d.ciudad) d.ciudad = ciudadDentro; }
    // El lector suele leer el # como 4, H o N: "Calle 23 4 23-09" → "Calle 23 # 23-09"
    dir = dir.replace(/\b(\d+[a-z]?(?:\s?bis)?)\s+[4H#*]{1,2}\s+(\d+\s?[a-z]?\s?-\s?\d+)/i, '$1 # $2');
    d.direccion = dir.replace(/\s*(No\.?|N°|Nº)\s*/gi, ' # ').replace(/\s*#\s*/g, ' # ').replace(/\s{2,}/g, ' ').trim();
  }

  // El barrio no lleva la ciudad: "El Centro Cúcuta" → "El Centro"
  if (d.barrio) {
    const c = buscarCiudad(d.barrio);
    if (c) { d.barrio = d.barrio.replace(new RegExp(`\\s*${sinTildes(c)}.*$`, 'i'), '').replace(new RegExp(`\\s*${c}.*$`, 'i'), '').trim(); if (!d.ciudad) d.ciudad = c; }
  }

  // 4. Nombre y apellido por separado
  if (d.nombre && !d.apellido) {
    const p = d.nombre.split(/\s+/);
    if (p.length >= 2) {
      const corte = p.length >= 4 ? 2 : 1;
      d.nombre = p.slice(0, corte).join(' ');
      d.apellido = p.slice(corte).join(' ');
    }
  }
  if (d.telefono.startsWith('57') && d.telefono.length === 12) d.telefono = d.telefono.slice(2);
  return d;
}

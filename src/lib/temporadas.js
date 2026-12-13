// Calendario de celebraciones (Colombia) y el efecto visual de cada una.
// El efecto se activa solo unos días antes de cada fecha y se apaga al pasar.
// Si dos celebraciones se cruzan, gana la más corta (la más específica).

const dia = (y, m, d) => new Date(y, m - 1, d);
const sumarDias = (f, n) => new Date(f.getFullYear(), f.getMonth(), f.getDate() + n);

/** n-ésimo día de la semana del mes (diaSemana: 0 = domingo … 6 = sábado). */
function enesimo(y, m, diaSemana, n) {
  const primero = dia(y, m, 1);
  const desfase = (diaSemana - primero.getDay() + 7) % 7;
  return dia(y, m, 1 + desfase + (n - 1) * 7);
}

/** Último día de la semana dado del mes. */
function ultimo(y, m, diaSemana) {
  const fin = new Date(y, m, 0);
  const atras = (fin.getDay() - diaSemana + 7) % 7;
  return sumarDias(fin, -atras);
}

// Capas de efecto. tipo: cae | sube | vuela | cuelga | fuegos | destello
//  - sprites: emojis o 'copo' (círculo de nieve) o 'confeti' (papelito de color)
//  - cantidad: [celular, computador]
//  - tam: [mínimo, máximo] en px · vel: velocidad base · viento: ráfagas que suben y bajan
const NIEVE = { tipo: 'cae', sprites: ['copo'], cantidad: [70, 140], tam: [2, 6], vel: [0.35, 1.45], viento: true };

export const TEMPORADAS = [
  {
    id: 'anio-nuevo', nombre: 'Año Nuevo', emoji: '🎆',
    rango: (y) => [dia(y - 1, 12, 31), dia(y, 1, 6)],
    capas: [
      { tipo: 'fuegos', colores: ['#f5b700', '#ff4fa3', '#7b55ff', '#14b8c4', '#ff7a1a'], pausa: [0.7, 1.6] },
      { tipo: 'cae', sprites: ['confeti'], colores: ['#ffd84d', '#e8c25a', '#ffffff', '#c9a6ff'], cantidad: [35, 70], tam: [5, 9], vel: [0.6, 1.6], giro: true },
    ],
  },
  {
    id: 'regreso-clases', nombre: 'Regreso a clases', emoji: '✏️',
    rango: (y) => [dia(y, 1, 12), dia(y, 2, 8)],
    capas: [{ tipo: 'cae', sprites: ['✏️', '📚', '📏', '🖍️', '📎', '✂️', '📓'], cantidad: [16, 28], tam: [16, 26], vel: [0.5, 1.2], giro: true, viento: true }],
  },
  {
    id: 'san-valentin', nombre: 'San Valentín', emoji: '💘',
    rango: (y) => [dia(y, 2, 9), dia(y, 2, 14)],
    capas: [{ tipo: 'sube', sprites: ['❤️', '💕', '💗', '💌', '💖'], cantidad: [18, 32], tam: [14, 26], vel: [0.4, 1] }],
  },
  {
    id: 'dia-mujer', nombre: 'Día de la Mujer', emoji: '🌷',
    rango: (y) => [dia(y, 3, 4), dia(y, 3, 8)],
    capas: [{ tipo: 'cae', sprites: ['🌸', '🌷', '💜', '🌺'], cantidad: [18, 32], tam: [14, 24], vel: [0.4, 1], giro: true, viento: true }],
  },
  {
    id: 'dia-nino', nombre: 'Día del Niño', emoji: '🎈',
    rango: (y) => { const f = ultimo(y, 4, 6); return [sumarDias(f, -7), f]; },
    capas: [
      { tipo: 'sube', sprites: ['🎈', '🎈', '🎈', '🧸', '⭐'], cantidad: [14, 26], tam: [20, 32], vel: [0.5, 1.1] },
      { tipo: 'cae', sprites: ['confeti'], colores: ['#ff7ac6', '#9b7bff', '#ffd84d', '#5ce1e6', '#7be495'], cantidad: [25, 50], tam: [5, 8], vel: [0.6, 1.4], giro: true },
    ],
  },
  {
    id: 'dia-madre', nombre: 'Día de la Madre', emoji: '💐',
    rango: (y) => { const f = enesimo(y, 5, 0, 2); return [sumarDias(f, -10), f]; },
    capas: [{ tipo: 'cae', sprites: ['🌸', '🌹', '💐', '💖', '🌷'], cantidad: [20, 36], tam: [14, 26], vel: [0.4, 1], giro: true, viento: true }],
  },
  {
    id: 'dia-padre', nombre: 'Día del Padre', emoji: '👔',
    rango: (y) => { const f = enesimo(y, 6, 0, 3); return [sumarDias(f, -7), f]; },
    capas: [{ tipo: 'cae', sprites: ['👔', '⭐', '💙', '🧢', '🏆'], cantidad: [14, 26], tam: [16, 26], vel: [0.5, 1.1], giro: true }],
  },
  {
    id: 'independencia', nombre: 'Independencia de Colombia', emoji: '🎉',
    rango: (y) => [dia(y, 7, 15), dia(y, 7, 20)],
    capas: [
      { tipo: 'cae', sprites: ['confeti'], colores: ['#fcd116', '#fcd116', '#003893', '#ce1126'], cantidad: [45, 90], tam: [5, 9], vel: [0.6, 1.6], giro: true, viento: true },
      { tipo: 'fuegos', colores: ['#fcd116', '#003893', '#ce1126'], pausa: [2.2, 4] },
    ],
  },
  {
    id: 'cometas', nombre: 'Mes de los vientos', emoji: '🪁',
    rango: (y) => [dia(y, 8, 1), dia(y, 8, 31)],
    capas: [
      { tipo: 'vuela', sprites: ['🪁'], cantidad: [4, 7], tam: [26, 40], vel: [0.5, 1.1], viento: true, soloDerecha: true },
      { tipo: 'cae', sprites: ['🍃', '🍂'], cantidad: [12, 22], tam: [12, 20], vel: [0.4, 1], giro: true, viento: true },
    ],
  },
  {
    id: 'amor-amistad', nombre: 'Amor y Amistad', emoji: '💛',
    rango: (y) => { const f = enesimo(y, 9, 6, 3); return [sumarDias(f, -14), f]; },
    capas: [{ tipo: 'sube', sprites: ['💛', '💜', '🤝', '🎁', '💌', '💖'], cantidad: [18, 32], tam: [14, 26], vel: [0.4, 1] }],
  },
  {
    id: 'halloween', nombre: 'Halloween', emoji: '🎃',
    rango: (y) => [dia(y, 10, 1), dia(y, 11, 1)],
    oscuro: true,
    capas: [
      { tipo: 'vuela', sprites: ['🦇'], cantidad: [6, 12], tam: [18, 30], vel: [1.2, 2.6], aleteo: true },
      { tipo: 'sube', sprites: ['👻'], cantidad: [4, 8], tam: [22, 34], vel: [0.3, 0.7], parpadeo: true },
      { tipo: 'cae', sprites: ['🎃', '🍬', '💀'], cantidad: [6, 12], tam: [16, 24], vel: [0.5, 1], giro: true },
      { tipo: 'cuelga', sprites: ['🕷️'], cantidad: [2, 4], tam: [18, 26] },
    ],
  },
  {
    id: 'black-friday', nombre: 'Black Friday', emoji: '🏷️',
    rango: (y) => { const f = enesimo(y, 11, 5, 4); return [sumarDias(f, -1), sumarDias(f, 3)]; },
    capas: [
      { tipo: 'cae', sprites: ['🏷️', '🛍️', '💸', '🔥'], cantidad: [16, 28], tam: [16, 26], vel: [0.6, 1.3], giro: true },
      { tipo: 'cae', sprites: ['confeti'], colores: ['#111111', '#ffd84d', '#ff3b6b', '#ffffff'], cantidad: [25, 50], tam: [5, 8], vel: [0.7, 1.6], giro: true },
    ],
  },
  {
    id: 'velitas', nombre: 'Día de las Velitas', emoji: '🕯️',
    rango: (y) => [dia(y, 12, 7), dia(y, 12, 8)],
    capas: [
      { tipo: 'sube', sprites: ['chispa'], colores: ['#ffd84d', '#ffb347', '#fff1a8'], cantidad: [45, 90], tam: [2, 4], vel: [0.4, 1.2], parpadeo: true },
      { tipo: 'sube', sprites: ['🕯️', '🏮'], cantidad: [5, 9], tam: [20, 28], vel: [0.3, 0.6] },
      NIEVE,
    ],
  },
  {
    id: 'navidad', nombre: 'Navidad', emoji: '🎄',
    rango: (y) => [dia(y, 12, 1), dia(y, 12, 30)],
    capas: [NIEVE],
  },
];

/** Cuando no hay nada que celebrar: estrellitas del cosmos, muy suaves. */
export const TEMPORADA_COSMOS = {
  id: 'cosmos', nombre: 'Cosmos', emoji: '✨',
  capas: [{ tipo: 'destello', sprites: ['chispa'], colores: ['#a98bff', '#ffc94d', '#ff9bd2'], cantidad: [18, 30], tam: [1.6, 3] }],
};

const soloFecha = (f) => new Date(f.getFullYear(), f.getMonth(), f.getDate());

/** Celebración activa en la fecha dada (o la del cosmos si no hay ninguna). */
export function temporadaDe(fecha = new Date()) {
  const hoy = soloFecha(fecha);
  let elegida = null;
  let duracion = Infinity;
  for (const t of TEMPORADAS) {
    // Se revisan los rangos del año anterior, este y el siguiente (por los que cruzan el año)
    for (const y of [hoy.getFullYear() - 1, hoy.getFullYear(), hoy.getFullYear() + 1]) {
      const [desde, hasta] = t.rango(y);
      if (hoy >= desde && hoy <= hasta) {
        const d = hasta - desde;
        if (d < duracion) { elegida = t; duracion = d; }
      }
    }
  }
  return elegida || TEMPORADA_COSMOS;
}

/** Próximas celebraciones a partir de hoy, con sus fechas (para mostrarlas en el panel). */
export function calendarioDelAnio(fecha = new Date()) {
  const hoy = soloFecha(fecha);
  return TEMPORADAS.map((t) => {
    let [desde, hasta] = t.rango(hoy.getFullYear());
    if (hasta < hoy) [desde, hasta] = t.rango(hoy.getFullYear() + 1);
    return { ...t, desde, hasta, activa: hoy >= desde && hoy <= hasta };
  }).sort((a, b) => a.desde - b.desde);
}

export const buscarTemporada = (id) => TEMPORADAS.find((t) => t.id === id) || (id === 'cosmos' ? TEMPORADA_COSMOS : null);

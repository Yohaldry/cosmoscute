// Para quién es cada combo: niña, niño o surtido. Se elige por unidad (2 combos pueden ser 1 de niña y 1 de niño).
// En el pedido la línea del combo lleva `generos: ['Niña', 'Niño', …]` (uno por unidad, null si falta).
export const GENEROS = [
  { id: 'Niña', emoji: '👧', clases: 'border-chicle-400 bg-chicle-50 text-chicle-600' },
  { id: 'Niño', emoji: '👦', clases: 'border-cielo-400 bg-cielo-100 text-tinta' },
  { id: 'Surtido', emoji: '🌈', clases: 'border-lavanda-400 bg-lavanda-50 text-lavanda-600' },
];

/** La lista de géneros con el largo de la cantidad (recorta o completa con null). */
export function ajustarGeneros(generos, cantidad) {
  const n = Math.max(1, Number(cantidad) || 1);
  const lista = Array.isArray(generos) ? generos.slice(0, n) : [];
  while (lista.length < n) lista.push(null);
  return lista;
}

/** ¿Faltan géneros por elegir en esta línea de combo? */
export const faltaGenero = (linea) => linea?.tipo === 'combo' && ajustarGeneros(linea.generos, linea.quantity ?? linea.cantidad).some((g) => !g);

/** Texto corto: "Niña", "2 Niña · 1 Niño" o "" si no hay nada elegido. */
export function textoGeneros(generos) {
  const elegidos = (Array.isArray(generos) ? generos : []).filter(Boolean);
  if (!elegidos.length) return '';
  const cuenta = {};
  elegidos.forEach((g) => { cuenta[g] = (cuenta[g] || 0) + 1; });
  const claves = Object.keys(cuenta);
  if (claves.length === 1 && elegidos.length === 1) return claves[0];
  return claves.map((g) => `${cuenta[g]} ${g}`).join(' · ');
}

export const emojiGenero = (g) => GENEROS.find((x) => x.id === g)?.emoji || '';

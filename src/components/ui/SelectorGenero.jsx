// Selector Niña / Niño / Surtido para cada unidad de un combo.
import { GENEROS, ajustarGeneros } from '../../lib/generoCombo';

export default function SelectorGenero({ generos, cantidad = 1, onCambiar, compacto = false, resaltar = false }) {
  const lista = ajustarGeneros(generos, cantidad);
  const elegir = (i, g) => onCambiar(lista.map((x, j) => (j === i ? g : x)));
  const falta = lista.some((g) => !g);
  return (
    <div className={`space-y-1 rounded-2xl p-2 ${resaltar && falta ? 'bg-chicle-50 ring-2 ring-chicle-300' : 'bg-papel'}`}>
      <p className={`text-[11px] font-extrabold ${resaltar && falta ? 'text-chicle-600' : 'text-tinta-500'}`}>¿Para quién es{lista.length > 1 ? ' cada combo' : ' el combo'}? {falta && '*'}</p>
      {lista.map((g, i) => (
        <div key={i} className="flex items-center gap-1">
          {lista.length > 1 && <span className="w-5 shrink-0 text-[11px] font-bold text-tinta-300">{i + 1}.</span>}
          {GENEROS.map((op) => (
            <button key={op.id} type="button" onClick={() => elegir(i, op.id)} aria-pressed={g === op.id}
              className={`flex-1 whitespace-nowrap rounded-xl border-2 px-0.5 ${compacto ? 'py-0.5 text-[11px]' : 'py-1 text-xs'} font-extrabold transition ${g === op.id ? op.clases : 'border-tinta-100 bg-white text-tinta-400 hover:border-tinta-300'}`}>
              {op.emoji} {op.id}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

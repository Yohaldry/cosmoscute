// Filtro de período: hoy, semana, mes, año, todo o un rango de fechas.
const OPCIONES = [
  ['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año'], ['todo', 'Todo'], ['rango', 'Rango'],
];

const aDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inicioDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** { desde, hasta } en milisegundos (hasta es exclusivo); null = sin límite. */
export function rangoDePeriodo(periodo, desdeTxt, hastaTxt, ahora = new Date()) {
  const hoy = inicioDia(ahora);
  const manana = new Date(hoy); manana.setDate(manana.getDate() + 1);
  if (periodo === 'hoy') return { desde: +hoy, hasta: +manana };
  if (periodo === 'semana') {
    // Semana de lunes a domingo
    const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
    return { desde: +lunes, hasta: +manana };
  }
  if (periodo === 'mes') return { desde: +new Date(hoy.getFullYear(), hoy.getMonth(), 1), hasta: +manana };
  if (periodo === 'anio') return { desde: +new Date(hoy.getFullYear(), 0, 1), hasta: +manana };
  if (periodo === 'rango') {
    const d = desdeTxt ? new Date(`${desdeTxt}T00:00:00`) : null;
    const h = hastaTxt ? new Date(`${hastaTxt}T00:00:00`) : null;
    if (h) h.setDate(h.getDate() + 1);
    return { desde: d ? +d : null, hasta: h ? +h : null };
  }
  return { desde: null, hasta: null };
}

export const dentroDeRango = (ms, { desde, hasta }) => (desde == null || ms >= desde) && (hasta == null || ms < hasta);

export function textoPeriodo(periodo, desdeTxt, hastaTxt) {
  const f = (t) => new Date(`${t}T00:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
  if (periodo === 'rango') return desdeTxt || hastaTxt ? `${desdeTxt ? f(desdeTxt) : 'inicio'} – ${hastaTxt ? f(hastaTxt) : 'hoy'}` : 'Todo';
  return { hoy: 'Hoy', semana: 'Esta semana', mes: 'Este mes', anio: 'Este año', todo: 'Todo' }[periodo] || '';
}

export default function FiltroFechas({ periodo, desde, hasta, onCambiar }) {
  const hoy = aDia(new Date());
  return (
    <div className="space-y-2 rounded-2xl border border-lavanda-100 bg-white p-2">
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
        {OPCIONES.map(([id, texto]) => (
          <button key={id} type="button" onClick={() => onCambiar({ periodo: id, desde, hasta })}
            className={`rounded-full px-2 py-1.5 text-xs font-extrabold transition ${periodo === id ? 'bg-lavanda-600 text-white shadow-brillo' : 'bg-lavanda-50 text-lavanda-600 hover:bg-lavanda-100'}`}>
            {id === 'rango' ? '📅 ' : ''}{texto}
          </button>
        ))}
      </div>
      {periodo === 'rango' && (
        <div className="grid grid-cols-2 gap-2 animate-fade-in">
          <label className="text-[11px] font-bold text-tinta-400">Desde
            <input type="date" value={desde} max={hasta || hoy} onChange={(e) => onCambiar({ periodo, desde: e.target.value, hasta })} className="campo mt-0.5 py-1.5 text-sm" />
          </label>
          <label className="text-[11px] font-bold text-tinta-400">Hasta
            <input type="date" value={hasta} min={desde || undefined} max={hoy} onChange={(e) => onCambiar({ periodo, desde, hasta: e.target.value })} className="campo mt-0.5 py-1.5 text-sm" />
          </label>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Sparkles, Eye, RotateCcw } from 'lucide-react';
import { calendarioDelAnio, temporadaDe } from '../../lib/temporadas';

const fecha = (f) => f.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
const CLAVE_VISTA = 'cosmos_efecto';

/** Calendario de efectos de temporada con vista previa de cada uno. */
export default function CalendarioEfectos() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const calendario = calendarioDelAnio();
  const hoy = temporadaDe();
  const [vista, setVista] = useState(() => { try { return sessionStorage.getItem(CLAVE_VISTA) || ''; } catch { return ''; } });
  useEffect(() => { try { setVista(sessionStorage.getItem(CLAVE_VISTA) || ''); } catch { /* privado */ } }, [search]);

  const ver = (id) => navigate(`${pathname}?efecto=${id}`, { replace: true });

  return (
    <section className="mb-6 rounded-3xl border border-tinta-100 bg-white p-4 shadow-papel sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lavanda-100 text-lavanda-600"><Sparkles className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-lg font-bold text-tinta">Efectos de temporada</h3>
            <p className="text-xs text-tinta-400">Cambian solos según la fecha, en la tienda y en el panel. Hoy: <strong className="text-tinta">{hoy.emoji} {hoy.nombre}</strong></p>
          </div>
        </div>
        {vista && (
          <button onClick={() => ver('auto')} className="btn-fantasma text-sm">
            <RotateCcw className="h-4 w-4" /> Volver al automático
          </button>
        )}
      </div>
      {vista && <p className="mt-3 rounded-2xl bg-limon-100 px-3 py-2 text-xs font-semibold text-tinta">Estás viendo una vista previa solo en este navegador. Tus clientes ven el efecto del calendario.</p>}
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {calendario.map((t) => (
          <li key={t.id} className={`flex items-center gap-3 rounded-2xl border p-2.5 ${t.activa ? 'border-lavanda-300 bg-lavanda-50' : 'border-tinta-100'}`}>
            <span className="text-2xl" aria-hidden="true">{t.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-tinta">{t.nombre}</p>
              <p className="text-xs text-tinta-400">{fecha(t.desde)} – {fecha(t.hasta)}{t.activa && <span className="ml-1 font-bold text-lavanda-600">· Activo ahora</span>}</p>
            </div>
            <button onClick={() => ver(t.id)} className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition ${vista === t.id ? 'border-tinta bg-lavanda-500 text-white' : 'border-tinta-100 text-tinta-500 hover:bg-tinta-50'}`} aria-label={`Ver efecto de ${t.nombre}`} title="Ver vista previa">
              <Eye className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-tinta-300">Sin celebración, la tienda muestra estrellitas suaves del cosmos ✨. Si dos fechas se cruzan, gana la más corta.</p>
    </section>
  );
}

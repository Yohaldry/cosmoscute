// Historial de visitas por día, con la fecha y hora de cada entrada a la tienda.
import { useEffect, useMemo, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { ChevronDown, Smartphone, Laptop, Tablet } from 'lucide-react';

const FUENTES = { instagram: '📸 Instagram', tiktok: '🎵 TikTok', whatsapp: '💬 WhatsApp', facebook: '📘 Facebook', directo: '🔗 Directo', otros: '🌍 Otros' };
const PERIODOS = [[7, '7 días'], [30, '30 días'], [90, '90 días']];

const fechaMs = (v) => (v?.toMillis ? v.toMillis() : v?.seconds ? v.seconds * 1000 : 0);
const claveDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nombreDia = (clave) => {
  const [a, m, d] = clave.split('-').map(Number);
  const fecha = new Date(a, m - 1, d);
  const hoy = claveDia(Date.now());
  const ayer = claveDia(Date.now() - 86_400_000);
  const base = fecha.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return clave === hoy ? `Hoy · ${base}` : clave === ayer ? `Ayer · ${base}` : base.charAt(0).toUpperCase() + base.slice(1);
};
const hora = (ms) => new Date(ms).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
const textoEntrada = (ruta = '/') => {
  if (ruta.startsWith('/producto')) return 'Entró a un producto';
  if (ruta.startsWith('/categoria/')) return `Entró a ${decodeURIComponent(ruta.split('/')[2] || '')}`;
  if (ruta.startsWith('/categorias')) return 'Entró a categorías';
  if (ruta.startsWith('/buscar')) return 'Entró al buscador';
  return 'Entró al inicio';
};
const IconoDisp = ({ tipo }) => {
  const I = tipo === 'movil' ? Smartphone : tipo === 'tablet' ? Tablet : Laptop;
  return <I className="h-3 w-3" />;
};

export default function HistorialVisitas() {
  const [dias, setDias] = useState(7);
  const [visitas, setVisitas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [abierto, setAbierto] = useState(() => claveDia(Date.now()));

  useEffect(() => {
    setCargando(true);
    const inicio = new Date(); inicio.setHours(0, 0, 0, 0); inicio.setDate(inicio.getDate() - (dias - 1));
    const q = query(collection(db, 'visitas'), where('fecha', '>=', Timestamp.fromDate(inicio)), orderBy('fecha', 'desc'));
    return onSnapshot(q, (s) => { setVisitas(s.docs.map((d) => ({ id: d.id, ...d.data() }))); setCargando(false); }, () => setCargando(false));
  }, [dias]);

  const porDia = useMemo(() => {
    const m = new Map();
    visitas.forEach((v) => {
      const ms = fechaMs(v.fecha) || Date.now();
      const k = claveDia(ms);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push({ ...v, ms });
    });
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [visitas]);

  const maximo = Math.max(1, ...porDia.map(([, l]) => l.length));

  return (
    <div className="space-y-3 animate-fadeIn">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-xs font-extrabold uppercase tracking-wider text-lavanda-600">🗓️ Visitas por día con fecha y hora</h3>
        <div className="flex gap-1 rounded-xl border border-lavanda-100 bg-lavanda-50/70 p-1">
          {PERIODOS.map(([n, t]) => (
            <button key={n} onClick={() => setDias(n)} className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${dias === n ? 'bg-lavanda-500 text-white' : 'text-tinta-500 hover:bg-white/60'}`}>{t}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Dato valor={visitas.length} texto={`Visitas en ${dias} días`} />
        <Dato valor={(visitas.length / dias).toFixed(1)} texto="Promedio diario" />
        <Dato valor={porDia.find(([k]) => k === claveDia(Date.now()))?.[1].length || 0} texto="Visitas hoy" />
      </div>

      {cargando ? <div className="esqueleto h-40" /> : porDia.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-tinta-100 py-8 text-center text-xs text-tinta-300">
          Aún no hay visitas registradas en este periodo. El historial con hora empieza a llenarse desde hoy.
        </p>
      ) : (
        <ul className="space-y-2">
          {porDia.map(([k, lista]) => {
            const abiertoDia = abierto === k;
            const horas = Array.from({ length: 24 }, (_, h) => lista.filter((v) => new Date(v.ms).getHours() === h).length);
            const maxH = Math.max(1, ...horas);
            return (
              <li key={k} className="overflow-hidden rounded-2xl border border-tinta-50 bg-white">
                <button onClick={() => setAbierto(abiertoDia ? null : k)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-papel">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-tinta">{nombreDia(k)}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-lavanda-50">
                      <div className="h-full rounded-full bg-gradient-to-r from-lavanda-400 to-chicle-400" style={{ width: `${(lista.length / maximo) * 100}%` }} />
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-lavanda-100 px-2 py-0.5 text-xs font-extrabold text-lavanda-600">{lista.length}</span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-tinta-300 transition ${abiertoDia ? 'rotate-180' : ''}`} />
                </button>
                {abiertoDia && (
                  <div className="border-t border-tinta-50 px-3 pb-3 pt-2">
                    <p className="mb-1 text-[10px] font-bold uppercase text-tinta-300">Visitas por hora</p>
                    <div className="flex h-14 items-end gap-[2px]">
                      {horas.map((n, h) => (
                        <div key={h} className="flex flex-1 flex-col items-center justify-end" title={`${h}:00 · ${n} visitas`}>
                          <div className={`w-full rounded-t ${n ? 'bg-lavanda-400' : 'bg-tinta-50'}`} style={{ height: `${Math.max(6, (n / maxH) * 100)}%` }} />
                        </div>
                      ))}
                    </div>
                    <div className="mt-0.5 flex justify-between text-[9px] text-tinta-300"><span>12 a. m.</span><span>6 a. m.</span><span>12 p. m.</span><span>6 p. m.</span><span>11 p. m.</span></div>
                    <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                      {lista.map((v) => (
                        <li key={v.id} className="flex items-center gap-2 rounded-lg bg-papel px-2 py-1.5 text-[11px]">
                          <span className="w-16 shrink-0 font-extrabold text-tinta">{hora(v.ms)}</span>
                          <span className="inline-flex shrink-0 items-center gap-1 text-tinta-500"><IconoDisp tipo={v.dispositivo} /></span>
                          <span className="min-w-0 flex-1 truncate text-tinta-500">{textoEntrada(v.entrada)}</span>
                          <span className="shrink-0 font-semibold text-tinta-500">{FUENTES[v.fuente] || FUENTES.otros}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Dato({ valor, texto }) {
  return (
    <div className="rounded-2xl border border-tinta-50 bg-white p-2.5">
      <p className="text-xl font-extrabold leading-none text-tinta">{valor}</p>
      <p className="mt-1 text-[10px] font-bold leading-tight text-tinta-500">{texto}</p>
    </div>
  );
}

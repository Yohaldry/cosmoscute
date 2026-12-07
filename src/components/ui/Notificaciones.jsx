import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

/*
 * Sistema único de notificaciones (toasts) y confirmaciones para toda la plataforma.
 *
 *   import { notificar, confirmar } from '../components/ui/Notificaciones';
 *   notificar.exito('¡Guardado!');
 *   if (await confirmar({ titulo: '¿Eliminar?', peligro: true })) { ... }
 *
 * Funciona desde cualquier parte (no necesita hooks): el contenedor <Notificaciones />
 * se monta una sola vez en App.
 */

let oyentes = [];
let siguienteId = 1;
const emitir = (evento) => oyentes.forEach((fn) => fn(evento));

const crear = (tipo) => (mensaje, opciones = {}) =>
  emitir({ accion: 'toast', toast: { id: siguienteId++, tipo, mensaje: String(mensaje ?? ''), duracion: opciones.duracion ?? (tipo === 'error' ? 4500 : 2800), titulo: opciones.titulo } });

export const notificar = {
  exito: crear('exito'),
  error: crear('error'),
  info: crear('info'),
  aviso: crear('aviso'),
};

/** Abre un diálogo de confirmación con el estilo de la plataforma. Devuelve una promesa con true/false. */
export function confirmar({ titulo = '¿Estás segura?', mensaje = '', textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar', peligro = false } = {}) {
  return new Promise((resolver) => {
    emitir({ accion: 'confirmar', dialogo: { id: siguienteId++, titulo, mensaje, textoConfirmar, textoCancelar, peligro, resolver } });
  });
}

const ESTILOS = {
  exito: { icono: CheckCircle2, color: 'text-menta-500', fondo: 'bg-menta-50', barra: 'bg-menta-400', titulo: '¡Listo!' },
  error: { icono: XCircle, color: 'text-chicle-600', fondo: 'bg-chicle-50', barra: 'bg-chicle-400', titulo: 'Ups…' },
  info: { icono: Info, color: 'text-lavanda-500', fondo: 'bg-lavanda-50', barra: 'bg-lavanda-400', titulo: 'Para tener en cuenta' },
  aviso: { icono: AlertTriangle, color: 'text-durazno-500', fondo: 'bg-durazno-50', barra: 'bg-durazno-400', titulo: 'Atención' },
};

function Toast({ toast, onCerrar }) {
  const estilo = ESTILOS[toast.tipo] || ESTILOS.info;
  const Icono = estilo.icono;

  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  useEffect(() => {
    const t = setTimeout(() => cerrarRef.current(), toast.duracion);
    return () => clearTimeout(t);
  }, [toast.duracion]);

  return (
    <div
      role={toast.tipo === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto relative w-full overflow-hidden rounded-2xl border border-tinta-100 bg-white/95 shadow-flotante backdrop-blur animate-toast-in"
    >
      <div className="flex items-start gap-3 p-3.5 pr-10">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${estilo.fondo}`}>
          <Icono className={`h-5 w-5 ${estilo.color}`} />
        </span>
        <div className="min-w-0 pt-0.5">
          <p className="font-display text-sm font-semibold text-tinta">{toast.titulo || estilo.titulo}</p>
          {toast.mensaje && <p className="mt-0.5 text-[13px] leading-snug text-tinta-500 break-words">{toast.mensaje}</p>}
        </div>
      </div>
      <button onClick={onCerrar} aria-label="Cerrar" className="absolute right-2 top-2 rounded-lg p-1.5 text-tinta-300 transition hover:bg-tinta-50 hover:text-tinta">
        <X className="h-4 w-4" />
      </button>
      <span className={`absolute bottom-0 left-0 h-1 ${estilo.barra}`} style={{ animation: `barra-toast ${toast.duracion}ms linear forwards` }} />
    </div>
  );
}

function Dialogo({ dialogo, onCerrar }) {
  const responder = (valor) => { dialogo.resolver(valor); onCerrar(); };

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') { dialogo.resolver(false); onCerrar(); } };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [dialogo, onCerrar]);

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-tinta-900/40 p-4 backdrop-blur-sm animate-fade-in sm:items-center" onClick={() => responder(false)}>
      <div onClick={(e) => e.stopPropagation()} className="relative w-full max-w-sm rounded-4xl border border-tinta-100 bg-white p-6 text-center shadow-flotante animate-zoom-in">
        <span className={`washi ${dialogo.peligro ? 'washi-chicle' : 'washi-lavanda'} -top-3 left-1/2 -translate-x-1/2 rotate-[-3deg]`} />
        <div className={`mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl ${dialogo.peligro ? 'bg-chicle-50 text-chicle-600' : 'bg-lavanda-50 text-lavanda-500'}`}>
          {dialogo.peligro ? <AlertTriangle className="h-7 w-7" /> : <Info className="h-7 w-7" />}
        </div>
        <h3 className="font-display text-lg font-semibold text-tinta">{dialogo.titulo}</h3>
        {dialogo.mensaje && <p className="mt-1.5 text-sm text-tinta-500">{dialogo.mensaje}</p>}
        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <button onClick={() => responder(false)} className="btn-fantasma border border-tinta-100">{dialogo.textoCancelar}</button>
          <button autoFocus onClick={() => responder(true)} className={dialogo.peligro ? 'btn bg-chicle-600 text-white hover:bg-chicle-700' : 'btn-primario'}>
            {dialogo.textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Contenedor global: se monta una vez en App. */
export default function Notificaciones() {
  const [toasts, setToasts] = useState([]);
  const [dialogos, setDialogos] = useState([]);

  useEffect(() => {
    const oyente = (evento) => {
      if (evento.accion === 'toast') setToasts((prev) => [...prev.slice(-3), evento.toast]);
      if (evento.accion === 'confirmar') setDialogos((prev) => [...prev, evento.dialogo]);
    };
    oyentes.push(oyente);
    return () => { oyentes = oyentes.filter((fn) => fn !== oyente); };
  }, []);

  return (
    <>
      <style>{'@keyframes barra-toast { from { width: 100% } to { width: 0% } }'}</style>
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[130] mx-auto flex w-full max-w-sm flex-col gap-2 px-3 sm:right-4 sm:left-auto sm:top-4 sm:mx-0" aria-live="polite">
        {toasts.map((t) => (
          <Toast key={t.id} toast={t} onCerrar={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} />
        ))}
      </div>
      {dialogos.slice(0, 1).map((d) => (
        <Dialogo key={d.id} dialogo={d} onCerrar={() => setDialogos((prev) => prev.filter((x) => x.id !== d.id))} />
      ))}
    </>
  );
}

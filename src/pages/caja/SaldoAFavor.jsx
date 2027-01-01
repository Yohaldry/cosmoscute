// Saldo a favor en la Caja: tarjeta verde del resumen y selector para pagar un pedido con él.
import { useState } from 'react';
import { Sparkles, ChevronDown } from 'lucide-react';
import { pesos } from '../../lib/finanzas';
import { DIAS_SALDO_A_FAVOR, fechaCortaDia } from '../../lib/saldoAFavor';

/** Tarjeta verde del Arqueo con cada saldo a favor, lo usado y cuándo pasa a su cuenta. */
export function TarjetaSaldoAFavor({ saldos }) {
  const [abierto, setAbierto] = useState(false);
  const activos = saldos.filter((s) => s.estado !== 'pasado' && s.disponible > 0);
  const historial = saldos.filter((s) => s.estado === 'pasado' || s.disponible <= 0).slice(0, 6);
  if (!activos.length && !historial.length) return null;
  const total = activos.reduce((a, s) => a + s.disponible, 0);
  return (
    <section className="overflow-hidden rounded-4xl border-2 border-menta-200 bg-gradient-to-br from-menta-50 to-white">
      <button type="button" onClick={() => setAbierto(!abierto)} className="flex w-full items-center gap-3 p-4 text-left sm:p-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-menta-100 text-menta-600"><Sparkles className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold text-tinta">Saldo a favor</span>
          <span className="block text-xs text-tinta-500">{activos.length ? `Plata que sobró en cierres y aún no se sabe de qué venta es. Úsala para pagar pedidos o pasa sola a su cuenta a los ${DIAS_SALDO_A_FAVOR} días.` : 'No tienes saldo a favor pendiente.'}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-display text-2xl font-bold text-menta-600">+{pesos(total)}</span>
          <ChevronDown className={`ml-auto h-4 w-4 text-tinta-300 transition ${abierto ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {abierto && (
        <div className="space-y-2 border-t-2 border-menta-100 p-4 pt-3 sm:px-5">
          {activos.map((s) => (
            <div key={s.id} className="rounded-3xl bg-white p-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-tinta">{s.cuenta} · cierre del {fechaCortaDia(s.dia)}</p>
                  {s.justificacion && <p className="text-xs text-tinta-500">💬 {s.justificacion}</p>}
                </div>
                <p className="shrink-0 font-display text-lg font-bold text-menta-600">+{pesos(s.disponible)}</p>
              </div>
              {s.usos.length > 0 && <p className="mt-1 text-[11px] text-tinta-400">Usado en {s.usos.map((u) => `${u.numero || 'pedido'} (${pesos(u.valor)})`).join(', ')} · de {pesos(s.valor)}</p>}
              <p className={`mt-1 text-[11px] font-bold ${s.dias <= 5 ? 'text-durazno-500' : 'text-tinta-300'}`}>{s.dias > 0 ? `Pasa a ${s.cuenta} en ${s.dias} ${s.dias === 1 ? 'día' : 'días'} si no se usa` : `Pasa a ${s.cuenta} hoy`}</p>
            </div>
          ))}
          {historial.length > 0 && (
            <div className="pt-1">
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-tinta-300">Ya resueltos</p>
              <ul className="space-y-1 text-xs">
                {historial.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2 rounded-2xl bg-white/70 px-3 py-1.5">
                    <span className="min-w-0 truncate text-tinta-500">{s.cuenta} · {fechaCortaDia(s.dia)} · {s.estado === 'pasado' ? `pasó a la cuenta ${pesos(s.pasado?.valor || 0)}` : `usado en ${s.usos.map((u) => u.numero).join(', ')}`}</span>
                    <span className="shrink-0 font-bold text-tinta">{pesos(s.valor)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Opción (que se puede elegir o no) para pagar con saldo a favor.
 * valor: { sobranteId, valor } o null.
 */
export function OpcionSaldoAFavor({ saldos, total, valor, onCambiar }) {
  const activos = saldos.filter((s) => s.estado !== 'pasado' && s.disponible > 0);
  if (!activos.length || !(total > 0)) return null;
  return (
    <div className="space-y-1.5 rounded-2xl border-2 border-dashed border-menta-200 bg-menta-50/60 p-2.5 text-left">
      <p className="text-[11px] font-extrabold uppercase tracking-wider text-menta-600">💚 ¿Pagar con saldo a favor? (opcional)</p>
      {activos.map((s) => {
        const usa = Math.min(s.disponible, total);
        const elegido = valor?.sobranteId === s.id;
        return (
          <button key={s.id} type="button" onClick={() => onCambiar(elegido ? null : { sobranteId: s.id, valor: usa, cuenta: s.cuenta })}
            className={`flex w-full items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-2 text-left text-xs transition ${elegido ? 'border-menta-500 bg-white' : 'border-transparent bg-white/70 hover:border-menta-200'}`}>
            <span className="min-w-0">
              <span className="block font-bold text-tinta">{elegido ? '✓ ' : ''}{s.cuenta} · {pesos(s.disponible)} disponibles</span>
              <span className="block truncate text-[10px] text-tinta-400">Cierre del {fechaCortaDia(s.dia)}{s.justificacion ? ` · ${s.justificacion}` : ''}</span>
            </span>
            <span className="shrink-0 font-bold text-menta-600">usa {pesos(usa)}</span>
          </button>
        );
      })}
      {valor && valor.valor < total && <p className="text-[10px] font-bold text-durazno-500">El saldo a favor cubre {pesos(valor.valor)}. Elige la cuenta para los {pesos(total - valor.valor)} que faltan.</p>}
      {valor && valor.valor >= total && <p className="text-[10px] font-bold text-menta-600">El saldo a favor cubre todo el pedido.</p>}
    </div>
  );
}

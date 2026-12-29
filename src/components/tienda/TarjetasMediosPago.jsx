// Tarjetas de los medios de pago (tienda pública y vista previa del admin).
import { useState } from 'react';
import { Copy, Check, QrCode, Download, X } from 'lucide-react';
import { TIPOS_PAGO } from '../../lib/mediosPago';
import { optimizarImg } from '../../lib/cloudinary';

function BotonCopiar({ valor, texto = 'Copiar' }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    // Números de celular o cuenta se copian solo con los dígitos, para pegarlos directo en la app del banco
    const limpio = /^[\d\s.\-+()]+$/.test(String(valor).trim()) ? String(valor).replace(/\D/g, '') : String(valor).trim();
    try { await navigator.clipboard.writeText(limpio); } catch {
      const t = document.createElement('textarea'); t.value = limpio; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch { /* sin portapapeles */ }
      t.remove();
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1800);
  };
  return (
    <button type="button" onClick={copiar} className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition active:scale-95 ${copiado ? 'bg-menta-500 text-white' : 'bg-tinta text-white hover:bg-tinta-700'}`}>
      {copiado ? <><Check className="h-3.5 w-3.5" /> ¡Copiado!</> : <><Copy className="h-3.5 w-3.5" /> {texto}</>}
    </button>
  );
}

function VerQR({ m, onClose }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-5" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-noche/70 backdrop-blur-sm" onClick={onClose} aria-label="Cerrar" />
      <div className="relative w-full max-w-sm rounded-4xl border-2 border-tinta bg-white p-5 text-center shadow-flotante animate-zoom-in">
        <button onClick={onClose} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-xl bg-tinta-50" aria-label="Cerrar"><X className="h-4 w-4" /></button>
        <p className="font-display text-lg font-bold text-tinta">{TIPOS_PAGO[m.tipo].emoji} {m.nombre || TIPOS_PAGO[m.tipo].titulo}</p>
        {m.titular && <p className="text-xs text-tinta-400">A nombre de {m.titular}</p>}
        <img src={m.qr} alt={`Código QR de ${m.nombre}`} className="mx-auto mt-3 w-full max-w-[280px] rounded-3xl border-2 border-tinta-50 bg-white p-2" />
        <p className="mt-2 text-xs text-tinta-400">Escanéalo desde la app de tu banco, o guárdalo y súbelo en la app.</p>
        <a href={m.qr} download={`QR-${(m.nombre || 'cosmos').replace(/\s+/g, '-')}.png`} target="_blank" rel="noopener noreferrer" className="btn-primario mt-3 w-full py-3"><Download className="h-4 w-4" /> Guardar QR</a>
      </div>
    </div>
  );
}

/** Una tarjeta por medio de pago. `compacto` para el carrito. */
export default function TarjetasMediosPago({ metodos = [], compacto = false }) {
  const [qrAbierto, setQrAbierto] = useState(null);
  if (!metodos.length) return null;
  return (
    <>
      <div className={compacto ? 'space-y-2.5' : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'}>
        {metodos.map((m, i) => {
          const t = TIPOS_PAGO[m.tipo] || TIPOS_PAGO.otro;
          return (
            <article key={m.id} className="overflow-hidden rounded-3xl border-2 border-tinta bg-white text-left shadow-sticker-sm animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
              <div className={`relative flex items-center gap-3 overflow-hidden bg-gradient-to-br ${t.fondo} ${t.texto} ${compacto ? 'px-3.5 py-2.5' : 'px-4 py-3.5'}`}>
                <span className="pointer-events-none absolute -right-4 -top-6 text-7xl opacity-15" aria-hidden="true">✦</span>
                <span className={`grid shrink-0 place-items-center rounded-2xl bg-white/90 ${compacto ? 'h-9 w-9 text-lg' : 'h-11 w-11 text-2xl'}`}>{t.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate font-display font-bold leading-tight ${compacto ? 'text-base' : 'text-lg'}`}>{m.nombre || t.titulo}</p>
                  {m.titular && <p className="truncate text-xs opacity-85">A nombre de {m.titular}</p>}
                </div>
                {m.qr && !compacto && (
                  <button type="button" onClick={() => setQrAbierto(m)} className="shrink-0 rounded-xl bg-white p-1 shadow-sm" aria-label="Ver código QR">
                    <img src={optimizarImg(m.qr, 120)} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  </button>
                )}
              </div>
              <div className={`space-y-2.5 ${compacto ? 'p-3' : 'p-4'}`}>
                {m.numero && (
                  <div className="flex items-center gap-2 rounded-2xl bg-papel p-2 pl-3">
                    <div className="min-w-0 flex-1">
                      {m.tipoCuenta && <p className="text-[10px] font-bold uppercase tracking-wide text-tinta-300">{m.tipoCuenta}</p>}
                      <p className="break-all font-mono text-base font-bold tracking-wide text-tinta">{m.numero}</p>
                    </div>
                    <BotonCopiar valor={m.numero} />
                  </div>
                )}
                {m.documento && (
                  <div className="flex items-center gap-2 rounded-2xl bg-papel p-2 pl-3">
                    <div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-tinta-300">Documento</p><p className="break-all font-mono text-sm font-bold text-tinta">{m.documento}</p></div>
                    <BotonCopiar valor={m.documento} />
                  </div>
                )}
                {m.qr && (
                  <button type="button" onClick={() => setQrAbierto(m)} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-lavanda-300 bg-lavanda-50 py-2.5 text-sm font-bold text-lavanda-600 transition hover:bg-lavanda-100">
                    <QrCode className="h-4 w-4" /> Ver código QR
                  </button>
                )}
                {m.nota && <p className="text-xs leading-relaxed text-tinta-500">💬 {m.nota}</p>}
              </div>
            </article>
          );
        })}
      </div>
      {qrAbierto && <VerQR m={qrAbierto} onClose={() => setQrAbierto(null)} />}
    </>
  );
}

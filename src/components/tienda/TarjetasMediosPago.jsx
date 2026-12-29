// Tarjetas de los medios de pago (tienda pública y vista previa del admin).
import { useState } from 'react';
import { Copy, Check, QrCode, Download, X } from 'lucide-react';
import { TIPOS_PAGO } from '../../lib/mediosPago';
import { optimizarImg } from '../../lib/cloudinary';

function BotonCopiar({ valor, texto = 'Copiar', ancho = false }) {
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
    <button type="button" onClick={copiar} className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl font-extrabold transition active:scale-95 ${ancho ? 'w-full px-2 py-1.5 text-[11px] sm:w-auto sm:px-3 sm:py-2 sm:text-xs' : 'px-3 py-2 text-xs'} ${copiado ? 'bg-menta-500 text-white' : 'bg-tinta text-white hover:bg-tinta-700'}`}>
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
      <div className={compacto ? 'space-y-2.5' : 'grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3'}>
        {metodos.map((m, i) => {
          const t = TIPOS_PAGO[m.tipo] || TIPOS_PAGO.otro;
          // En el celular (página completa) cada tarjeta va en 2 columnas: encabezado centrado y botones a lo ancho
          const mini = !compacto;
          return (
            <article key={m.id} className={`flex flex-col overflow-hidden border-2 border-tinta bg-white text-left shadow-sticker-sm animate-fade-up ${mini ? 'rounded-2xl sm:rounded-3xl' : 'rounded-3xl'}`} style={{ animationDelay: `${i * 60}ms` }}>
              <div className={`relative flex overflow-hidden bg-gradient-to-br ${t.fondo} ${t.texto} ${compacto ? 'items-center gap-3 px-3.5 py-2.5' : 'flex-col items-center gap-1.5 px-2 py-3 text-center sm:flex-row sm:gap-3 sm:px-4 sm:py-3.5 sm:text-left'}`}>
                <span className="pointer-events-none absolute -right-4 -top-6 text-7xl opacity-15" aria-hidden="true">✦</span>
                <span className={`grid shrink-0 place-items-center rounded-2xl bg-white/90 ${compacto ? 'h-9 w-9 text-lg' : 'h-10 w-10 text-xl sm:h-11 sm:w-11 sm:text-2xl'}`}>{t.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className={`font-display font-bold leading-tight ${compacto ? 'truncate text-base' : 'line-clamp-2 text-sm sm:truncate sm:text-lg'}`}>{m.nombre || t.titulo}</p>
                  {m.titular && <p className={`opacity-85 ${compacto ? 'truncate text-xs' : 'line-clamp-2 text-[10px] leading-tight sm:truncate sm:text-xs'}`}>A nombre de {m.titular}</p>}
                </div>
                {m.qr && mini && (
                  <button type="button" onClick={() => setQrAbierto(m)} className="hidden shrink-0 rounded-xl bg-white p-1 shadow-sm sm:block" aria-label="Ver código QR">
                    <img src={optimizarImg(m.qr, 120)} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  </button>
                )}
              </div>
              <div className={`flex flex-1 flex-col ${compacto ? 'space-y-2.5 p-3' : 'gap-2 p-2 sm:gap-2.5 sm:p-4'}`}>
                {[m.numero && { etiqueta: m.tipoCuenta, valor: m.numero, grande: true }, m.documento && { etiqueta: 'Documento', valor: m.documento }].filter(Boolean).map((d) => (
                  <div key={d.etiqueta + d.valor} className={`rounded-2xl bg-papel ${mini ? 'flex flex-col gap-1.5 p-2 sm:flex-row sm:items-center sm:gap-2 sm:pl-3' : 'flex items-center gap-2 p-2 pl-3'}`}>
                    <div className={`min-w-0 flex-1 ${mini ? 'text-center sm:text-left' : ''}`}>
                      {d.etiqueta && <p className="text-[9px] font-bold uppercase tracking-wide text-tinta-300 sm:text-[10px]">{d.etiqueta}</p>}
                      <p className={`break-all font-mono font-bold tracking-wide text-tinta ${d.grande ? (mini ? 'text-[13px] sm:text-base' : 'text-base') : (mini ? 'text-xs sm:text-sm' : 'text-sm')}`}>{d.valor}</p>
                    </div>
                    <BotonCopiar valor={d.valor} ancho={mini} />
                  </div>
                ))}
                {m.qr && (
                  <button type="button" onClick={() => setQrAbierto(m)} className={`flex w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-lavanda-300 bg-lavanda-50 font-bold text-lavanda-600 transition hover:bg-lavanda-100 ${mini ? 'py-1.5 text-[11px] sm:py-2.5 sm:text-sm' : 'py-2.5 text-sm'}`}>
                    <QrCode className="h-4 w-4" /> Ver QR
                  </button>
                )}
                {m.nota && <p className={`leading-snug text-tinta-500 ${mini ? 'mt-auto text-[10px] sm:text-xs' : 'text-xs'}`}>💬 {m.nota}</p>}
              </div>
            </article>
          );
        })}
      </div>
      {qrAbierto && <VerQR m={qrAbierto} onClose={() => setQrAbierto(null)} />}
    </>
  );
}

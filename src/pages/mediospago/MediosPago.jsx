// Admin › Medios de pago: los medios que ven los clientes en la tienda (/medios-de-pago y al terminar un pedido).
import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { CreditCard, Plus, Trash2, ChevronUp, ChevronDown, Eye, EyeOff, Save, ImagePlus, Loader2, ExternalLink, X } from 'lucide-react';
import { TIPOS_PAGO, DOC_MEDIOS_PAGO, normalizarMedios, nuevoMedio, mediosPublicos } from '../../lib/mediosPago';
import { subirImagen } from '../../lib/cloudinary';
import { notificar, confirmar } from '../../components/ui/Notificaciones';
import TarjetasMediosPago from '../../components/tienda/TarjetasMediosPago';

const TIPOS_CUENTA = ['Ahorros', 'Corriente', 'Depósito electrónico', ''];

function Campo({ etiqueta, ...props }) {
  return <label className="block"><span className="etiqueta">{etiqueta}</span><input className="campo" {...props} /></label>;
}

function EditorMedio({ m, i, total, onCambiar, onMover, onQuitar }) {
  const t = TIPOS_PAGO[m.tipo];
  const [subiendo, setSubiendo] = useState(false);
  const cambiar = (campo) => (e) => onCambiar({ ...m, [campo]: e.target.value });
  const subirQR = async (archivo) => {
    if (!archivo) return;
    setSubiendo(true);
    try {
      // El QR se sube tal cual (sin comprimir) para que siga siendo fácil de escanear
      const url = await subirImagen(archivo);
      onCambiar({ ...m, qr: url });
    } catch (e) {
      console.error(e);
      notificar.error('No se pudo subir el QR. Intenta de nuevo.');
    } finally { setSubiendo(false); }
  };
  return (
    <div className={`overflow-hidden rounded-3xl border-2 ${m.activo ? 'border-tinta' : 'border-tinta-100 opacity-70'} bg-white`}>
      <div className={`flex items-center gap-2 bg-gradient-to-r ${t.fondo} ${t.texto} px-3 py-2`}>
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/90 text-base">{t.emoji}</span>
        <select value={m.tipo} onChange={(e) => onCambiar({ ...m, tipo: e.target.value, nombre: m.nombre === TIPOS_PAGO[m.tipo].titulo || !m.nombre ? TIPOS_PAGO[e.target.value].titulo : m.nombre })}
          className="min-w-0 flex-1 rounded-xl border-0 bg-white/90 px-2 py-1.5 text-sm font-bold text-tinta" aria-label="Tipo de medio de pago">
          {Object.entries(TIPOS_PAGO).map(([id, x]) => <option key={id} value={id}>{x.emoji} {x.titulo}</option>)}
        </select>
        <button type="button" onClick={() => onMover(-1)} disabled={i === 0} className="grid h-8 w-8 place-items-center rounded-xl bg-white/90 text-tinta disabled:opacity-30" aria-label="Subir"><ChevronUp className="h-4 w-4" /></button>
        <button type="button" onClick={() => onMover(1)} disabled={i === total - 1} className="grid h-8 w-8 place-items-center rounded-xl bg-white/90 text-tinta disabled:opacity-30" aria-label="Bajar"><ChevronDown className="h-4 w-4" /></button>
        <button type="button" onClick={() => onCambiar({ ...m, activo: !m.activo })} className="grid h-8 w-8 place-items-center rounded-xl bg-white/90 text-tinta" aria-label={m.activo ? 'Ocultar en la tienda' : 'Mostrar en la tienda'} title={m.activo ? 'Visible en la tienda' : 'Oculto en la tienda'}>{m.activo ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
        <button type="button" onClick={onQuitar} className="grid h-8 w-8 place-items-center rounded-xl bg-white/90 text-rose-500" aria-label="Eliminar"><Trash2 className="h-4 w-4" /></button>
      </div>
      <div className="grid gap-3 p-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre que ven los clientes" value={m.nombre} onChange={cambiar('nombre')} placeholder={t.titulo} />
        <Campo etiqueta="Titular (a nombre de)" value={m.titular} onChange={cambiar('titular')} placeholder="Ej. Cosmos Cute / Carolina Torres" />
        {m.tipo !== 'efectivo' && <Campo etiqueta={t.campoNumero || 'Número'} value={m.numero} onChange={cambiar('numero')} placeholder={m.tipo === 'nequi' || m.tipo === 'daviplata' ? '300 000 0000' : 'Lo que el cliente copia'} />}
        {['bancolombia', 'banco'].includes(m.tipo) && (
          <label className="block"><span className="etiqueta">Tipo de cuenta</span>
            <select value={m.tipoCuenta} onChange={cambiar('tipoCuenta')} className="campo">{TIPOS_CUENTA.map((x) => <option key={x} value={x}>{x || 'Sin indicar'}</option>)}</select>
          </label>
        )}
        {m.tipo === 'banco' && <Campo etiqueta="Banco" value={m.nombre} onChange={cambiar('nombre')} placeholder="Ej. Banco de Bogotá" />}
        {['bancolombia', 'banco', 'llave'].includes(m.tipo) && <Campo etiqueta="Documento del titular (opcional)" value={m.documento} onChange={cambiar('documento')} placeholder="C.C. o NIT" />}
        <label className="block sm:col-span-2"><span className="etiqueta">Nota para el cliente (opcional)</span>
          <textarea value={m.nota} onChange={cambiar('nota')} rows={2} className="campo" placeholder={m.tipo === 'efectivo' ? 'Ej. Pagas al recibir tu pedido en Bogotá' : 'Ej. Envía el comprobante por WhatsApp'} />
        </label>
        <div className="sm:col-span-2">
          <span className="etiqueta">Código QR (opcional)</span>
          <div className="flex items-center gap-3">
            {m.qr ? <img src={m.qr} alt="QR" className="h-20 w-20 rounded-2xl border-2 border-tinta-50 object-contain" /> : <span className="grid h-20 w-20 place-items-center rounded-2xl border-2 border-dashed border-tinta-100 text-2xl">📱</span>}
            <div className="flex flex-wrap gap-2">
              <label className="btn-suave cursor-pointer py-2 text-sm">
                {subiendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {m.qr ? 'Cambiar QR' : 'Subir QR'}
                <input type="file" accept="image/*" className="hidden" disabled={subiendo} onChange={(e) => { subirQR(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              {m.qr && <button type="button" onClick={() => onCambiar({ ...m, qr: '' })} className="btn-suave py-2 text-sm text-rose-500"><X className="h-4 w-4" /> Quitar</button>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MediosPago() {
  const [cfg, setCfg] = useState(null);
  const [original, setOriginal] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [elegirTipo, setElegirTipo] = useState(false);

  useEffect(() => {
    getDoc(doc(db, ...DOC_MEDIOS_PAGO)).then((s) => {
      const d = normalizarMedios(s.exists() ? s.data() : {});
      setCfg(d); setOriginal(JSON.stringify(d));
    }).catch((e) => { console.error(e); notificar.error('No se pudieron cargar los medios de pago.'); setCfg(normalizarMedios({})); });
  }, []);

  const cambios = cfg && JSON.stringify(cfg) !== original;
  const publicos = useMemo(() => (cfg ? mediosPublicos(cfg) : []), [cfg]);
  const setMetodos = (fn) => setCfg((c) => ({ ...c, metodos: fn(c.metodos) }));

  const agregar = (tipo) => { setMetodos((l) => [...l, nuevoMedio(tipo)]); setElegirTipo(false); };
  const mover = (i, d) => setMetodos((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const quitar = async (i) => {
    if (!(await confirmar({ titulo: '¿Eliminar este medio de pago?', mensaje: 'Dejará de verse en la tienda cuando guardes.', textoConfirmar: 'Sí, eliminar', peligro: true }))) return;
    setMetodos((l) => l.filter((_, j) => j !== i));
  };
  const guardar = async () => {
    const sinDato = cfg.metodos.filter((m) => m.activo && m.tipo !== 'efectivo' && !m.numero && !m.qr);
    if (sinDato.length) return notificar.aviso(`A "${sinDato[0].nombre || TIPOS_PAGO[sinDato[0].tipo].titulo}" le falta el número o el QR.`);
    setGuardando(true);
    try {
      const datos = { mensaje: cfg.mensaje.trim(), metodos: cfg.metodos.map((m) => ({ ...m, nombre: m.nombre.trim(), numero: m.numero.trim() })) };
      await setDoc(doc(db, ...DOC_MEDIOS_PAGO), { ...datos, actualizado: serverTimestamp() });
      setOriginal(JSON.stringify({ ...cfg, ...datos })); setCfg((c) => ({ ...c, ...datos }));
      notificar.exito('¡Medios de pago publicados en la tienda! 💳');
    } catch (e) {
      console.error(e); notificar.error('No se pudieron guardar los medios de pago.');
    } finally { setGuardando(false); }
  };

  if (!cfg) return <div className="flex flex-1 items-center justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-lavanda-500" /></div>;

  return (
    <div className="scroll-suave flex flex-1 flex-col overflow-y-auto bg-white">
      <div className="relative shrink-0 overflow-hidden bg-galaxia px-4 pb-4 pt-5 text-white sm:px-6">
        <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lavanda-400/30 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-lavanda-200">Cosmos Cute · tienda</p>
            <h2 className="mt-1 flex items-center gap-2 font-display text-2xl font-bold"><CreditCard className="h-6 w-6" /> Medios de pago</h2>
            <p className="text-sm text-lavanda-100/80">Lo que configures aquí lo ven los clientes en la tienda y al terminar su pedido.</p>
          </div>
          <a href="/medios-de-pago" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-2xl bg-white/15 px-3 py-2 text-sm font-bold hover:bg-white/25"><ExternalLink className="h-4 w-4" /> Ver en la tienda</a>
        </div>
      </div>

      <div className="grid gap-5 p-3 pb-28 sm:p-5 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="min-w-0 space-y-3">
          {cfg.metodos.length === 0 && <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-6 text-center text-sm text-tinta-400">Aún no tienes medios de pago. Agrega el primero 👇</p>}
          {cfg.metodos.map((m, i) => (
            <EditorMedio key={m.id} m={m} i={i} total={cfg.metodos.length}
              onCambiar={(nuevo) => setMetodos((l) => l.map((x) => (x.id === m.id ? nuevo : x)))}
              onMover={(d) => mover(i, d)} onQuitar={() => quitar(i)} />
          ))}
          {elegirTipo ? (
            <div className="rounded-3xl border-2 border-dashed border-lavanda-300 bg-lavanda-50 p-3">
              <p className="mb-2 text-sm font-bold text-tinta">¿Qué medio quieres agregar?</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Object.entries(TIPOS_PAGO).map(([id, x]) => (
                  <button key={id} type="button" onClick={() => agregar(id)} className={`rounded-2xl bg-gradient-to-br ${x.fondo} ${x.texto} px-2 py-3 text-sm font-bold shadow-sm transition hover:-translate-y-0.5`}>{x.emoji} {x.titulo}</button>
                ))}
              </div>
              <button type="button" onClick={() => setElegirTipo(false)} className="mt-2 text-xs font-bold text-tinta-400">Cancelar</button>
            </div>
          ) : (
            <button type="button" onClick={() => setElegirTipo(true)} className="flex w-full items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-lavanda-300 py-4 font-bold text-lavanda-600 hover:bg-lavanda-50"><Plus className="h-5 w-5" /> Agregar medio de pago</button>
          )}
          <label className="block"><span className="etiqueta">Mensaje para los clientes (debajo de los medios)</span>
            <textarea value={cfg.mensaje} onChange={(e) => setCfg((c) => ({ ...c, mensaje: e.target.value }))} rows={2} className="campo" placeholder="Ej. Cuando pagues, envíanos el comprobante por WhatsApp con tu número de pedido para despacharlo 💜" />
          </label>
        </div>

        <div className="min-w-0 lg:sticky lg:top-0 lg:self-start">
          <p className="mb-2 font-display font-bold text-tinta">👀 Así lo ven los clientes</p>
          <div className="rounded-3xl bg-gradient-to-br from-lavanda-50 to-chicle-50 p-3">
            {publicos.length ? <TarjetasMediosPago metodos={publicos} compacto /> : <p className="p-6 text-center text-sm text-tinta-400">No hay medios visibles todavía.</p>}
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 mt-auto flex items-center justify-between gap-3 border-t border-tinta-50 bg-white/95 px-4 py-3 backdrop-blur">
        <p className="text-xs font-bold text-tinta-400">{cambios ? '● Tienes cambios sin guardar' : '✓ Todo guardado'}</p>
        <button type="button" onClick={guardar} disabled={!cambios || guardando} className="btn-primario py-2.5 disabled:opacity-50">{guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar y publicar</button>
      </div>
    </div>
  );
}

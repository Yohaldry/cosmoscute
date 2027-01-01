// Mayoristas y dropshipping: postulaciones, socios (con su historial y pagos), precios especiales y términos.
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, doc, updateDoc, setDoc, getDoc, getDocs, query, where, addDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Handshake, Package, Check, X, Search, Save, Wallet, ChevronDown, Users, FileText, Tags, Store, Landmark, Eye, Percent, Upload, Receipt, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import { imprimirReporte } from '../../lib/reporte';
import HojaModal from '../../components/ui/HojaModal';
import { notificar, confirmar } from '../../components/ui/Notificaciones';
import { optimizarImg, comprimirImagen } from '../../lib/cloudinary';
import { numeroDePedido } from '../../lib/numeroPedido';
import { correoSocioAprobado } from '../../lib/correos';
import { eliminarSocio, pendientesDeSocio } from '../../lib/eliminarSocio';
import { gananciaPedido, infoEstado, estaEnCurso, estaEntregado, fechaDe, MINIMO_MAYORISTA, abrirArchivo, PEDIDOS_PARA_BONO } from '../../lib/sociosComun';

const pesos = (n) => `$${Math.round(Number(n) || 0).toLocaleString('es-CO')}`;
const num = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0;
const precioWeb = (p) => {
  const precio = Number(p.precio) || 0;
  const pct = Number(p.porcentajeDescuento) || 0;
  return pct > 0 ? (Number(p.descuento) > 0 ? Number(p.descuento) : Math.round(precio * (1 - pct / 100))) : precio;
};

function useColeccion(nombre) {
  const [lista, setLista] = useState(null);
  useEffect(() => onSnapshot(collection(db, nombre), (s) => setLista(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setLista([])), [nombre]);
  return lista;
}

function Avatar({ foto, nombre, className = 'h-12 w-12' }) {
  return foto
    ? <img src={optimizarImg(foto, 120)} alt="" className={`${className} shrink-0 rounded-full object-cover`} />
    : <span className={`${className} grid shrink-0 place-items-center rounded-full bg-lavanda-100 font-bold text-lavanda-600`}>{String(nombre || '?').charAt(0)}</span>;
}

const ETIQUETA = { mayorista: ['📦 Mayorista', 'bg-durazno-100 text-durazno-500'], dropshipping: ['🚀 Dropshipping', 'bg-lavanda-100 text-lavanda-600'] };

/* ───────── Eliminar definitivamente ───────── */
function BotonEliminar({ uid, nombre, precios, className = '' }) {
  const [ocupado, setOcupado] = useState(false);
  const eliminar = async () => {
    setOcupado(true);
    try {
      const { enCurso, saldo } = await pendientesDeSocio(uid, precios);
      const alertas = [enCurso && `${enCurso} pedido${enCurso === 1 ? '' : 's'} sin entregar`, saldo && `${pesos(saldo)} de ganancias sin pagar`].filter(Boolean);
      const ok = await confirmar({
        titulo: `¿Eliminar a ${nombre} para siempre?`,
        mensaje: `${alertas.length ? `⚠️ Tiene ${alertas.join(' y ')}. ` : ''}Se borran su cuenta y correo de acceso, su perfil, todas sus postulaciones (mayorista y dropshipping), su tienda y sus datos bancarios. Sus pedidos y pagos se conservan en tu contabilidad. No se puede deshacer.`,
        textoConfirmar: 'Eliminar', peligro: true,
      });
      if (ok) {
        await eliminarSocio(uid);
        notificar.exito(`${nombre} se eliminó por completo.`);
      }
    } catch (e) {
      notificar.error(e?.code ? 'No se pudo eliminar. Revisa tu conexión e intenta de nuevo.' : e.message);
    }
    setOcupado(false);
  };
  return (
    <button onClick={eliminar} disabled={ocupado} className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-chicle-50 px-3 py-1.5 text-xs font-bold text-chicle-600 disabled:opacity-50 ${className}`}>
      <Trash2 className="h-3.5 w-3.5" /> {ocupado ? 'Un momento…' : 'Eliminar definitivamente'}
    </button>
  );
}

/* ───────── Postulaciones ───────── */
function Solicitudes({ solicitudes, precios }) {
  const [ver, setVer] = useState('pendiente');
  const lista = (solicitudes || []).filter((s) => s.estado === ver).sort((a, b) => fechaDe({ fechaCreacion: b.fecha }) - fechaDe({ fechaCreacion: a.fecha }));

  const decidir = async (s, aprobar) => {
    const ok = await confirmar({
      titulo: aprobar ? `¿Aprobar a ${s.nombre} como ${s.tipo}?` : `¿Rechazar la postulación de ${s.nombre}?`,
      mensaje: aprobar ? 'Tendrá acceso a su panel con los precios especiales.' : 'Podrá volver a postularse más adelante.',
      textoConfirmar: aprobar ? 'Aprobar' : 'Rechazar', peligro: !aprobar,
    });
    if (!ok) return;
    try {
      await updateDoc(doc(db, 'solicitudes', s.id), { estado: aprobar ? 'aprobada' : 'rechazada', fechaRevision: serverTimestamp() });
      if (aprobar) await setDoc(doc(db, 'clientes', s.uid), { [s.tipo === 'mayorista' ? 'mayorista' : 'dropshipper']: true }, { merge: true });
      if (aprobar) correoSocioAprobado(s.tipo, s);
      notificar.exito(aprobar ? `${s.nombre} ya es ${s.tipo === 'mayorista' ? 'mayorista' : 'dropshipper'} ✨ Le enviamos un correo de bienvenida.` : 'Postulación rechazada.');
    } catch {
      notificar.error('No se pudo guardar la decisión.');
    }
  };

  return (
    <>
      <div className="mb-4 flex gap-2">
        {[['pendiente', 'Por revisar'], ['aprobada', 'Aprobadas'], ['rechazada', 'Rechazadas']].map(([id, t]) => (
          <button key={id} onClick={() => setVer(id)} className={`rounded-full border px-3 py-1.5 text-xs font-extrabold ${ver === id ? 'border-lavanda-500 bg-lavanda-500 text-white' : 'border-tinta-100 bg-white text-tinta-500'}`}>
            {t} {(solicitudes || []).filter((s) => s.estado === id).length}
          </button>
        ))}
      </div>
      {solicitudes === null ? <div className="esqueleto h-32" /> : !lista.length ? (
        <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-300">No hay postulaciones aquí.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {lista.map((s) => (
            <li key={s.id} className="rounded-3xl border-2 border-tinta-50 bg-white p-4">
              <div className="flex items-start gap-3">
                <Avatar foto={s.foto} nombre={s.nombre} className="h-14 w-14" />
                <div className="min-w-0 flex-1">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ETIQUETA[s.tipo][1]}`}>{ETIQUETA[s.tipo][0]}</span>
                  <p className="mt-1 truncate font-bold text-tinta">{s.nombre}</p>
                  <p className="text-xs text-tinta-500">{s.tipoDocumento} {s.documento} · {s.ciudad}</p>
                  <p className="text-xs text-tinta-500"><a className="underline" href={`https://wa.me/57${s.telefono}`} target="_blank" rel="noreferrer">{s.telefono}</a> · {s.correo}</p>
                </div>
              </div>
              {s.motivo && <p className="mt-3 rounded-2xl bg-papel p-3 text-sm text-tinta-700">“{s.motivo}”</p>}
              {s.estado === 'pendiente' && (
                <div className="mt-3 flex gap-2">
                  <button onClick={() => decidir(s, false)} className="btn-secundario flex-1 py-2 text-sm"><X className="h-4 w-4" /> Rechazar</button>
                  <button onClick={() => decidir(s, true)} className="btn-primario flex-1 py-2 text-sm"><Check className="h-4 w-4" /> Aprobar</button>
                </div>
              )}
              <BotonEliminar uid={s.uid} nombre={s.nombre} precios={precios} className="mt-3 w-full py-2" />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ───────── Pago a un dropshipper ───────── */
function RegistrarPago({ socio, disponible, onClose }) {
  const [monto, setMonto] = useState(String(Math.max(0, Math.round(disponible))));
  const [medio, setMedio] = useState('NEQUI');
  const [nota, setNota] = useState('');
  const [comprobante, setComprobante] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const elegir = async (archivo) => {
    if (!archivo) return;
    try {
      if (archivo.type === 'application/pdf') {
        if (archivo.size > 700 * 1024) return notificar.aviso('El PDF pesa más de 700 KB. Sube una captura o foto del comprobante.');
        const datos = await new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = mal; r.readAsDataURL(archivo); });
        setComprobante({ nombre: archivo.name, tipo: 'pdf', datos });
      } else if (archivo.type.startsWith('image/')) {
        setComprobante({ nombre: archivo.name, tipo: 'imagen', datos: await comprimirImagen(archivo, 1400) });
      } else notificar.aviso('Sube el comprobante como foto o PDF.');
    } catch { notificar.error('No se pudo leer el archivo.'); }
  };
  const guardar = async (e) => {
    e.preventDefault();
    if (num(monto) <= 0) return notificar.aviso('Escribe el monto pagado.');
    if (!comprobante && !(await confirmar({ titulo: '¿Registrar sin comprobante?', mensaje: 'El dropshipper no podrá ver la foto del pago. Puedes subirla ahora.', textoConfirmar: 'Registrar sin comprobante' }))) return;
    setGuardando(true);
    try {
      await addDoc(collection(db, 'pagos_drop'), { uid: socio.id, nombre: `${socio.nombre} ${socio.apellido}`, monto: num(monto), medio, nota: nota.trim(), ...(comprobante ? { comprobante } : {}), fecha: serverTimestamp() });
      notificar.exito('Pago registrado. Ya se descuenta de su saldo disponible y le llega el aviso con el comprobante.');
      onClose();
    } catch { notificar.error('No se pudo registrar el pago.'); }
    setGuardando(false);
  };
  return (
    <HojaModal titulo="Registrar pago al dropshipper" subtitulo={`${socio.nombre} ${socio.apellido} · disponible ${pesos(disponible)}`} icono={Wallet} onClose={onClose} zIndex="z-[60]"
      pie={<button form="pago-drop" disabled={guardando} className="btn-primario w-full py-3">{guardando ? 'Guardando…' : 'Registrar pago'}</button>}>
      <form id="pago-drop" onSubmit={guardar} className="space-y-4 p-5">
        <label className="block"><span className="etiqueta">Monto pagado</span><input value={monto} onChange={(e) => setMonto(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className="campo" /></label>
        <label className="block"><span className="etiqueta">Medio</span><input value={medio} onChange={(e) => setMedio(e.target.value.toUpperCase())} className="campo" /></label>
        <label className="block"><span className="etiqueta">Nota (opcional)</span><input value={nota} onChange={(e) => setNota(e.target.value)} className="campo" /></label>
        <div>
          <span className="etiqueta">Comprobante del pago</span>
          {comprobante ? (
            <div className="flex items-center gap-3 rounded-2xl border-2 border-menta-200 bg-menta-50/60 p-2.5">
              {comprobante.tipo === 'imagen' ? <img src={comprobante.datos} alt="" className="h-16 w-16 rounded-xl object-cover" /> : <FileText className="h-10 w-10 text-lavanda-500" />}
              <span className="min-w-0 flex-1 truncate text-sm font-bold text-tinta">{comprobante.nombre || 'Comprobante'}</span>
              <button type="button" onClick={() => setComprobante(null)} className="rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-chicle-600 shadow-sm">Quitar</button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-lavanda-200 py-4 text-sm font-bold text-lavanda-600">
              <Upload className="h-4 w-4" /> Subir foto o PDF del comprobante
              <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          )}
          <p className="mt-1 text-[11px] text-tinta-300">El dropshipper lo verá en su billetera al tocar este pago.</p>
        </div>
      </form>
    </HojaModal>
  );
}

/* ───────── Porcentaje extra de ganancia de un dropshipper ───────── */
function EditorBono({ uid, actual, entregados }) {
  const [valor, setValor] = useState(String(actual || ''));
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { setValor(String(actual || '')); }, [actual]);
  const pct = Math.min(90, Math.max(0, Math.round(Number(valor) || 0)));
  const cambio = pct !== (Number(actual) || 0);
  const guardar = async () => {
    setGuardando(true);
    try {
      await setDoc(doc(db, 'config_socios', 'bonos_drop'), { porUid: { [uid]: pct } }, { merge: true });
      notificar.exito(pct ? `Listo: ${pct}% extra de ganancia.` : 'Bono quitado.');
    } catch { notificar.error('No se pudo guardar el porcentaje.'); }
    setGuardando(false);
  };
  const llego = entregados !== null && entregados >= PEDIDOS_PARA_BONO;
  return (
    <div className="rounded-2xl border border-menta-200 bg-menta-50/50 p-3 text-sm">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-menta-600"><Percent className="h-4 w-4" /> Ganancia extra</p>
      <p className="mb-2 text-xs text-tinta-500">
        Pedidos entregados: <strong className="text-tinta">{entregados ?? '…'}</strong> de {PEDIDOS_PARA_BONO}.
        {llego ? ' ✨ Ya llegó a la meta: puedes subirle la ganancia.' : ''}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 rounded-xl border-2 border-tinta-100 bg-white px-2">
          <input type="number" inputMode="numeric" min="0" max="90" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0" className="w-14 border-0 bg-transparent py-1.5 text-right font-bold outline-none" aria-label="Porcentaje extra" />
          <span className="font-bold text-tinta-300">%</span>
        </label>
        <button onClick={guardar} disabled={!cambio || guardando} className="btn-primario py-1.5 text-xs disabled:opacity-40">{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
      <p className="mt-2 text-[11px] text-tinta-300">Baja su precio base ese porcentaje, así gana más por cada venta. Solo cuenta para pedidos que aún no se han entregado.</p>
    </div>
  );
}

/* ───────── Ficha de un cliente o socio ───────── */
function FichaSocio({ socio, precios, bonos }) {
  const [abierta, setAbierta] = useState(false);
  const [pedidos, setPedidos] = useState(null);
  const [pagos, setPagos] = useState([]);
  const [pagando, setPagando] = useState(false);
  const [banco, setBanco] = useState(undefined);
  useEffect(() => {
    if (!abierta || !socio.dropshipper) return;
    getDoc(doc(db, 'datos_bancarios', socio.id)).then((s) => setBanco(s.exists() ? s.data() : null)).catch(() => setBanco(null));
  }, [abierta, socio.id, socio.dropshipper]);

  useEffect(() => {
    if (!abierta) return undefined;
    const campos = ['clienteUid', ...(socio.dropshipper ? ['dropshipperUid'] : [])];
    Promise.all(campos.map((c) => getDocs(query(collection(db, 'pedidos'), where(c, '==', socio.id)))))
      .then((snaps) => {
        const mapa = new Map();
        snaps.forEach((s) => s.docs.forEach((d) => mapa.set(d.id, { firebaseId: d.id, ...d.data() })));
        setPedidos([...mapa.values()].sort((a, b) => fechaDe(b) - fechaDe(a)));
      }).catch(() => setPedidos([]));
    if (socio.dropshipper) return onSnapshot(query(collection(db, 'pagos_drop'), where('uid', '==', socio.id)), (s) => setPagos(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
    return undefined;
  }, [abierta, socio.id, socio.dropshipper]);

  const ventasDrop = (pedidos || []).filter((p) => p.dropshipperUid === socio.id);
  const pctBono = Number(bonos?.[socio.id]) || 0;
  const ganado = ventasDrop.filter(estaEntregado).reduce((s, p) => s + gananciaPedido(p, precios, pctBono).monto, 0);
  const pendiente = ventasDrop.filter(estaEnCurso).reduce((s, p) => s + gananciaPedido(p, precios, pctBono).monto, 0);
  const entregados = ventasDrop.filter(estaEntregado).length;
  const pagado = pagos.reduce((s, x) => s + (Number(x.monto) || 0), 0);
  const comprado = (pedidos || []).filter((p) => p.clienteUid === socio.id && !['cancelado', 'devuelto'].includes(p.estado)).reduce((s, p) => s + (Number(p.precio) || 0), 0);

  const quitarRol = async (campo) => {
    if (!(await confirmar({ titulo: `¿Quitar el acceso de ${campo === 'mayorista' ? 'mayorista' : 'dropshipper'}?`, mensaje: 'Dejará de ver su panel y los precios especiales.', textoConfirmar: 'Quitar acceso', peligro: true }))) return;
    await updateDoc(doc(db, 'clientes', socio.id), { [campo]: false }).then(() => notificar.exito('Acceso quitado.')).catch(() => notificar.error('No se pudo quitar el acceso.'));
  };

  return (
    <li className="rounded-3xl border-2 border-tinta-50 bg-white">
      <button onClick={() => setAbierta((a) => !a)} className="flex w-full items-center gap-3 p-3 text-left">
        <Avatar foto={socio.foto} nombre={socio.nombre} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-tinta">{socio.nombre} {socio.apellido}</p>
          <p className="truncate text-xs text-tinta-500">{socio.telefono} · {socio.correo}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {socio.mayorista && <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ETIQUETA.mayorista[1]}`}>{ETIQUETA.mayorista[0]}</span>}
            {socio.dropshipper && <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ETIQUETA.dropshipping[1]}`}>{ETIQUETA.dropshipping[0]}{socio.tiendaSlug ? ` · /t/${socio.tiendaSlug}` : ''}</span>}
          </div>
        </div>
        <ChevronDown className={`h-5 w-5 shrink-0 text-tinta-300 transition ${abierta ? 'rotate-180' : ''}`} />
      </button>
      {abierta && (
        <div className="space-y-3 border-t border-tinta-50 p-3">
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-2xl bg-papel p-2"><p className="text-tinta-300">Documento</p><p className="font-bold text-tinta">{socio.tipoDocumento || '—'} {socio.documento}</p></div>
            <div className="rounded-2xl bg-papel p-2"><p className="text-tinta-300">Ciudad</p><p className="font-bold text-tinta">{(socio.direcciones || [])[socio.direccionPrincipal || 0]?.ciudad || '—'}</p></div>
            <div className="rounded-2xl bg-papel p-2"><p className="text-tinta-300">Pedidos</p><p className="font-bold text-tinta">{pedidos ? pedidos.length : '…'}</p></div>
            <div className="rounded-2xl bg-papel p-2"><p className="text-tinta-300">Ha comprado</p><p className="font-bold text-tinta">{pesos(comprado)}</p></div>
          </div>
          {socio.dropshipper && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-lavanda-50 p-3 text-sm">
              <span>Pendiente <strong>{pesos(pendiente)}</strong></span>
              <span>Ganado <strong>{pesos(ganado)}</strong></span>
              <span>Pagado <strong>{pesos(pagado)}</strong></span>
              <span className="font-bold text-lavanda-700">Disponible {pesos(ganado - pagado)}</span>
              <button onClick={() => setPagando(true)} className="btn-primario ml-auto py-1.5 text-xs"><Wallet className="h-3.5 w-3.5" /> Registrar pago</button>
            </div>
          )}
          {socio.dropshipper && <EditorBono uid={socio.id} actual={pctBono} entregados={pedidos ? entregados : null} />}
          {socio.dropshipper && (
            <div className="rounded-2xl border border-tinta-100 p-3 text-sm">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-tinta-300"><Landmark className="h-4 w-4" /> Datos bancarios para sus pagos</p>
              {banco === undefined ? <div className="esqueleto h-10" /> : !banco ? (
                <p className="font-semibold text-durazno-500">Aún no los ha registrado. No puede crear ni compartir su tienda hasta hacerlo.</p>
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span><strong>{banco.banco}</strong> · {banco.tipoCuenta}</span>
                  <span className="font-mono font-bold">{banco.numero}</span>
                  <span>{banco.titular} · {banco.tipoDocumento} {banco.documento}</span>
                  {banco.certificado?.datos && <button onClick={() => abrirArchivo(banco.certificado.datos)} className="btn-fantasma ml-auto py-1 text-xs"><Eye className="h-3.5 w-3.5" /> Ver certificado</button>}
                </div>
              )}
            </div>
          )}
          {socio.dropshipper && pagos.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-tinta-300">Pagos realizados</p>
              <ul className="divide-y divide-tinta-50 rounded-2xl border border-tinta-50 text-sm">
                {[...pagos].sort((a, b) => (b.fecha?.seconds || 0) - (a.fecha?.seconds || 0)).map((x) => (
                  <li key={x.id} className="flex items-center gap-2 px-3 py-2">
                    <span className="text-xs text-tinta-300">{x.fecha?.seconds ? new Date(x.fecha.seconds * 1000).toLocaleDateString('es-CO') : ''}</span>
                    <span className="text-[10px] font-bold uppercase text-tinta-300">{x.medio}</span>
                    {x.comprobante?.datos ? <button onClick={() => abrirArchivo(x.comprobante.datos)} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-lavanda-50 px-2 py-1 text-[11px] font-bold text-lavanda-600"><Receipt className="h-3.5 w-3.5" /> Comprobante</button> : <span className="ml-auto text-[11px] text-tinta-300">Sin comprobante</span>}
                    <span className="w-24 text-right font-bold">{pesos(x.monto)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wider text-tinta-300">Historial de pedidos</p>
            {pedidos === null ? <div className="esqueleto h-16" /> : !pedidos.length ? <p className="text-sm text-tinta-300">Sin pedidos todavía.</p> : (
              <ul className="divide-y divide-tinta-50 rounded-2xl border border-tinta-50 text-sm">
                {pedidos.map((p) => (
                  <li key={p.firebaseId} className="flex items-center gap-2 px-3 py-2">
                    <span className="font-bold text-tinta">{numeroDePedido(p)}</span>
                    <span className="text-xs text-tinta-300">{fechaDe(p) ? new Date(fechaDe(p)).toLocaleDateString('es-CO') : p.fecha}</span>
                    <span className="text-[10px] font-bold uppercase text-tinta-300">{p.dropshipperUid === socio.id && p.clienteUid !== socio.id ? 'venta de su tienda' : p.origen}</span>
                    <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold ${infoEstado(p.estado).clase}`}>{infoEstado(p.estado).texto}</span>
                    <span className="w-24 text-right font-bold">{pesos(p.precio)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {socio.mayorista && <button onClick={() => quitarRol('mayorista')} className="rounded-xl border border-chicle-200 px-3 py-1.5 text-xs font-bold text-chicle-600">Quitar acceso mayorista</button>}
            {socio.dropshipper && <button onClick={() => quitarRol('dropshipper')} className="rounded-xl border border-chicle-200 px-3 py-1.5 text-xs font-bold text-chicle-600">Quitar acceso dropshipping</button>}
            {socio.dropshipper && socio.tiendaSlug && <a href={`/t/${socio.tiendaSlug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-lavanda-200 px-3 py-1.5 text-xs font-bold text-lavanda-600"><Store className="h-3.5 w-3.5" /> Ver su tienda</a>}
            {(socio.mayorista || socio.dropshipper) && <BotonEliminar uid={socio.id} nombre={`${socio.nombre} ${socio.apellido}`} precios={precios} />}
          </div>
        </div>
      )}
      {pagando && <RegistrarPago socio={socio} disponible={ganado - pagado} onClose={() => setPagando(false)} />}
    </li>
  );
}

function ListaSocios({ clientes, precios }) {
  const [ver, setVer] = useState('mayoristas');
  const [bonos, setBonos] = useState({});
  useEffect(() => onSnapshot(doc(db, 'config_socios', 'bonos_drop'), (s) => setBonos(s.data()?.porUid || {}), () => setBonos({})), []);
  const [texto, setTexto] = useState('');
  const filtros = {
    mayoristas: (c) => c.mayorista,
    dropshippers: (c) => c.dropshipper,
    clientes: () => true,
  };
  const lista = (clientes || []).filter(filtros[ver]).filter((c) => !texto.trim() || `${c.nombre} ${c.apellido} ${c.telefono} ${c.correo} ${c.documento}`.toLowerCase().includes(texto.trim().toLowerCase()))
    .sort((a, b) => `${a.nombre}`.localeCompare(`${b.nombre}`));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[['mayoristas', '📦 Mayoristas'], ['dropshippers', '🚀 Dropshippers'], ['clientes', '👥 Todos los clientes']].map(([id, t]) => (
          <button key={id} onClick={() => setVer(id)} className={`rounded-full border px-3 py-1.5 text-xs font-extrabold ${ver === id ? 'border-lavanda-500 bg-lavanda-500 text-white' : 'border-tinta-100 bg-white text-tinta-500'}`}>
            {t} {(clientes || []).filter(filtros[id]).length}
          </button>
        ))}
        <button type="button" disabled={!lista.length} onClick={() => imprimirReporte({
          titulo: { mayoristas: 'Mayoristas', dropshippers: 'Dropshippers', clientes: 'Clientes' }[ver],
          lineas: [texto.trim() ? `Búsqueda: “${texto.trim()}”` : '', `${lista.length} personas`].filter(Boolean),
          horizontal: true,
          bloques: [{ tipo: 'tabla', columnas: ['Nombre', 'Celular', 'Correo', 'Documento', 'Tipo', 'Ciudad'],
            filas: lista.map((c) => [`${c.nombre || ''} ${c.apellido || ''}`.trim(), c.telefono || '', c.correo || '', c.documento || '', [c.mayorista && 'Mayorista', c.dropshipper && 'Dropshipper'].filter(Boolean).join(' · ') || 'Cliente', c.ciudad || '']) }],
        })} className="rounded-full border border-tinta-100 bg-white px-3 py-1.5 text-xs font-extrabold text-tinta-500 disabled:opacity-40">🖨️ Imprimir</button>
        <label className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar nombre, celular, documento…" className="campo rounded-full py-2 pl-9 text-sm" />
        </label>
      </div>
      {clientes === null ? <div className="esqueleto h-32" /> : !lista.length ? (
        <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-300">No hay nadie aquí todavía.</p>
      ) : <ul className="space-y-2">{lista.map((c) => <FichaSocio key={c.id} socio={c} precios={precios} bonos={bonos} />)}</ul>}
    </>
  );
}

/* ───────── Precios especiales (copia del inventario) ───────── */
// Qué puede ver cada tipo de socio: se activa por separado para mayoristas y dropshippers
const LISTAS = {
  mayorista: { doc: 'mayorista_habilitados', titulo: 'mayoristas', corto: 'Mayoristas', emoji: '📦' },
  dropshipping: { doc: 'drop_habilitados', titulo: 'dropshippers', corto: 'Dropshippers', emoji: '🚀' },
};
const CAMPOS = ['mayorista', 'dropshipping'];

function Interruptor({ activo, cambiado, onClick, etiqueta }) {
  return (
    <button onClick={onClick} role="switch" aria-checked={activo} aria-label={etiqueta} title={activo ? 'Activado' : 'Sin activar'}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${activo ? 'bg-lavanda-500' : 'bg-tinta-100'} ${cambiado ? 'ring-2 ring-lavanda-300' : ''}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${activo ? 'left-6' : 'left-1'}`} />
    </button>
  );
}

function Precios({ inventario, precios, combos }) {
  const [editados, setEditados] = useState({}); // { id: { mayorista, dropshipping } }
  const [interruptores, setInterruptores] = useState({ mayorista: {}, dropshipping: {} }); // cambios sin guardar
  const [habilitados, setHabilitados] = useState({ mayorista: undefined, dropshipping: undefined }); // guardados (null = aún sin configurar)
  useEffect(() => {
    const quitar = CAMPOS.map((campo) => onSnapshot(doc(db, 'config_socios', LISTAS[campo].doc),
      (s) => setHabilitados((h) => ({ ...h, [campo]: s.exists() ? s.data().ids || {} : null })),
      () => setHabilitados((h) => ({ ...h, [campo]: null }))));
    return () => quitar.forEach((f) => f());
  }, []);
  const [filtro, setFiltro] = useState('todos');
  const [texto, setTexto] = useState('');
  const [pctM, setPctM] = useState('25');
  const [pctD, setPctD] = useState('15');
  const [guardando, setGuardando] = useState(false);

  const valor = (id, campo) => editados[id]?.[campo] ?? (precios[id]?.[campo] ? String(precios[id][campo]) : '');
  const cambiar = (id, campo, v) => setEditados((e) => ({ ...e, [id]: { mayorista: valor(id, 'mayorista'), dropshipping: valor(id, 'dropshipping'), ...e[id], [campo]: v.replace(/\D/g, '') } }));

  // Productos del inventario + combos (Inventario › Combos), con la misma clave que usa el carrito: combo-<id>
  const filas = useMemo(() => {
    const inv = new Map((inventario || []).map((p) => [p.id, p]));
    const deCombos = (combos || []).filter((c) => c.estado !== 'inactivo' && Array.isArray(c.productos) && c.productos.length).map((c) => {
      const partes = c.productos.map((x) => ({ p: inv.get(x.id), n: Number(x.cantidad) || 1 }));
      return {
        id: `combo-${c.id}`, esCombo: true, nombre: c.nombre, categoria: 'Combos', codigo: 'COMBO', precio: Number(c.precio) || 0,
        costo: partes.reduce((s2, x) => s2 + (Number(x.p?.costo) || 0) * x.n, 0),
        udisponibles: Math.min(...partes.map((x) => (x.p ? Math.floor((Number(x.p.udisponibles) || 0) / x.n) : 0))),
      };
    });
    return [...deCombos, ...(inventario || [])];
  }, [inventario, combos]);

  const activo = (campo, p) => interruptores[campo][p.id]
    ?? (habilitados[campo] ? habilitados[campo][p.id] === true : num(valor(p.id, campo)) > 0);
  const productos = filas
    .filter((p) => !texto.trim() || `${p.nombre} ${p.categoria} ${p.codigo}`.toLowerCase().includes(texto.trim().toLowerCase()))
    .filter((p) => filtro === 'todos' || (filtro === 'ninguno' ? !activo('mayorista', p) && !activo('dropshipping', p) : activo(filtro, p)))
    .sort((a, b) => (b.esCombo === true) - (a.esCombo === true) || String(a.categoria).localeCompare(String(b.categoria)) || String(a.nombre).localeCompare(String(b.nombre)));
  const totales = Object.fromEntries(CAMPOS.map((c) => [c, filas.filter((p) => activo(c, p)).length]));
  const alternar = (campo, p) => setInterruptores((x) => ({ ...x, [campo]: { ...x[campo], [p.id]: !activo(campo, p) } }));
  const enBloque = (campo, v) => setInterruptores((x) => ({ ...x, [campo]: { ...x[campo], ...Object.fromEntries(productos.map((p) => [p.id, v])) } }));

  const aplicar = (campo, pct) => {
    const f = 1 - (Number(pct) || 0) / 100;
    setEditados((e) => {
      const n = { ...e };
      productos.forEach((p) => {
        const web = precioWeb(p);
        if (!web) return;
        n[p.id] = { mayorista: valor(p.id, 'mayorista'), dropshipping: valor(p.id, 'dropshipping'), ...n[p.id], [campo]: String(Math.round((web * f) / 50) * 50) };
      });
      return n;
    });
    notificar.info(`Precios ${campo === 'mayorista' ? 'mayoristas' : 'de dropshipping'} calculados (${pct}% menos que la web). Revísalos y guarda.`);
  };

  const cambios = new Set([...Object.keys(editados), ...CAMPOS.flatMap((c) => Object.keys(interruptores[c]))]).size;
  const guardar = async () => {
    for (const campo of CAMPOS) {
      const sinPrecio = filas.filter((p) => activo(campo, p) && !num(valor(p.id, campo)));
      if (sinPrecio.length) return notificar.aviso(`Ponle precio ${campo === 'mayorista' ? 'mayorista' : 'de dropshipping'} a lo que activaste: ${sinPrecio.slice(0, 3).map((p) => p.nombre).join(', ')}${sinPrecio.length > 3 ? ` y ${sinPrecio.length - 3} más` : ''}.`);
    }
    setGuardando(true);
    try {
      // Listas públicas de lo que cada tipo de socio puede ver
      await Promise.all(CAMPOS.map((campo) => setDoc(doc(db, 'config_socios', LISTAS[campo].doc), {
        ids: Object.fromEntries(filas.filter((p) => activo(campo, p)).map((p) => [p.id, true])), actualizado: serverTimestamp(),
      })));
      const cambiados = Object.keys(editados);
      for (let i = 0; i < cambiados.length; i += 400) {
        const lote = writeBatch(db);
        cambiados.slice(i, i + 400).forEach((id) => lote.set(doc(db, 'precios_socios', id), { mayorista: num(editados[id].mayorista), dropshipping: num(editados[id].dropshipping), actualizado: serverTimestamp() }));
        await lote.commit();
      }
      setEditados({});
      setInterruptores({ mayorista: {}, dropshipping: {} });
      notificar.exito('Precios y productos activados guardados ✨');
    } catch {
      notificar.error('No se pudieron guardar los cambios.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <div className="mb-4 grid gap-3 rounded-3xl border-2 border-tinta-50 bg-white p-4 md:grid-cols-[1fr_1fr_1fr]">
        <label className="relative block md:col-span-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar producto…" className="campo rounded-full py-2 pl-9 text-sm" />
        </label>
        <div className="flex items-end gap-2"><label className="block flex-1"><span className="etiqueta">Mayorista: % menos que la web</span><input value={pctM} onChange={(e) => setPctM(e.target.value.replace(/\D/g, ''))} className="campo py-2" /></label><button onClick={() => aplicar('mayorista', pctM)} className="btn-secundario py-2 text-xs">Aplicar a todos</button></div>
        <div className="flex items-end gap-2"><label className="block flex-1"><span className="etiqueta">Dropshipping: % menos que la web</span><input value={pctD} onChange={(e) => setPctD(e.target.value.replace(/\D/g, ''))} className="campo py-2" /></label><button onClick={() => aplicar('dropshipping', pctD)} className="btn-secundario py-2 text-xs">Aplicar a todos</button></div>
        <p className="self-center text-xs text-tinta-300">El precio de dropshipping es el <strong>mínimo</strong> al que el dropshipper puede vender.</p>
        <div className="space-y-2 rounded-2xl bg-lavanda-50 p-3 md:col-span-3">
          <p className="text-xs text-tinta-500">Cada producto se activa <strong>por separado</strong> para mayoristas y para dropshippers con su interruptor. Solo lo activado le aparece a cada uno. Si apagas algo para dropshippers, también sale de las tiendas que ya lo tenían. Los combos también se activan aquí, para cada uno por separado.</p>
          <div className="flex flex-wrap items-center gap-2">
            {[['todos', 'Todos'], ['mayorista', `📦 Activos mayoristas (${totales.mayorista})`], ['dropshipping', `🚀 Activos drop (${totales.dropshipping})`], ['ninguno', 'Sin activar']].map(([id, t]) => (
              <button key={id} onClick={() => setFiltro(id)} className={`rounded-full border px-3 py-1 text-xs font-extrabold ${filtro === id ? 'border-lavanda-500 bg-lavanda-500 text-white' : 'border-tinta-100 bg-white text-tinta-500'}`}>{t}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {CAMPOS.map((campo) => (
              <span key={campo} className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-white px-2 py-1.5 shadow-sm">
                <span className="text-xs font-bold text-tinta">{LISTAS[campo].emoji} {LISTAS[campo].corto}:</span>
                <button onClick={() => enBloque(campo, true)} className="rounded-full px-2 py-0.5 text-xs font-bold text-menta-600 hover:bg-menta-50">Activar los de la lista</button>
                <button onClick={() => enBloque(campo, false)} className="rounded-full px-2 py-0.5 text-xs font-bold text-chicle-600 hover:bg-chicle-50">Apagar los de la lista</button>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-3xl border-2 border-tinta-50 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-papel text-left text-[11px] uppercase tracking-wider text-tinta-300">
            <tr><th className="p-3">Producto</th><th className="p-3 text-right">Costo</th><th className="p-3 text-right">Web</th><th className="p-3">📦 Mayorista</th><th className="p-3">🚀 Dropshipping (mín.)</th></tr>
          </thead>
          <tbody className="divide-y divide-tinta-50">
            {productos.map((p) => {
              const costo = Number(p.costo) || 0;
              const celda = (campo) => {
                const v = valor(p.id, campo);
                const bajo = v && num(v) <= costo;
                const on = activo(campo, p);
                return (
                  <td className="p-2">
                    <div className={`flex items-center gap-2 rounded-2xl p-1 ${on ? 'bg-lavanda-50' : ''}`}>
                      <input value={v} onChange={(e) => cambiar(p.id, campo, e.target.value)} inputMode="numeric" placeholder="—" className={`campo w-24 py-1.5 text-sm ${editados[p.id] ? 'border-lavanda-300' : ''} ${bajo ? 'border-chicle-400 text-chicle-600' : ''}`} title={bajo ? 'Está por debajo del costo' : ''} />
                      <Interruptor activo={on} cambiado={interruptores[campo][p.id] !== undefined} onClick={() => alternar(campo, p)} etiqueta={`Disponible para ${LISTAS[campo].titulo}: ${p.nombre}`} />
                    </div>
                  </td>
                );
              };
              return (
                <tr key={p.id}>
                  <td className="p-3"><p className="font-bold text-tinta">{p.esCombo && <span className="mr-1 rounded-full bg-chicle-100 px-1.5 py-0.5 text-[10px] font-black text-chicle-600">🎁 COMBO</span>}{p.nombre}</p><p className="text-[11px] text-tinta-300">{p.esCombo ? 'Combo' : `${p.codigo} · ${p.categoria}`} · {Number(p.udisponibles) || 0} {p.esCombo ? 'disp.' : 'und.'}</p></td>
                  <td className="p-3 text-right text-tinta-500">{pesos(costo)}</td>
                  <td className="p-3 text-right font-bold text-tinta">{pesos(precioWeb(p))}</td>
                  {celda('mayorista')}
                  {celda('dropshipping')}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {cambios > 0 && (
        <div className="sticky bottom-3 mt-3 flex justify-end">
          <button onClick={guardar} disabled={guardando} className="btn-primario py-3 shadow-flotante"><Save className="h-4 w-4" /> {guardando ? 'Guardando…' : `Guardar ${cambios} cambios`}</button>
        </div>
      )}
    </>
  );
}

/* ───────── Términos y pedido mínimo ───────── */
function Condiciones() {
  const [f, setF] = useState(null);
  useEffect(() => onSnapshot(doc(db, 'config_socios', 'general'), (s) => setF((actual) => actual || { minimoMayorista: String(s.data()?.minimoMayorista || MINIMO_MAYORISTA), terminosMayorista: s.data()?.terminosMayorista || '', terminosDropshipping: s.data()?.terminosDropshipping || '' })), []);
  if (!f) return <div className="esqueleto h-40" />;
  const guardar = async (e) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'config_socios', 'general'), { minimoMayorista: num(f.minimoMayorista) || MINIMO_MAYORISTA, terminosMayorista: f.terminosMayorista, terminosDropshipping: f.terminosDropshipping, actualizado: serverTimestamp() }, { merge: true });
      notificar.exito('Condiciones guardadas. Ya las ven los socios y quienes se postulan.');
    } catch { notificar.error('No se pudo guardar.'); }
  };
  return (
    <form onSubmit={guardar} className="space-y-4 rounded-3xl border-2 border-tinta-50 bg-white p-5">
      <label className="block max-w-xs"><span className="etiqueta">Pedido mínimo mayorista</span><input value={f.minimoMayorista} onChange={(e) => setF({ ...f, minimoMayorista: e.target.value.replace(/\D/g, '') })} inputMode="numeric" className="campo" /></label>
      <label className="block"><span className="etiqueta">Términos y condiciones para mayoristas</span><textarea value={f.terminosMayorista} onChange={(e) => setF({ ...f, terminosMayorista: e.target.value })} rows={8} className="campo" placeholder="Ej. 1. El pedido mínimo es de $200.000…" /></label>
      <label className="block"><span className="etiqueta">Términos y condiciones para dropshipping</span><textarea value={f.terminosDropshipping} onChange={(e) => setF({ ...f, terminosDropshipping: e.target.value })} rows={8} className="campo" placeholder="Ej. 1. Las ganancias se pagan cada 15 días…" /></label>
      <button className="btn-primario"><Save className="h-4 w-4" /> Guardar condiciones</button>
    </form>
  );
}

export default function Socios({ inventario }) {
  const [vista, setVista] = useState('solicitudes');
  const solicitudes = useColeccion('solicitudes');
  const clientes = useColeccion('clientes');
  const listaPrecios = useColeccion('precios_socios');
  const combos = useColeccion('combos');
  const precios = useMemo(() => Object.fromEntries((listaPrecios || []).map((p) => [p.id, p])), [listaPrecios]);
  const pendientes = (solicitudes || []).filter((s) => s.estado === 'pendiente').length;

  return (
    <div className="scroll-suave flex-1 overflow-y-auto p-3 sm:p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-durazno-100 text-durazno-500"><Handshake className="h-5 w-5" /></span>
        <div><h2 className="font-display text-xl font-bold text-tinta">Mayoristas y dropshipping</h2><p className="text-xs text-tinta-300">Postulaciones, socios, precios especiales y condiciones</p></div>
      </div>
      <div className="scroll-suave -mx-3 mb-4 flex gap-1 overflow-x-auto px-3">
        {[['solicitudes', `Postulaciones${pendientes ? ` (${pendientes})` : ''}`, FileText], ['socios', 'Socios y clientes', Users], ['precios', 'Precios especiales', Tags], ['condiciones', 'Términos y mínimo', Package]].map(([id, t, Icono]) => (
          <button key={id} onClick={() => setVista(id)} className={`flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-bold transition ${vista === id ? 'bg-lavanda-500 text-white shadow' : 'bg-white text-tinta-500 hover:bg-lavanda-50'}`}>
            <Icono className="h-4 w-4" />{t}
          </button>
        ))}
      </div>
      {vista === 'solicitudes' && <Solicitudes solicitudes={solicitudes} precios={precios} />}
      {vista === 'socios' && <ListaSocios clientes={clientes} precios={precios} />}
      {vista === 'precios' && <Precios inventario={inventario} precios={precios} combos={combos} />}
      {vista === 'condiciones' && <Condiciones />}
    </div>
  );
}


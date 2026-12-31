// Admin: reseñas de los clientes. Se pueden ocultar, volver a mostrar o borrar.
// Al abrir, habilita la reseña de los pedidos entregados que aún no la tienen (pedidos anteriores
// a esta sección), guardando solo nombre y apellido.
import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, onSnapshot, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { Eye, EyeOff, ExternalLink, Star, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import { confirmar, notificar } from '../../components/ui/Notificaciones';
import { optimizarImg } from '../../lib/cloudinary';
import { grupoEstado } from '../../lib/sociosComun';
import { COLECCION_ACCESO, COLECCION_RESENAS, accesoDePedido, fechaResena, msResena, resumenResenas } from '../../lib/resenas';

function EstrellasFijas({ valor }) {
  return (
    <span className="flex">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-4 w-4 ${n <= valor ? 'fill-limon-300 text-tinta' : 'fill-white text-tinta-200'}`} />)}
    </span>
  );
}

export default function ResenasAdmin() {
  const [resenas, setResenas] = useState(null);
  const [filtro, setFiltro] = useState('todas'); // todas | visibles | ocultas
  const [habilitados, setHabilitados] = useState(null);

  useEffect(() => onSnapshot(collection(db, COLECCION_RESENAS), (s) => {
    setResenas(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => msResena(b.fecha) - msResena(a.fecha)));
  }, (e) => { console.error(e); setResenas([]); }), []);

  // Pedidos entregados de antes: se habilitan para que también puedan calificar
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [pedidos, accesos] = await Promise.all([getDocs(collection(db, 'pedidos')), getDocs(collection(db, COLECCION_ACCESO))]);
        const ya = new Set(accesos.docs.map((d) => d.id));
        const faltan = pedidos.docs.map((d) => d.data())
          .filter((p) => grupoEstado(p.estado) === 'entregado' && /^V-\d+$/.test(p.numero || '') && !ya.has(p.numero));
        for (let i = 0; i < faltan.length; i += 400) {
          const lote = writeBatch(db);
          faltan.slice(i, i + 400).forEach((p) => lote.set(doc(db, COLECCION_ACCESO, p.numero), { ...accesoDePedido(p), fecha: serverTimestamp() }));
          await lote.commit();
        }
        if (vivo) setHabilitados(ya.size + faltan.length);
      } catch (e) {
        console.error('No se pudieron habilitar los pedidos entregados:', e);
      }
    })();
    return () => { vivo = false; };
  }, []);

  const resumen = useMemo(() => resumenResenas((resenas || []).filter((r) => r.visible !== false)), [resenas]);
  const lista = (resenas || []).filter((r) => filtro === 'todas' || (filtro === 'visibles' ? r.visible !== false : r.visible === false));

  const alternar = async (r) => {
    try {
      await updateDoc(doc(db, COLECCION_RESENAS, r.id), { visible: r.visible === false });
      notificar.exito(r.visible === false ? 'La reseña se volvió a publicar' : 'La reseña quedó oculta');
    } catch (e) { console.error(e); notificar.error('No se pudo cambiar la reseña'); }
  };
  const borrar = async (r) => {
    if (!(await confirmar({ titulo: '¿Borrar esta reseña?', mensaje: `La reseña del pedido ${r.numero} se borra para siempre. El cliente podrá volver a calificar ese pedido.`, textoConfirmar: 'Sí, borrar', peligro: true }))) return;
    try { await deleteDoc(doc(db, COLECCION_RESENAS, r.id)); notificar.exito('Reseña borrada'); } catch (e) { console.error(e); notificar.error('No se pudo borrar'); }
  };

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-3xl border-2 border-tinta bg-gradient-to-br from-limon-100 to-white p-3 shadow-sticker-sm">
          <p className="text-[11px] font-bold uppercase text-tinta-400">Promedio</p>
          <p className="font-display text-3xl font-bold text-tinta">{resumen.total ? resumen.promedio.toFixed(1) : '—'} <span className="text-lg">⭐</span></p>
        </div>
        <div className="rounded-3xl border-2 border-tinta-100 bg-white p-3">
          <p className="text-[11px] font-bold uppercase text-tinta-400">Publicadas</p>
          <p className="font-display text-3xl font-bold text-tinta">{resumen.total}</p>
        </div>
        <div className="rounded-3xl border-2 border-tinta-100 bg-white p-3">
          <p className="text-[11px] font-bold uppercase text-tinta-400">Ocultas</p>
          <p className="font-display text-3xl font-bold text-tinta">{(resenas || []).filter((r) => r.visible === false).length}</p>
        </div>
        <a href="/resenas" target="_blank" rel="noopener noreferrer" className="flex flex-col justify-between rounded-3xl border-2 border-tinta-100 bg-lavanda-50 p-3 transition hover:border-lavanda-300">
          <p className="text-[11px] font-bold uppercase text-tinta-400">Pedidos que pueden calificar</p>
          <p className="flex items-center justify-between font-display text-3xl font-bold text-tinta">{habilitados ?? '…'} <ExternalLink className="h-4 w-4 text-lavanda-600" /></p>
        </a>
      </div>

      <div className="flex gap-2">
        {[['todas', 'Todas'], ['visibles', 'Publicadas'], ['ocultas', 'Ocultas']].map(([id, texto]) => (
          <button key={id} type="button" onClick={() => setFiltro(id)} className={`chip border-2 ${filtro === id ? 'border-tinta bg-lavanda-600 text-white' : 'border-tinta-100 bg-white text-tinta-600'}`}>{texto}</button>
        ))}
      </div>

      {!resenas ? (
        <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2].map((i) => <div key={i} className="esqueleto h-36 rounded-3xl" />)}</div>
      ) : lista.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((r) => (
            <article key={r.id} className={`flex flex-col gap-2 rounded-3xl border-2 bg-white p-4 ${r.visible === false ? 'border-dashed border-tinta-200 opacity-70' : 'border-tinta-100'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-display font-bold text-tinta">{r.nombre} {r.apellido}</p>
                  <p className="text-[11px] text-tinta-400"><span className="font-mono font-bold text-lavanda-600">{r.numero}</span> · {fechaResena(r.fecha)}</p>
                </div>
                {r.visible === false && <span className="chip shrink-0 bg-tinta-50 text-tinta-400">Oculta</span>}
              </div>
              <EstrellasFijas valor={Number(r.estrellas) || 0} />
              {r.comentario ? <p className="whitespace-pre-line text-sm text-tinta-600">{r.comentario}</p> : <p className="text-xs italic text-tinta-300">Sin comentario</p>}
              {(r.fotos || []).length > 0 && (
                <div className="grid grid-cols-4 gap-1.5">
                  {r.fotos.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="aspect-square overflow-hidden rounded-xl bg-lavanda-50"><img src={optimizarImg(u, 200)} alt="" className="h-full w-full object-cover" /></a>)}
                </div>
              )}
              <div className="mt-auto flex gap-2 pt-1">
                <button type="button" onClick={() => alternar(r)} className="btn-suave flex-1 py-2 text-xs">
                  {r.visible === false ? <><Eye className="h-3.5 w-3.5" /> Publicar</> : <><EyeOff className="h-3.5 w-3.5" /> Ocultar</>}
                </button>
                <button type="button" onClick={() => borrar(r)} className="grid h-9 w-9 place-items-center rounded-full bg-chicle-50 text-chicle-600 transition hover:bg-chicle-100" aria-label="Borrar reseña"><Trash2 className="h-4 w-4" /></button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-400">
          {resenas.length ? 'No hay reseñas en este filtro.' : 'Todavía no hay reseñas. Cuando marques un pedido como entregado, el correo le llega al cliente con el botón para calificar ⭐'}
        </p>
      )}
    </div>
  );
}

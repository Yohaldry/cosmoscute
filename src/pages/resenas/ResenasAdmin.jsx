// Admin: reseñas de los clientes. Se pueden ocultar, volver a mostrar o borrar.
// Al abrir, habilita la reseña de los pedidos entregados que aún no la tienen (pedidos anteriores
// a esta sección), guardando solo nombre y apellido.
import { useEffect, useMemo, useState } from 'react';
import { collection, deleteField, doc, getDocs, onSnapshot, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { Eye, EyeOff, ExternalLink, Loader2, Mail, Star, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import { confirmar, notificar } from '../../components/ui/Notificaciones';
import { optimizarImg } from '../../lib/cloudinary';
import { correoInvitarResena } from '../../lib/correos';
import { grupoEstado } from '../../lib/sociosComun';
import { COLECCION_ACCESO, COLECCION_RESENAS, COLECCION_VINCULO, accesoDePedido, accesoAlDia, fechaResena, msResena, resumenResenas } from '../../lib/resenas';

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
  const [entregados, setEntregados] = useState([]); // pedidos entregados con número
  const [invitados, setInvitados] = useState(new Set()); // números ya invitados
  const [enviando, setEnviando] = useState(null); // { hechos, total }

  // Número de pedido de cada reseña (privado: el público no lo ve)
  const [numeroDe, setNumeroDe] = useState({});
  useEffect(() => onSnapshot(collection(db, COLECCION_VINCULO), (s) => {
    setNumeroDe(Object.fromEntries(s.docs.map((d) => [d.id, d.data().numero])));
  }, (e) => console.error(e)), []);

  useEffect(() => onSnapshot(collection(db, COLECCION_RESENAS), (s) => {
    setResenas(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => msResena(b.fecha) - msResena(a.fecha)));
  }, (e) => { console.error(e); setResenas([]); }), []);

  // Pone al día el estado de cada pedido para la página de reseñas (los entregados quedan habilitados)
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [pedidos, accesos] = await Promise.all([getDocs(collection(db, 'pedidos')), getDocs(collection(db, COLECCION_ACCESO))]);
        const guardados = Object.fromEntries(accesos.docs.map((d) => [d.id, d.data()]));
        const conNumero = pedidos.docs.map((d) => d.data()).filter((p) => /^V-\d+$/.test(p.numero || ''));
        const listos = conNumero.filter((p) => grupoEstado(p.estado) === 'entregado');
        const faltan = conNumero.filter((p) => !accesoAlDia(guardados[p.numero], p));
        if (vivo) {
          setEntregados(listos);
          setInvitados(new Set(accesos.docs.filter((d) => d.data().invitado).map((d) => d.id)));
        }
        for (let i = 0; i < faltan.length; i += 400) {
          const lote = writeBatch(db);
          faltan.slice(i, i + 400).forEach((p) => lote.set(doc(db, COLECCION_ACCESO, p.numero), { ...accesoDePedido(p), fecha: serverTimestamp() }, { merge: true }));
          await lote.commit();
        }
        if (vivo) setHabilitados(listos.length);
      } catch (e) {
        console.error('No se pudieron habilitar los pedidos entregados:', e);
      }
    })();
    return () => { vivo = false; };
  }, []);

  // Un correo por cliente (por correo electrónico) con sus pedidos entregados sin reseña ni invitación
  const porInvitar = useMemo(() => {
    const conResena = new Set(Object.values(numeroDe));
    const grupos = new Map();
    entregados.forEach((p) => {
      const correo = String(p.correo || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || conResena.has(p.numero) || invitados.has(p.numero)) return;
      const g = grupos.get(correo) || { correo, nombre: p.nombre || '', numeros: [] };
      g.numeros.push(p.numero);
      grupos.set(correo, g);
    });
    return [...grupos.values()].map((g) => ({ ...g, numeros: g.numeros.sort() }));
  }, [entregados, numeroDe, invitados]);

  const invitar = async () => {
    if (!porInvitar.length) return;
    const pedidosTotal = porInvitar.reduce((s, g) => s + g.numeros.length, 0);
    if (!(await confirmar({ titulo: `¿Enviar la invitación a ${porInvitar.length} ${porInvitar.length === 1 ? 'cliente' : 'clientes'}?`, mensaje: `Les llega un correo de Cosmos Cute invitándolos a calificar sus pedidos entregados (${pedidosTotal} en total). A cada cliente le llega un solo correo y no se le vuelve a enviar.`, textoConfirmar: 'Sí, enviar' }))) return;
    setEnviando({ hechos: 0, total: porInvitar.length });
    let bien = 0;
    for (const [i, g] of porInvitar.entries()) {
      const ok = await correoInvitarResena(g);
      if (ok) {
        bien++;
        const lote = writeBatch(db);
        g.numeros.forEach((n) => lote.set(doc(db, COLECCION_ACCESO, n), { invitado: serverTimestamp() }, { merge: true }));
        await lote.commit().catch((e) => console.error(e));
        setInvitados((s) => new Set([...s, ...g.numeros]));
      }
      setEnviando({ hechos: i + 1, total: porInvitar.length });
      await new Promise((res) => setTimeout(res, 1200)); // pausa entre correos
    }
    setEnviando(null);
    if (bien === porInvitar.length) notificar.exito(`Invitación enviada a ${bien} ${bien === 1 ? 'cliente' : 'clientes'} 💌`);
    else notificar.error(`Se enviaron ${bien} de ${porInvitar.length}. Puedes volver a tocar el botón para reintentar los que faltan.`);
  };

  const resumen = useMemo(() => resumenResenas((resenas || []).filter((r) => r.visible !== false)), [resenas]);
  const lista = (resenas || []).filter((r) => filtro === 'todas' || (filtro === 'visibles' ? r.visible !== false : r.visible === false));

  const alternar = async (r) => {
    try {
      await updateDoc(doc(db, COLECCION_RESENAS, r.id), { visible: r.visible === false });
      notificar.exito(r.visible === false ? 'La reseña se volvió a publicar' : 'La reseña quedó oculta');
    } catch (e) { console.error(e); notificar.error('No se pudo cambiar la reseña'); }
  };
  const borrar = async (r) => {
    if (!(await confirmar({ titulo: '¿Borrar esta reseña?', mensaje: `La reseña del pedido ${numeroDe[r.id] || ''} se borra para siempre. El cliente podrá volver a calificar ese pedido.`, textoConfirmar: 'Sí, borrar', peligro: true }))) return;
    try {
      const lote = writeBatch(db);
      lote.delete(doc(db, COLECCION_RESENAS, r.id));
      lote.delete(doc(db, COLECCION_VINCULO, r.id));
      if (numeroDe[r.id]) lote.update(doc(db, COLECCION_ACCESO, numeroDe[r.id]), { resenaId: deleteField(), ediciones: deleteField() });
      await lote.commit();
      notificar.exito('Reseña borrada');
    } catch (e) { console.error(e); notificar.error('No se pudo borrar'); }
  };

  return (
    <div className="scroll-suave flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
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

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-3xl border-2 border-tinta-100 bg-white p-4">
          <p className="mb-2 font-display font-bold text-tinta">Estrellas de las reseñas publicadas</p>
          {resumen.reparto.map(({ estrellas, cantidad }) => (
            <div key={estrellas} className="flex items-center gap-2 py-0.5 text-xs text-tinta-500">
              <span className="w-3 font-bold">{estrellas}</span><Star className="h-3 w-3 fill-limon-300 text-tinta" />
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-lavanda-50"><span className="block h-full rounded-full bg-gradient-to-r from-chicle-300 to-lavanda-400" style={{ width: `${resumen.total ? (cantidad / resumen.total) * 100 : 0}%` }} /></span>
              <span className="w-6 text-right font-bold">{cantidad}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col justify-between gap-3 rounded-3xl border-2 border-tinta bg-gradient-to-br from-lavanda-100 via-white to-chicle-100 p-4 shadow-sticker-sm">
          <div>
            <p className="flex items-center gap-2 font-display font-bold text-tinta"><Mail className="h-4 w-4 text-lavanda-600" /> Invitar a calificar</p>
            <p className="mt-1 text-sm text-tinta-500">
              {porInvitar.length
                ? <>Hay <strong>{porInvitar.length} {porInvitar.length === 1 ? 'cliente' : 'clientes'}</strong> con pedidos entregados que aún no han calificado ni recibido la invitación. Les llega un correo con el botón para dejar su reseña.</>
                : 'Todos los clientes con pedidos entregados ya recibieron la invitación o dejaron su reseña. 💜'}
            </p>
          </div>
          <button type="button" onClick={invitar} disabled={!porInvitar.length || !!enviando} className="btn-primario justify-center disabled:opacity-40">
            {enviando ? <><Loader2 className="h-4 w-4 animate-spin" /> Enviando {enviando.hechos}/{enviando.total}…</> : <><Mail className="h-4 w-4" /> Enviar invitación{porInvitar.length ? ` (${porInvitar.length})` : ''}</>}
          </button>
        </div>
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
                  <p className="text-[11px] text-tinta-400"><span className="font-mono font-bold text-lavanda-600">{numeroDe[r.id] || r.numero || '—'}</span> · {fechaResena(r.fecha)}{r.editada ? ' · ✏️ editada' : ''}</p>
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

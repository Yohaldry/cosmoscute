// Página pública /resenas: los clientes califican un pedido entregado con su número de pedido
// (el correo de "entregado" trae el enlace con el número ya puesto) y ven las reseñas de todos.
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, where, writeBatch } from 'firebase/firestore/lite';
import { ArrowLeft, Camera, Heart, Loader2, MessageCircleHeart, Search, Send, Star, X } from 'lucide-react';
import { db } from '../../firebaseTienda';
import { comprimirImagen, subirImagen, optimizarImg } from '../../lib/cloudinary';
import { notificar } from '../ui/Notificaciones';
import { Destello } from '../ui/Cosmos';
import {
  COLECCION_ACCESO, COLECCION_RESENAS, COLECCION_VINCULO, MAX_COMENTARIO, MAX_FOTOS,
  fechaResena, msResena, nombrePublico, normalizarNumeroPedido,
} from '../../lib/resenas';

const TEXTO_ESTRELLAS = ['', 'No me gustó 😿', 'Podría mejorar', 'Estuvo bien', '¡Me gustó mucho!', '¡Me encantó! 💜'];

/* Estrellas: de solo lectura o para elegir */
export function Estrellas({ valor = 0, onElegir, tamano = 'h-5 w-5', className = '' }) {
  const [sobre, setSobre] = useState(0);
  const activo = sobre || valor;
  return (
    <div className={`flex items-center gap-0.5 ${className}`} onMouseLeave={() => setSobre(0)} role={onElegir ? 'radiogroup' : 'img'} aria-label={`${valor} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const icono = <Star className={`${tamano} transition ${n <= activo ? 'fill-limon-300 text-tinta' : 'fill-white text-tinta-200'}`} strokeWidth={2} />;
        return onElegir ? (
          <button key={n} type="button" role="radio" aria-checked={valor === n} aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
            onClick={() => onElegir(n)} onMouseEnter={() => setSobre(n)} className="rounded-full p-0.5 transition active:scale-90 hover:-translate-y-0.5">
            {icono}
          </button>
        ) : <span key={n}>{icono}</span>;
      })}
    </div>
  );
}

/* Formulario: número de pedido → estrellas, comentario y fotos */
function Calificar({ numeroInicial, onPublicada }) {
  const [numero, setNumero] = useState(numeroInicial || '');
  const [paso, setPaso] = useState('numero'); // numero | buscando | escribir | enviando | lista | ya | oculta
  const [existente, setExistente] = useState(null); // reseña ya publicada: { id, ... } (para editarla)
  const [cliente, setCliente] = useState(null); // { numero, nombre, apellido }
  const [error, setError] = useState('');
  const [estrellas, setEstrellas] = useState(0);
  const [comentario, setComentario] = useState('');
  const [fotos, setFotos] = useState([]); // [{ url, subiendo, local }]
  const entradaFotos = useRef(null);
  const buscadoInicial = useRef(false);

  const buscar = async (valor = numero) => {
    const num = normalizarNumeroPedido(valor);
    if (!num) { setError('Escribe el número de tu pedido (ej. V-0033).'); return; }
    setError('');
    setPaso('buscando');
    try {
      const acceso = await getDoc(doc(db, COLECCION_ACCESO, num));
      if (!acceso.exists()) {
        setError(`No encontramos el pedido ${num}. Revisa el número en tu correo de confirmación. Si lo hiciste hace poco, puede que aún lo estemos revisando: vuelve cuando lo recibas 💜`);
        setPaso('numero');
        return;
      }
      const datos = acceso.data();
      setCliente({ numero: num, ...datos });
      setNumero(num);
      // Los accesos viejos no tienen estado: todos eran de pedidos entregados
      const estado = datos.estado || 'entregado';
      if (estado !== 'entregado') { setPaso(estado === 'cancelado' || estado === 'devuelto' ? 'cancelado' : 'en_camino'); return; }
      if (!datos.resenaId) { setExistente(null); setPaso('escribir'); return; }
      // Ya tiene reseña: se puede editar una sola vez (si el equipo la ocultó no se puede leer)
      const r = await getDoc(doc(db, COLECCION_RESENAS, datos.resenaId)).then((x) => (x.exists() ? { id: x.id, ...x.data() } : null)).catch(() => null);
      if (!r) { setPaso('oculta'); return; }
      setExistente(r);
      if (Number(r.ediciones) >= 1 || Number(datos.ediciones) >= 1) { setPaso('ya'); return; }
      setEstrellas(Number(r.estrellas) || 0);
      setComentario(r.comentario || '');
      setFotos((r.fotos || []).map((url) => ({ url, local: url, subiendo: false })));
      setPaso('escribir');
    } catch (e) {
      console.error(e);
      setError('No pudimos buscar tu pedido. Revisa tu conexión e inténtalo de nuevo.');
      setPaso('numero');
    }
  };

  // Llegó desde el correo con el número puesto: se busca solo
  useEffect(() => {
    if (numeroInicial && !buscadoInicial.current) { buscadoInicial.current = true; buscar(numeroInicial); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numeroInicial]);

  const agregarFotos = async (archivos) => {
    const libres = MAX_FOTOS - fotos.length;
    const lista = [...archivos].filter((a) => a.type.startsWith('image/')).slice(0, libres);
    if (!lista.length) return;
    if (archivos.length > libres) notificar.info(`Puedes subir hasta ${MAX_FOTOS} fotos.`);
    for (const archivo of lista) {
      const local = URL.createObjectURL(archivo);
      setFotos((f) => [...f, { local, subiendo: true }]);
      try {
        const comprimida = await comprimirImagen(archivo, 1200);
        const url = await subirImagen(comprimida);
        setFotos((f) => f.map((x) => (x.local === local ? { ...x, url, subiendo: false } : x)));
      } catch (e) {
        console.error(e);
        setFotos((f) => f.filter((x) => x.local !== local));
        notificar.error('No se pudo subir una foto. Inténtalo de nuevo.');
      }
    }
  };

  const publicar = async () => {
    if (!estrellas) { setError('Elige cuántas estrellas le das a tu pedido.'); return; }
    if (fotos.some((f) => f.subiendo)) { setError('Espera a que terminen de subir las fotos.'); return; }
    setError('');
    setPaso('enviando');
    const contenido = {
      estrellas,
      comentario: comentario.trim().slice(0, MAX_COMENTARIO),
      fotos: fotos.filter((f) => f.url).map((f) => f.url),
    };
    try {
      const lote = writeBatch(db);
      if (existente) {
        // Edición (una sola vez): se marca en el pedido y en la reseña
        lote.update(doc(db, COLECCION_ACCESO, cliente.numero), { ediciones: 1 });
        lote.update(doc(db, COLECCION_RESENAS, existente.id), { ...contenido, ediciones: 1, editada: serverTimestamp() });
        await lote.commit();
        onPublicada?.({ ...existente, ...contenido, ediciones: 1, editada: Date.now() });
      } else {
        // Nueva: la reseña pública no lleva el número de pedido; el enlace queda en un documento privado
        const ref = doc(collection(db, COLECCION_RESENAS));
        lote.set(doc(db, COLECCION_VINCULO, ref.id), { numero: cliente.numero, ediciones: 0 });
        lote.update(doc(db, COLECCION_ACCESO, cliente.numero), { resenaId: ref.id });
        const resena = { nombre: cliente.nombre || '', apellido: cliente.apellido || '', ...contenido, fecha: serverTimestamp(), visible: true, ediciones: 0 };
        lote.set(ref, resena);
        await lote.commit();
        onPublicada?.({ ...resena, id: ref.id, fecha: Date.now() });
      }
      setPaso('lista');
    } catch (e) {
      console.error(e);
      setError(existente ? 'No pudimos guardar los cambios. Puede que ya hayas editado esta reseña.' : 'No pudimos publicar tu reseña. Puede que este pedido ya tenga una.');
      setPaso('escribir');
    }
  };

  const otra = () => {
    setPaso('numero'); setCliente(null); setExistente(null); setNumero(''); setEstrellas(0); setComentario(''); setFotos([]); setError('');
  };

  return (
    <section id="calificar" className="relative overflow-hidden rounded-3xl border-2 border-tinta bg-white p-4 shadow-sticker sm:rounded-4xl sm:p-7">
      <Destello className="pointer-events-none absolute right-5 top-5 h-6 w-6" color="#FFE066" />
      <span className="chip bg-chicle-100 text-chicle-700"><MessageCircleHeart className="h-3.5 w-3.5" /> Califica tu pedido</span>

      {(paso === 'numero' || paso === 'buscando') && (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
          <h2 className="font-display text-xl font-bold text-tinta sm:text-2xl">¿Ya recibiste tu pedido?</h2>
          <p className="mt-1 text-sm text-tinta-500">Escribe tu número de pedido (lo encuentras en tu correo de confirmación) y cuéntanos qué tal te fue. ¿Ya dejaste tu reseña? Con el mismo número puedes editarla una vez.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">Número de pedido</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
              <input value={numero} onChange={(e) => setNumero(e.target.value)} inputMode="text" autoCapitalize="characters" placeholder="Ej. V-0033" className="campo rounded-full py-3 pl-11 font-mono uppercase tracking-wider" />
            </label>
            <button type="submit" disabled={paso === 'buscando'} className="btn-primario justify-center px-6 py-3">
              {paso === 'buscando' ? <><Loader2 className="h-4 w-4 animate-spin" /> Buscando…</> : <>Buscar mi pedido</>}
            </button>
          </div>
        </form>
      )}

      {(paso === 'escribir' || paso === 'enviando') && cliente && (
        <div className="mt-3 space-y-4">
          <div className="flex items-center gap-3 rounded-3xl bg-gradient-to-r from-lavanda-50 to-chicle-50 p-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-tinta bg-white font-display text-lg font-bold text-lavanda-600">
              {(cliente.nombre || '?').charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-bold text-tinta">¡Hola, {cliente.nombre} {cliente.apellido}! 👋</p>
              <p className="text-xs text-tinta-500">Pedido <strong className="font-mono text-lavanda-600">{cliente.numero}</strong> · <button type="button" onClick={otra} className="font-bold underline">no soy yo</button></p>
            </div>
          </div>

          {existente && (
            <p className="rounded-2xl border-2 border-dashed border-limon-300 bg-limon-100 p-3 text-xs font-bold text-tinta-700">
              ✏️ Ya dejaste una reseña para este pedido. Puedes editarla <u>una sola vez</u>: revisa bien antes de guardar.
            </p>
          )}
          <div className="text-center">
            <p className="etiqueta !mb-1">¿Cuántas estrellas le das?</p>
            <Estrellas valor={estrellas} onElegir={setEstrellas} tamano="h-10 w-10 sm:h-11 sm:w-11" className="justify-center" />
            <p className="mt-1 h-5 text-sm font-bold text-lavanda-600">{TEXTO_ESTRELLAS[estrellas]}</p>
          </div>

          <label className="block">
            <span className="etiqueta">Tu comentario <span className="normal-case text-tinta-300">(opcional)</span></span>
            <textarea value={comentario} onChange={(e) => setComentario(e.target.value.slice(0, MAX_COMENTARIO))} rows={4}
              placeholder="¿Qué fue lo que más te gustó? ¿Llegó bien tu pedido? ✨" className="campo resize-none" />
            <span className="mt-1 block text-right text-[11px] text-tinta-300">{comentario.length}/{MAX_COMENTARIO}</span>
          </label>

          <div>
            <span className="etiqueta">Fotos de tu pedido <span className="normal-case text-tinta-300">(opcional, hasta {MAX_FOTOS})</span></span>
            <div className="grid grid-cols-4 gap-2">
              {fotos.map((f) => (
                <div key={f.local} className="relative aspect-square overflow-hidden rounded-2xl border-2 border-tinta-100 bg-lavanda-50">
                  <img src={f.local} alt="" className={`h-full w-full object-cover ${f.subiendo ? 'opacity-50' : ''}`} />
                  {f.subiendo
                    ? <Loader2 className="absolute inset-0 m-auto h-6 w-6 animate-spin text-lavanda-600" />
                    : <button type="button" onClick={() => setFotos((l) => l.filter((x) => x.local !== f.local))} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-white/90 text-tinta shadow" aria-label="Quitar foto"><X className="h-3.5 w-3.5" /></button>}
                </div>
              ))}
              {fotos.length < MAX_FOTOS && (
                <button type="button" onClick={() => entradaFotos.current?.click()} className="grid aspect-square place-items-center rounded-2xl border-2 border-dashed border-lavanda-300 bg-lavanda-50 text-lavanda-600 transition hover:bg-lavanda-100">
                  <span className="flex flex-col items-center gap-1 text-[11px] font-bold"><Camera className="h-6 w-6" /> Agregar</span>
                </button>
              )}
            </div>
            <input ref={entradaFotos} type="file" accept="image/*" multiple hidden onChange={(e) => { agregarFotos(e.target.files || []); e.target.value = ''; }} />
          </div>

          {error && <p className="rounded-2xl bg-chicle-50 p-3 text-sm font-bold text-chicle-700">{error}</p>}
          <button type="button" onClick={publicar} disabled={paso === 'enviando'} className="btn-primario w-full justify-center py-3.5 text-base">
            {paso === 'enviando' ? <><Loader2 className="h-4 w-4 animate-spin" /> {existente ? 'Guardando…' : 'Publicando…'}</> : <><Send className="h-4 w-4" /> {existente ? 'Guardar cambios' : 'Publicar mi reseña'}</>}
          </button>
        </div>
      )}

      {paso === 'lista' && (
        <div className="mt-4 text-center">
          <p className="text-5xl">💜</p>
          <h2 className="mt-2 font-display text-2xl font-bold text-tinta">{existente ? '¡Listo, actualizamos tu reseña!' : '¡Gracias por tu reseña!'}</h2>
          <p className="mt-1 text-sm text-tinta-500">Tu opinión ayuda a que más personas conozcan nuestro universo ✨</p>
          <button type="button" onClick={otra} className="btn-suave mt-4">Calificar otro pedido</button>
        </div>
      )}

      {paso === 'ya' && (
        <div className="mt-4 text-center">
          <p className="text-5xl">🌟</p>
          <h2 className="mt-2 font-display text-xl font-bold text-tinta">Ya editaste la reseña de este pedido</h2>
          <p className="mt-1 text-sm text-tinta-500">¡Gracias, {cliente?.nombre}! Cada reseña se puede editar una sola vez.</p>
          <button type="button" onClick={otra} className="btn-suave mt-4">Calificar otro pedido</button>
        </div>
      )}

      {paso === 'oculta' && (
        <div className="mt-4 text-center">
          <p className="text-5xl">🌟</p>
          <h2 className="mt-2 font-display text-xl font-bold text-tinta">Este pedido ya tiene su reseña</h2>
          <p className="mt-1 text-sm text-tinta-500">¡Gracias, {cliente?.nombre}! Si necesitas cambiar algo, escríbenos por WhatsApp.</p>
          <button type="button" onClick={otra} className="btn-suave mt-4">Calificar otro pedido</button>
        </div>
      )}

      {paso === 'en_camino' && (
        <div className="mt-4 text-center">
          <p className="text-5xl">{cliente?.estado === 'enviado' ? '🚚' : '📦'}</p>
          <h2 className="mt-2 font-display text-xl font-bold text-tinta">
            {cliente?.estado === 'enviado' ? '¡Tu pedido ya va en camino!' : cliente?.estado === 'por_aprobar' ? 'Estamos revisando tu pedido' : '¡Estamos preparando tu pedido!'}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-tinta-500">
            {cliente?.nombre ? `${cliente.nombre}, ` : ''}podrás dejar tu reseña cuando lo recibas. Vuelve aquí con el mismo número y cuéntanos qué tal te fue 💜
          </p>
          <ol className="mx-auto mt-4 flex max-w-xs items-center justify-between text-[11px] font-bold">
            {[['Recibido', ['por_aprobar', 'recibido', 'enviado']], ['Enviado', ['enviado']], ['Entregado', []]].map(([t, hechos], i) => (
              <li key={t} className="flex flex-1 flex-col items-center gap-1">
                <span className={`grid h-8 w-8 place-items-center rounded-full border-2 ${hechos.includes(cliente?.estado) ? 'border-lavanda-500 bg-lavanda-500 text-white' : 'border-tinta-200 bg-white text-tinta-300'}`}>{i + 1}</span>
                <span className={hechos.includes(cliente?.estado) ? 'text-lavanda-700' : 'text-tinta-300'}>{t}</span>
              </li>
            ))}
          </ol>
          <button type="button" onClick={otra} className="btn-suave mt-4">Buscar otro pedido</button>
        </div>
      )}

      {paso === 'cancelado' && (
        <div className="mt-4 text-center">
          <p className="text-5xl">😿</p>
          <h2 className="mt-2 font-display text-xl font-bold text-tinta">
            {cliente?.estado === 'devuelto' ? 'Este pedido fue devuelto' : 'Este pedido fue cancelado'}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-tinta-500">
            Por eso no se puede dejar una reseña de este pedido.
          </p>
          <div className="mx-auto mt-3 max-w-sm rounded-2xl border-2 border-dashed border-chicle-200 bg-chicle-50 p-3 text-left">
            <p className="text-[11px] font-bold uppercase tracking-wide text-chicle-600">Motivo</p>
            <p className="mt-0.5 text-sm font-bold text-tinta">{cliente?.motivo || 'No se indicó un motivo.'}</p>
          </div>
          <p className="mt-3 text-xs text-tinta-400">¿Tienes dudas? Escríbenos por WhatsApp y con gusto te ayudamos.</p>
          <button type="button" onClick={otra} className="btn-suave mt-4">Buscar otro pedido</button>
        </div>
      )}

      {error && (paso === 'numero') && <p className="mt-3 rounded-2xl bg-chicle-50 p-3 text-sm font-bold text-chicle-700">{error}</p>}
    </section>
  );
}

/* Tarjeta de una reseña */
function TarjetaResena({ r, onFoto }) {
  return (
    <article className="flex break-inside-avoid flex-col gap-2 rounded-3xl border-2 border-tinta-100 bg-white p-4 transition hover:border-lavanda-300 hover:shadow-sticker-sm">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-lavanda-200 to-chicle-200 font-display font-bold text-tinta">
          {nombrePublico(r).charAt(0)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display font-bold text-tinta">{nombrePublico(r)}</p>
          <p className="text-[11px] text-tinta-400">{fechaResena(r.fecha)}{r.editada ? ' · editada' : ''} · <span className="text-menta-600">✔ Compra verificada</span></p>
        </div>
      </div>
      <Estrellas valor={Number(r.estrellas) || 0} tamano="h-4 w-4" />
      {r.comentario && <p className="whitespace-pre-line text-sm leading-relaxed text-tinta-600">{r.comentario}</p>}
      {(r.fotos || []).length > 0 && (
        <div className="grid grid-cols-4 gap-1.5">
          {r.fotos.map((url, i) => (
            <button key={url} type="button" onClick={() => onFoto(r.fotos, i)} className="aspect-square overflow-hidden rounded-xl bg-lavanda-50">
              <img src={optimizarImg(url, 240)} alt={`Foto ${i + 1} de la reseña`} loading="lazy" className="h-full w-full object-cover transition hover:scale-105" />
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

/* Visor de fotos en grande */
function VisorFotos({ fotos, indice, onClose }) {
  const [i, setI] = useState(indice);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-noche/85 p-4 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true">
      <button type="button" onClick={onClose} className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] grid h-10 w-10 place-items-center rounded-full bg-white text-tinta" aria-label="Cerrar"><X className="h-5 w-5" /></button>
      <img src={optimizarImg(fotos[i], 1200)} alt="" className="max-h-[80vh] max-w-full rounded-3xl border-2 border-white object-contain" onClick={(e) => e.stopPropagation()} />
      {fotos.length > 1 && (
        <div className="absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] flex gap-2" onClick={(e) => e.stopPropagation()}>
          {fotos.map((_, n) => <button key={n} type="button" onClick={() => setI(n)} className={`h-2.5 rounded-full transition-all ${n === i ? 'w-6 bg-white' : 'w-2.5 bg-white/50'}`} aria-label={`Foto ${n + 1}`} />)}
        </div>
      )}
    </div>
  );
}

/** Página pública: /resenas (y /resenas?pedido=V-0033 desde el correo) */
export default function PaginaResenas() {
  const [params] = useSearchParams();
  const numeroInicial = normalizarNumeroPedido(params.get('pedido') || '');
  const [resenas, setResenas] = useState(null);
  const [visor, setVisor] = useState(null);

  useEffect(() => { document.title = 'Reseñas · Cosmos Cute'; }, []);
  useEffect(() => {
    let vivo = true;
    getDocs(query(collection(db, COLECCION_RESENAS), where('visible', '==', true)))
      .then((s) => vivo && setResenas(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => msResena(b.fecha) - msResena(a.fecha))))
      .catch((e) => { console.error(e); if (vivo) setResenas([]); });
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    if (numeroInicial) setTimeout(() => document.getElementById('calificar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [numeroInicial]);

  const lista = resenas || [];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6">
      <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-tinta-400 hover:text-lavanda-600"><ArrowLeft className="h-4 w-4" /> Volver a la tienda</Link>

      <section className="relative overflow-hidden rounded-3xl border-2 border-tinta bg-gradient-to-br from-limon-100 via-white to-chicle-100 p-4 shadow-sticker sm:rounded-4xl sm:p-8">
        <span className="pointer-events-none absolute -right-4 -top-4 text-[80px] leading-none opacity-20 sm:-right-6 sm:-top-6 sm:text-[120px]" aria-hidden="true">⭐</span>
        <span className="chip bg-white text-lavanda-600"><Heart className="h-3.5 w-3.5" /> Lo que dicen de nosotros</span>
        <h1 className="mt-2 font-display text-2xl font-bold text-tinta sm:mt-3 sm:text-4xl">Reseñas de nuestros clientes</h1>
        <p className="mt-1 max-w-xl text-xs text-tinta-500 sm:mt-2 sm:text-base">Opiniones reales de personas que recibieron su pedido de Cosmos Cute. ¿Ya recibiste el tuyo? ¡Cuéntanos! ✨</p>

      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
        <div className="lg:sticky lg:top-24">
          <Calificar numeroInicial={numeroInicial} onPublicada={(r) => setResenas((l) => [r, ...(l || []).filter((x) => x.id !== r.id)])} />
        </div>

        <div>
          {!resenas ? (
            <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto h-40 rounded-3xl" />)}</div>
          ) : lista.length ? (
            <div className="gap-3 sm:columns-2 [&>*]:mb-3">{lista.map((r) => <TarjetaResena key={r.id} r={r} onFoto={(fotos, i) => setVisor({ fotos, i })} />)}</div>
          ) : (
            <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-400">
              ¡Aún no hay reseñas! Sé la primera persona en contarnos cómo le fue 💜
            </p>
          )}
        </div>
      </div>

      {visor && <VisorFotos fotos={visor.fotos} indice={visor.i} onClose={() => setVisor(null)} />}
    </div>
  );
}

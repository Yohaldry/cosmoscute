import { useEffect, useMemo, useState } from 'react';
import { anunciarTiendaDrop } from '../../lib/presencia';
import { registrarEventoDrop } from '../../lib/eventosDrop';
import { useSesionCliente } from '../cliente/SesionCliente';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { Plus, Minus, Search, Store, ShoppingBag } from 'lucide-react';
import { FichaProductoSocio } from './comun';
import { useCart } from '../cartcontent/CartContext';
import { leerTiendaDrop, leerHabilitadosDrop, habilitadoDrop, comboComoProducto } from '../../lib/socios';
import { obtenerCatalogo, obtenerCombos, comboParaCarrito, formatearPrecio, disponiblesDe, coloresDe, disponiblesColor, tieneColores, conColor } from '../../lib/tienda';
import { PuntosColores } from '../tienda/SelectorColores';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';
import { EsqueletoProductos } from '../tienda/TarjetaProducto';

const unidades = (p) => disponiblesDe(p);

/** Catálogo público de un dropshipper: sus productos con sus precios. Despacha Cosmos Cute. */
export default function TiendaDrop() {
  const { slug } = useParams();
  const { addToCart } = useCart();
  const { usuario, cargando: cargandoSesion } = useSesionCliente();
  const [params, setParams] = useSearchParams();
  const [cantidad, setCantidad] = useState(1);
  const [tienda, setTienda] = useState(undefined);
  const [catalogo, setCatalogo] = useState([]);
  const [habilitados, setHabilitados] = useState(null);
  const [texto, setTexto] = useState('');

  useEffect(() => {
    Promise.all([leerTiendaDrop(slug), obtenerCatalogo(), obtenerCombos().catch(() => []), leerHabilitadosDrop()])
      .then(([t, c, combos, h]) => { setTienda(t && t.activa !== false ? t : null); setCatalogo([...combos.map(comboComoProducto), ...c]); setHabilitados(h); })
      .catch(() => setTienda(null));
  }, [slug]);

  const productos = useMemo(() => {
    if (!tienda) return [];
    const q = texto.trim().toLowerCase();
    return catalogo
      .filter((p) => Number(tienda.productos?.[p.id]) > 0 && habilitadoDrop(habilitados, p.id))
      .filter((p) => !q || `${p.nombre} ${p.categoria}`.toLowerCase().includes(q))
      .map((p) => ({ ...p, precioDrop: Number(tienda.productos[p.id]) }))
      .sort((a, b) => (unidades(b) > 0) - (unidades(a) > 0) || a.nombre.localeCompare(b.nombre));
  }, [tienda, catalogo, texto, habilitados]);

  useEffect(() => { if (tienda?.nombre) anunciarTiendaDrop(tienda.nombre); }, [tienda?.nombre]);
  // Avisa al dropshipper que abrieron su link (una vez por visita)
  const esDueno = !!usuario && usuario.uid === tienda?.uid; // el dropshipper mirando su propia tienda no cuenta
  useEffect(() => { if (tienda?.uid && !cargandoSesion && !esDueno) registrarEventoDrop(tienda.uid, tienda.slug, 'visita'); }, [tienda?.uid, tienda?.slug, esDueno, cargandoSesion]);
  const idViendo = params.get('p');
  useEffect(() => {
    if (!tienda?.uid || !idViendo || esDueno || cargandoSesion) return;
    const p = catalogo.find((x) => x.id === idViendo);
    if (p) registrarEventoDrop(tienda.uid, tienda.slug, 'producto', { producto: p.nombre, productoId: p.id });
  }, [tienda?.uid, tienda?.slug, idViendo, catalogo, esDueno, cargandoSesion]);
  if (tienda === undefined) return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6"><div className="esqueleto mb-6 h-32" /><EsqueletoProductos /></div>;
  if (tienda === null) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <p className="text-5xl">🔭</p>
        <h1 className="mt-3 font-display text-2xl font-bold text-tinta">Esta tienda no existe</h1>
        <p className="mt-1 text-sm text-tinta-500">Revisa el enlace o visita la tienda principal.</p>
        <Link to="/" className="btn-primario mt-5">Ir a Cosmos Cute</Link>
      </div>
    );
  }

  const viendo = productos.find((p) => p.id === params.get('p')) || null;
  const abrir = (p) => { setCantidad(1); setParams({ p: p.id }); };
  // Color elegido en la ficha (viene en el link si se abre desde el carrito)
  const colorVisto = viendo && tieneColores(viendo)
    ? (coloresDe(viendo).find((c) => c.nombre === params.get('color') && disponiblesColor(viendo, c.nombre) > 0) || coloresDe(viendo).find((c) => disponiblesColor(viendo, c.nombre) > 0))?.nombre || ''
    : '';
  const elegirColor = (nombre) => { setCantidad(1); setParams({ p: viendo.id, color: nombre }, { replace: true }); };
  const cerrar = () => setParams({}, { replace: true });

  const datosTienda = { slug: tienda.slug, uid: tienda.uid, nombre: tienda.nombre, ...(tienda.duenoNombre ? { duenoNombre: tienda.duenoNombre } : {}) };
  const agregar = (p, opciones) => {
    if (usuario?.uid !== tienda.uid) registrarEventoDrop(tienda.uid, tienda.slug, 'carrito', { producto: opciones?.color ? `${p.nombre} · ${opciones.color}` : p.nombre, productoId: p.id, cantidad: opciones?.cantidad || 1 });
    return agregarAlCarrito(p, opciones);
  };
  const agregarAlCarrito = (p, opciones) => (p.esCombo ? addToCart({ ...comboParaCarrito(p.combo), precio: p.precioDrop, tiendaDrop: datosTienda }, opciones) : opciones?.color ? addToCart(
    conColor(p, opciones.color, { precio: p.precioDrop, tiendaDrop: datosTienda }), opciones,
  ) : addToCart({
    id: p.id, nombre: p.nombre, img: p.img, descripcion: p.descripcion, codigo: p.codigo,
    precio: p.precioDrop,
    udisponibles: p.udisponibles, reservado: p.reservado,
    tiendaDrop: datosTienda,
  }, opciones));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-32 pt-6 sm:px-6">
      <div className="bg-galaxia relative mb-6 overflow-hidden rounded-4xl border-2 border-tinta p-6 text-white shadow-sticker">
        <div className="flex items-center gap-4">
          {tienda.foto ? <img src={optimizarImg(tienda.foto, 200)} alt="" className="h-16 w-16 rounded-full border-2 border-white object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-full border-2 border-white bg-white/15"><Store className="h-7 w-7" /></span>}
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-lavanda-200">Tienda aliada de Cosmos Cute</p>
            <h1 className="truncate font-display text-2xl font-bold sm:text-3xl">{tienda.nombre}</h1>
            {tienda.descripcion && <p className="mt-1 line-clamp-2 text-sm text-white/80">{tienda.descripcion}</p>}
          </div>
        </div>
      </div>

      <label className="relative mb-5 block max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar en esta tienda…" className="campo rounded-full py-2.5 pl-10" />
      </label>

      {productos.length === 0 ? (
        <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-10 text-center text-sm text-tinta-300">Esta tienda aún no tiene productos.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {productos.map((p) => {
            const agotado = unidades(p) <= 0;
            return (
              <article key={p.id} className="flex flex-col rounded-3xl border-2 border-tinta-50 bg-white p-2.5 transition hover:-translate-y-0.5 hover:shadow-papel">
                <button type="button" onClick={() => abrir(p)} className="relative block aspect-square overflow-hidden rounded-2xl bg-lavanda-50" aria-label={`Ver ${p.nombre}`}>
                  <img src={optimizarImg(p.img || IMAGEN_POR_DEFECTO, 400)} alt={p.nombre} loading="lazy" className={`h-full w-full object-cover ${agotado ? 'opacity-50 grayscale' : ''}`} />
                  {agotado && <span className="absolute left-2 top-2 rounded-full bg-chicle-500 px-2 py-0.5 text-[10px] font-black uppercase text-white">Agotado</span>}
                </button>
                <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-lavanda-500">{p.categoria}</p>
                <button type="button" onClick={() => abrir(p)} className="line-clamp-2 flex-1 text-left font-display text-sm font-semibold leading-snug text-tinta hover:text-lavanda-600">{p.nombre}</button>
                <PuntosColores producto={p} className="mt-1" />
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-tinta">{formatearPrecio(p.precioDrop)}</span>
                  <button onClick={() => (tieneColores(p) ? abrir(p) : agregar(p))} disabled={agotado} className="grid h-10 w-10 place-items-center rounded-xl border-2 border-tinta bg-lavanda-500 text-white shadow-sticker-sm transition active:translate-y-0.5 disabled:opacity-40" aria-label={`Agregar ${p.nombre} al carrito`}>
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {viendo && (() => {
        const stock = colorVisto ? disponiblesColor(viendo, colorVisto) : unidades(viendo);
        return (
          <FichaProductoSocio producto={viendo} precio={viendo.precioDrop} etiquetaPrecio="Precio" paraCliente onClose={cerrar} color={colorVisto} onColor={elegirColor}
            pie={stock ? (
              <div className="flex items-center gap-3">
                <div className="flex shrink-0 items-center rounded-xl border-2 border-tinta-100">
                  <button onClick={() => setCantidad((c) => Math.max(1, c - 1))} disabled={cantidad <= 1} className="grid h-11 w-11 place-items-center disabled:opacity-30" aria-label="Menos"><Minus className="h-4 w-4" /></button>
                  <span className="w-9 text-center font-black">{cantidad}</span>
                  <button onClick={() => setCantidad((c) => Math.min(stock, c + 1))} disabled={cantidad >= stock} className="grid h-11 w-11 place-items-center disabled:opacity-30" aria-label="Más"><Plus className="h-4 w-4" /></button>
                </div>
                <button onClick={async () => { await agregar(viendo, { cantidad, ...(colorVisto ? { color: colorVisto } : {}) }); cerrar(); }} className="btn-primario flex-1 py-3"><ShoppingBag className="h-4 w-4" /> Agregar{colorVisto ? ` ${colorVisto.toLowerCase()}` : ''} · {formatearPrecio(cantidad * viendo.precioDrop)}</button>
              </div>
            ) : <p className="text-center text-sm font-bold text-chicle-600">Producto agotado</p>} />
        );
      })()}
      <p className="mt-8 text-center text-xs text-tinta-300">Pedidos despachados por Cosmos Cute 🪐 · Pagos y entregas coordinados por WhatsApp</p>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { anunciarProducto } from '../lib/presencia';
import { useParams, useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShoppingBag, Plus, Minus, Check, ShieldCheck, Truck, Gift, MessageCircle } from 'lucide-react';
import { useCart } from './cartcontent/CartContext';
import { db, consultaCacheada } from '../firebaseTienda';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore/lite';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../lib/cloudinary';
import { precioProducto, paraCarrito, formatearPrecio, enlaceWhatsApp, estaActivo, emojiCategoria, disponiblesDe, agotadosAlFinal, coloresDe, disponiblesColor, conColor } from '../lib/tienda';
import SelectorColores from './tienda/SelectorColores';
import TarjetaProducto from './tienda/TarjetaProducto';
import FotoZoom from './ui/FotoZoom';

const imagenesDe = (p) => [p?.img, p?.img1, p?.image].filter((v, i, arr) => typeof v === 'string' && v.startsWith('http') && arr.indexOf(v) === i);

export default function VistaDetalleProducto() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();

  const location = useLocation();
  // Si venimos de una lista, el producto ya viene en la navegación y se pinta al instante
  const productoPrevio = location.state?.producto?.id === id ? location.state.producto : null;
  const [producto, setProducto] = useState(productoPrevio);
  const [loading, setLoading] = useState(!productoPrevio);
  const [cantidad, setCantidad] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const [fotoActiva, setFotoActiva] = useState(0);
  const [relacionados, setRelacionados] = useState([]);
  const [params] = useSearchParams();
  const [color, setColor] = useState(params.get('color') || '');

  useEffect(() => {
    let activo = true;
    setFotoActiva(0);
    setCantidad(1);
    if (!productoPrevio) setLoading(true);
    setColor(params.get('color') || '');
    getDoc(doc(db, 'inventario', id))
      .then((snap) => { if (activo) setProducto(snap.exists() ? { id: snap.id, ...snap.data() } : null); })
      .catch((error) => console.error('Error al cargar el producto:', error))
      .finally(() => { if (activo) setLoading(false); });
    return () => { activo = false; };
  }, [id, productoPrevio]);

  // Productos de la misma categoría (comparte caché con la vista de categoría)
  const categoria = (producto?.categoria || '').toUpperCase();
  // Avisa al panel qué producto se está mirando en vivo
  useEffect(() => { if (producto?.id) anunciarProducto(producto.id, producto.nombre); }, [producto?.id, producto?.nombre]);
  useEffect(() => {
    if (!categoria) return;
    let activo = true;
    consultaCacheada(`categoria:${categoria}`, async () => {
      const snap = await getDocs(query(collection(db, 'inventario'), where('categoria', '==', categoria)));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    })
      .then((lista) => { if (activo) setRelacionados(agotadosAlFinal(lista.filter((p) => p.id !== id && estaActivo(p))).slice(0, 4)); })
      .catch(() => {});
    return () => { activo = false; };
  }, [categoria, id]);

  if (loading) {
    return (
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-2">
        <div className="esqueleto aspect-square rounded-4xl" />
        <div className="space-y-4">
          <div className="esqueleto h-4 w-24" /><div className="esqueleto h-10 w-3/4" /><div className="esqueleto h-8 w-32" />
          <div className="esqueleto h-24" /><div className="esqueleto h-14" />
        </div>
      </div>
    );
  }

  if (!producto) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-6xl">🥺</p>
        <h2 className="mt-4 text-2xl font-bold text-tinta">Producto no encontrado</h2>
        <p className="mt-1 text-tinta-500">Es posible que este tesoro ya no esté disponible.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => navigate(-1)} className="btn-secundario">Volver</button>
          <Link to="/categorias" className="btn-primario">Ver catálogo</Link>
        </div>
      </div>
    );
  }

  const { precio, precioAntes, porcentaje } = precioProducto(producto);
  // Con colores: se elige uno (por defecto el primero que tenga unidades) y la foto cambia a la de ese color
  const colores = coloresDe(producto);
  const colorActual = colores.find((c) => c.nombre === color && disponiblesColor(producto, c.nombre) > 0)
    || colores.find((c) => disponiblesColor(producto, c.nombre) > 0) || null;
  const fotoColor = colorActual?.img && colorActual.img.startsWith('http') ? colorActual.img : null;
  const fotos = [...new Set([fotoColor, ...imagenesDe(producto), ...colores.map((c) => c.img).filter((f) => f?.startsWith('http'))].filter(Boolean))];
  const fotoPrincipal = fotos[fotoActiva] || fotos[0] || IMAGEN_POR_DEFECTO;
  const stockTotal = disponiblesDe(producto);
  const stock = colorActual ? disponiblesColor(producto, colorActual.nombre) : colores.length ? 0 : stockTotal;
  const agotado = stockTotal <= 0;
  const elegirColor = (nombre) => { setColor(nombre); setFotoActiva(0); setCantidad(1); };

  const agregar = () => {
    if (agotado || stock <= 0) return;
    addToCart(colorActual ? conColor(paraCarrito(producto), colorActual.nombre) : paraCarrito(producto), { cantidad });
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1800);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
      <nav className="flex items-center gap-2 text-sm text-tinta-300" aria-label="Ruta">
        <button onClick={() => navigate(-1)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-tinta-100 bg-white text-tinta transition hover:-translate-x-0.5" aria-label="Volver">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <Link to="/" className="hover:text-lavanda-600">Inicio</Link> /
        {categoria && <><Link to={`/categoria/${encodeURIComponent(categoria)}`} className="capitalize hover:text-lavanda-600">{categoria.toLowerCase()}</Link> /</>}
        <span className="truncate font-semibold text-tinta-500">{producto.nombre}</span>
      </nav>

      <div className="mt-6 grid gap-8 md:grid-cols-2 lg:gap-12">
        {/* Galería */}
        <div className="md:sticky md:top-28 md:self-start">
          <div className="relative rounded-4xl border-2 border-tinta bg-white p-3 shadow-sticker">
            <span className="washi washi-chicle -top-3 left-8 -rotate-6" />
            <span className="washi washi-menta -top-3 right-8 rotate-6" />
            <FotoZoom src={optimizarImg(fotoPrincipal, 1400)} alt={producto.nombre} className="aspect-square rounded-3xl bg-chicle-50" imgClassName={agotado ? 'opacity-60 grayscale' : ''} pista={!agotado}>
              {agotado && <span className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 -rotate-6 bg-tinta/85 py-3 text-center font-display text-2xl font-bold uppercase tracking-widest text-white">Agotado</span>}
              {porcentaje > 0 && (
                <span className="pointer-events-none absolute left-4 top-4 rotate-[-6deg] rounded-2xl border-2 border-tinta bg-limon-300 px-3 py-1.5 font-display text-lg font-bold text-tinta shadow-sticker-sm">-{porcentaje}%</span>
              )}
            </FotoZoom>
          </div>
          {fotos.length > 1 && (
            <div className="mt-4 flex gap-3">
              {fotos.map((f, i) => (
                <button key={f} onClick={() => setFotoActiva(i)} aria-label={`Ver foto ${i + 1}`}
                  className={`h-20 w-20 overflow-hidden rounded-2xl border-2 transition ${i === fotoActiva ? 'border-tinta shadow-sticker-sm' : 'border-tinta-100 opacity-70 hover:opacity-100'}`}>
                  <img src={optimizarImg(f, 160)} alt="" className="h-full w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Información */}
        <div className="flex flex-col">
          <span className="chip self-start border border-lavanda-200 bg-lavanda-50 capitalize text-lavanda-600">{emojiCategoria(categoria)} {categoria.toLowerCase() || 'cosmos cute'}</span>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-tinta sm:text-4xl">{producto.nombre}</h1>

          <div className="mt-4 flex flex-wrap items-end gap-x-3">
            <span className="font-display text-4xl font-bold text-tinta">{formatearPrecio(precio)}</span>
            <span className="pb-1 text-sm font-semibold text-tinta-300">COP</span>
            {precioAntes && <span className="pb-1 text-lg font-semibold text-tinta-300 line-through">{formatearPrecio(precioAntes)}</span>}
          </div>
          {precioAntes && <p className="mt-1 text-sm font-bold text-menta-600">¡Ahorras {formatearPrecio(precioAntes - precio)}! 🎉</p>}

          <div className="bg-renglones mt-6 rounded-3xl border border-tinta-100 p-5 leading-7 text-tinta-700">
            {producto.descripcion || 'Un artículo especial seleccionado para ti, con detalles únicos de nuestra colección cute. ✨'}
          </div>

          {colores.length > 0 && (
            <div className="mt-6">
              <SelectorColores producto={producto} elegido={colorActual?.nombre} onElegir={elegirColor} />
            </div>
          )}

          {stock > 0 && stock <= 3 && (
            <p className="mt-4 inline-flex items-center gap-2 self-start rounded-full bg-durazno-50 px-3 py-1 text-sm font-bold text-durazno-500">
              <span className="h-2 w-2 animate-pulse rounded-full bg-durazno-400" /> ¡Solo {stock === 1 ? 'queda 1' : `quedan ${stock}`}{colorActual ? ` en ${colorActual.nombre.toLowerCase()}` : ''}!
            </p>
          )}

          {agotado && (
            <p className="mt-4 rounded-2xl border border-tinta-100 bg-tinta-50 px-4 py-3 text-sm font-semibold text-tinta-500">
              😿 Este producto está agotado por ahora. Escríbenos por WhatsApp y te avisamos cuando vuelva.
            </p>
          )}

          {/* Cantidad + agregar */}
          {!agotado && (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <div className="flex items-center justify-between rounded-2xl border-2 border-tinta-100 bg-white p-1.5 sm:w-40">
              <button onClick={() => setCantidad((c) => Math.max(1, c - 1))} className="grid h-11 w-11 place-items-center rounded-xl text-tinta transition hover:bg-tinta-50 active:scale-90" aria-label="Menos">
                <Minus className="h-4 w-4" />
              </button>
              <span className="font-display text-xl font-bold text-tinta" aria-live="polite">{cantidad}</span>
              <button onClick={() => setCantidad((c) => Math.min(10, stock, c + 1))} className="grid h-11 w-11 place-items-center rounded-xl text-tinta transition hover:bg-tinta-50 active:scale-90" aria-label="Más">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <button onClick={agregar} className={`btn flex-1 py-4 text-base text-white ${isAdded ? 'bg-menta-500' : 'bg-lavanda-500 shadow-brillo hover:bg-lavanda-600'}`}>
              {isAdded ? <><Check className="h-5 w-5 animate-pop" /> ¡Agregado al carrito!</> : <><ShoppingBag className="h-5 w-5" /> Agregar{colorActual ? ` ${colorActual.nombre.toLowerCase()}` : ''} · {formatearPrecio(precio * cantidad)}</>}
            </button>
          </div>
          )}
          <a href={enlaceWhatsApp(`¡Hola! Tengo una pregunta sobre: ${producto.nombre} ✨`)} target="_blank" rel="noopener noreferrer" className="btn-fantasma mt-2 self-start">
            <MessageCircle className="h-4 w-4" /> Preguntar por WhatsApp
          </a>

          <div className="mt-6 grid grid-cols-3 gap-2">
            {[
              { i: ShieldCheck, t: 'Compra segura', c: 'bg-menta-50 text-menta-600' },
              { i: Truck, t: 'Envíos al país', c: 'bg-cielo-100 text-cielo-400' },
              { i: Gift, t: 'Regalito sorpresa', c: 'bg-chicle-50 text-chicle-600' },
            ].map(({ i: Icono, t, c }) => (
              <div key={t} className="flex flex-col items-center gap-1.5 rounded-2xl border border-tinta-50 bg-white p-3 text-center">
                <span className={`grid h-9 w-9 place-items-center rounded-xl ${c}`}><Icono className="h-4 w-4" /></span>
                <span className="text-[11px] font-bold leading-tight text-tinta-500">{t}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {relacionados.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-5 text-2xl font-bold text-tinta">También te puede <span className="text-lavanda-500">encantar</span> 💕</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {relacionados.map((p, i) => <TarjetaProducto key={p.id} producto={p} indice={i} />)}
          </div>
        </section>
      )}
    </div>
  );
}

import {useState, useEffect, useMemo, Suspense} from 'react';
import { lazyConReintento } from '../lib/actualizacion';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Search, Rocket, SlidersHorizontal } from 'lucide-react';
import { db, consultaCacheada, leerCache } from '../firebaseTienda';
import { collection, query, where, getDocs } from 'firebase/firestore/lite';
import TarjetaProducto, { EsqueletoProductos } from './tienda/TarjetaProducto';
import { estaActivo, precioProducto, emojiCategoria, agotadosAlFinal } from '../lib/tienda';

// El modal (y EmailJS) se descarga solo cuando se abre
const ModalPedido = lazyConReintento(() => import('./ModalPedido'));

// Valores con los que puede estar guardado el campo "promocion"
const VALORES_PROMOCION = [true, 'true', 'TRUE', 1];

const ORDENES = [
  { id: 'relevancia', texto: 'Destacados' },
  { id: 'menor', texto: 'Menor precio' },
  { id: 'mayor', texto: 'Mayor precio' },
  { id: 'nombre', texto: 'A – Z' },
];

export default function VistaCategoria() {
  const { nombreCategoria } = useParams();
  const navigate = useNavigate();

  // Decodificamos el nombre de la categoría enviado por la URL
  const categoriaNombre = decodeURIComponent(nombreCategoria || '').toUpperCase();
  const esPromociones = categoriaNombre === 'PROMOCIONES' || categoriaNombre === 'PROMOCION';
  const claveCache = `categoria:${categoriaNombre}`;

  // Si la categoría ya se visitó en esta sesión se pinta al instante
  const [productos, setProductos] = useState(() => leerCache(claveCache) || []);
  const [loading, setLoading] = useState(() => !leerCache(claveCache));
  const [searchTerm, setSearchTerm] = useState('');
  const [orden, setOrden] = useState('relevancia');
  const [isOpenModal, setIsOpenModal] = useState(false);

  useEffect(() => {
    if (!categoriaNombre) return;
    let activo = true;

    const cacheados = leerCache(claveCache);
    setProductos(cacheados || []);
    setLoading(!cacheados);

    consultaCacheada(claveCache, async () => {
      // Promociones: se filtra en Firestore (no se descarga todo el inventario)
      const q = esPromociones
        ? query(collection(db, 'inventario'), where('promocion', 'in', VALORES_PROMOCION))
        : query(collection(db, 'inventario'), where('categoria', '==', categoriaNombre));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    })
      .then((lista) => { if (activo) setProductos(lista); })
      .catch((error) => console.error('Error al cargar los productos:', error))
      .finally(() => { if (activo) setLoading(false); });

    return () => { activo = false; };
  }, [categoriaNombre, claveCache, esPromociones]);

  const visibles = useMemo(() => {
    const termino = searchTerm.toLowerCase().trim();
    const lista = productos
      .filter(estaActivo)
      .filter((p) => !termino || (p.nombre || '').toLowerCase().includes(termino) || (p.descripcion || '').toLowerCase().includes(termino));
    if (orden === 'menor') lista.sort((a, b) => precioProducto(a).precio - precioProducto(b).precio);
    if (orden === 'mayor') lista.sort((a, b) => precioProducto(b).precio - precioProducto(a).precio);
    if (orden === 'nombre') lista.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));
    return agotadosAlFinal(lista);
  }, [productos, searchTerm, orden]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
      {/* Migas y título */}
      <nav className="flex items-center gap-2 text-sm text-tinta-300" aria-label="Ruta">
        <button onClick={() => navigate(-1)} className="grid h-9 w-9 place-items-center rounded-xl border border-tinta-100 bg-white text-tinta transition hover:-translate-x-0.5" aria-label="Volver">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <Link to="/" className="hover:text-lavanda-600">Inicio</Link> /
        <Link to="/categorias" className="hover:text-lavanda-600">Categorías</Link> /
        <span className="truncate font-semibold capitalize text-tinta-500">{categoriaNombre.toLowerCase()}</span>
      </nav>

      <div className="relative mt-5 overflow-hidden rounded-4xl border-2 border-tinta bg-lavanda-100 p-6 shadow-sticker sm:p-8">
        <span className="bg-cuadricula absolute inset-0 opacity-60" aria-hidden="true" />
        <span className="absolute -right-4 -top-6 text-[110px] opacity-25 sm:text-[150px]" aria-hidden="true">{emojiCategoria(categoriaNombre)}</span>
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="chip bg-white text-lavanda-600">Categoría</span>
            <h1 className="mt-2 text-3xl font-bold capitalize text-tinta sm:text-5xl">{categoriaNombre.toLowerCase()}</h1>
            <p className="mt-1 text-tinta-500">{loading ? 'Cargando productos…' : `${visibles.length} ${visibles.length === 1 ? 'producto' : 'productos'} para ti`}</p>
          </div>
          <button onClick={() => setIsOpenModal(true)} className="btn-secundario self-start sm:self-auto">
            <Rocket className="h-4 w-4 text-lavanda-500" /> Comprar partida
          </button>
        </div>
      </div>

      {/* Buscador y orden */}
      <div className="sticky top-[72px] z-20 -mx-4 mt-6 bg-papel/90 px-4 py-3 backdrop-blur sm:top-[80px] lg:top-[84px] sm:mx-0 sm:px-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
            <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder={`Buscar en ${categoriaNombre.toLowerCase()}…`} className="campo rounded-full pl-11" />
          </div>
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-tinta-300" />
            {ORDENES.map((o) => (
              <button key={o.id} onClick={() => setOrden(o.id)}
                className={`chip shrink-0 border py-1.5 transition ${orden === o.id ? 'border-tinta bg-tinta text-white' : 'border-tinta-100 bg-white text-tinta-500 hover:border-tinta-300'}`}>
                {o.texto}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <EsqueletoProductos cantidad={8} />
        ) : visibles.length === 0 ? (
          <div className="rounded-4xl border-2 border-dashed border-tinta-100 bg-white p-10 text-center">
            <p className="text-5xl">🧸</p>
            <p className="mt-3 font-display text-lg font-semibold text-tinta">Aún no hay productos aquí</p>
            <p className="text-sm text-tinta-300">Intenta con otra búsqueda o vuelve pronto, ¡siempre llegan cositas nuevas!</p>
            <Link to="/categorias" className="btn-primario mt-5">Explorar otras categorías</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {visibles.map((item, i) => <TarjetaProducto key={item.id} producto={item} indice={i} />)}
          </div>
        )}
      </div>

      {isOpenModal && (
        <Suspense fallback={null}>
          <ModalPedido isOpen={isOpenModal} onClose={() => setIsOpenModal(false)} />
        </Suspense>
      )}
    </div>
  );
}

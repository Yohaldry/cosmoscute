import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { leerCache } from '../firebaseTienda';
import { obtenerCatalogo } from '../lib/tienda';
import TarjetaProducto, { EsqueletoProductos } from './tienda/TarjetaProducto';

const normalizar = (t = '') => t.toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Búsqueda en todo el catálogo (se descarga una vez por sesión). */
export default function Buscar() {
  const [params, setParams] = useSearchParams();
  const [texto, setTexto] = useState(params.get('q') || '');
  const [catalogo, setCatalogo] = useState(() => leerCache('catalogo') || []);
  const [cargando, setCargando] = useState(() => !leerCache('catalogo'));
  const [categoria, setCategoria] = useState('TODAS');

  useEffect(() => {
    let activo = true;
    obtenerCatalogo()
      .then((lista) => { if (activo) setCatalogo(lista); })
      .catch((e) => console.error('Error cargando catálogo:', e))
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, []);

  // La URL refleja la búsqueda para poder compartirla
  useEffect(() => {
    const t = setTimeout(() => setParams(texto ? { q: texto } : {}, { replace: true }), 250);
    return () => clearTimeout(t);
  }, [texto, setParams]);

  const categorias = useMemo(() => ['TODAS', ...new Set(catalogo.map((p) => p.categoria).filter(Boolean))], [catalogo]);

  const resultados = useMemo(() => {
    const termino = normalizar(texto.trim());
    return catalogo.filter((p) =>
      (categoria === 'TODAS' || p.categoria === categoria) &&
      (!termino || normalizar(`${p.nombre} ${p.descripcion || ''} ${p.categoria || ''}`).includes(termino))
    );
  }, [catalogo, texto, categoria]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12">
      <h1 className="text-3xl font-bold text-tinta sm:text-5xl">¿Qué estás <span className="text-lavanda-500">buscando</span>? 🔎</h1>
      <div className="relative mt-5 max-w-2xl">
        <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-tinta-300" />
        <input
          autoFocus
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Libretas, stickers, lapiceros…"
          className="campo rounded-full border-tinta py-3.5 pl-14 pr-12 text-base shadow-sticker-sm"
          aria-label="Buscar productos"
        />
        {texto && (
          <button onClick={() => setTexto('')} className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-tinta-50 text-tinta-500" aria-label="Borrar búsqueda">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {categorias.map((c) => (
          <button key={c} onClick={() => setCategoria(c)}
            className={`chip shrink-0 border py-1.5 capitalize transition ${categoria === c ? 'border-tinta bg-tinta text-white' : 'border-tinta-100 bg-white text-tinta-500 hover:border-tinta-300'}`}>
            {c === 'TODAS' ? '✨ Todas' : c.toLowerCase()}
          </button>
        ))}
      </div>

      <p className="mt-5 text-sm text-tinta-300">{cargando ? 'Buscando…' : `${resultados.length} ${resultados.length === 1 ? 'resultado' : 'resultados'}`}</p>
      <div className="mt-3">
        {cargando ? <EsqueletoProductos /> : resultados.length === 0 ? (
          <div className="rounded-4xl border-2 border-dashed border-tinta-100 bg-white p-10 text-center">
            <p className="text-5xl">🫧</p>
            <p className="mt-3 font-display text-lg font-semibold text-tinta">No encontramos “{texto}”</p>
            <p className="text-sm text-tinta-300">Revisa la ortografía o explora nuestras categorías.</p>
            <Link to="/categorias" className="btn-primario mt-5">Ver categorías</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {resultados.map((p, i) => <TarjetaProducto key={p.id} producto={p} indice={i} />)}
          </div>
        )}
      </div>
    </div>
  );
}

// Visitantes en vivo: mapa interactivo de la tienda con las personas que la están mirando ahora mismo.
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { Smartphone, Laptop, Tablet, Search, ShoppingCart, Home, LayoutGrid, Eye, Radio, Store, Handshake } from 'lucide-react';

const VIVA_MS = 90_000;
const LIMPIAR_MS = 30 * 60_000;

const fechaMs = (v) => (v?.toMillis ? v.toMillis() : v?.seconds ? v.seconds * 1000 : 0);
const FUENTES = { instagram: '📸 Instagram', tiktok: '🎵 TikTok', whatsapp: '💬 WhatsApp', facebook: '📘 Facebook', directo: '🔗 Directo', otros: '🌍 Otros' };
const COLORES = ['#9B7BFF', '#FF7FAE', '#5BC8A8', '#FFB36B', '#6BB8FF', '#E9C200'];
const VISTAS_PANEL = {
  catalogo: '📦 Catálogo mayorista', pedidos: '🚚 Sus pedidos', terminos: '📄 Términos',
  resumen: '📊 Su resumen', tienda: '🛍️ Su tienda', billetera: '💰 Billetera', banco: '🏦 Datos bancarios',
};
const SECCIONES_SOCIO = ['mayorista', 'dropshipping'];
const colorDe = (id) => COLORES[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORES.length];

const IconoDisp = ({ tipo, className = 'h-3.5 w-3.5' }) => {
  const I = tipo === 'movil' ? Smartphone : tipo === 'tablet' ? Tablet : Laptop;
  return <I className={className} />;
};

function useAhora(ms = 5000) {
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return ahora;
}

export default function EnVivo({ inventario = [] }) {
  const ahora = useAhora();
  const [docs, setDocs] = useState([]);
  const [zonaSel, setZonaSel] = useState(null);

  useEffect(() => onSnapshot(collection(db, 'presencia'), (s) => setDocs(s.docs.map((d) => ({ id: d.id, ...d.data() })))), []);

  // Limpia registros abandonados (pestañas que se cerraron sin avisar)
  useEffect(() => {
    docs.filter((d) => fechaMs(d.ultimaActividad) && Date.now() - fechaMs(d.ultimaActividad) > LIMPIAR_MS)
      .forEach((d) => deleteDoc(doc(db, 'presencia', d.id)).catch(() => {}));
  }, [docs]);

  const porId = useMemo(() => new Map(inventario.map((p) => [p.id, p])), [inventario]);

  const vivos = useMemo(() => docs
    .filter((d) => ahora - (fechaMs(d.ultimaActividad) || ahora) < VIVA_MS)
    .map((d) => {
      const prod = d.productoId ? porId.get(d.productoId) : null;
      return {
        ...d,
        productoNombre: d.productoNombre || prod?.nombre || (d.productoId ? 'Producto' : ''),
        categoriaProducto: prod?.categoria || '',
      };
    }), [docs, ahora, porId]);

  // Zonas del mapa: cada visitante queda en un solo lugar
  const zonas = useMemo(() => {
    const z = { inicio: [], categorias: [], buscar: [], carrito: [], estantes: new Map(), mayoristas: [], dropshippers: [], trabaja: [], tiendas: new Map() };
    vivos.forEach((v) => {
      if (SECCIONES_SOCIO.includes(v.seccion)) return (v.seccion === 'mayorista' ? z.mayoristas : z.dropshippers).push(v);
      if (v.seccion === 'trabaja') return z.trabaja.push(v);
      if (v.seccion === 'tiendaDrop') {
        const clave = `T:${v.tiendaSlug || 'tienda'}`;
        if (!z.tiendas.has(clave)) z.tiendas.set(clave, { nombre: v.tiendaNombre || v.tiendaSlug || 'Tienda', visitantes: [] });
        return z.tiendas.get(clave).visitantes.push(v);
      }
      if (v.carrito) return z.carrito.push(v);
      if (v.seccion === 'categoria' || v.seccion === 'producto') {
        const nombre = (v.seccion === 'categoria' ? v.categoria : v.categoriaProducto) || 'Otros productos';
        const clave = nombre.toUpperCase();
        if (!z.estantes.has(clave)) z.estantes.set(clave, { nombre, visitantes: [] });
        return z.estantes.get(clave).visitantes.push(v);
      }
      if (v.seccion === 'categorias') return z.categorias.push(v);
      if (v.seccion === 'buscar') return z.buscar.push(v);
      return z.inicio.push(v);
    });
    return z;
  }, [vivos]);

  const productosVistos = useMemo(() => {
    const m = new Map();
    vivos.filter((v) => v.productoId && (v.seccion === 'producto' || v.productoNombre)).forEach((v) => {
      const e = m.get(v.productoId) || { id: v.productoId, nombre: v.productoNombre, img: porId.get(v.productoId)?.img || porId.get(v.productoId)?.imagen, n: 0 };
      e.n += 1; m.set(v.productoId, e);
    });
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [vivos, porId]);

  const dispositivos = vivos.reduce((a, v) => ({ ...a, [v.dispositivo || 'computador']: (a[v.dispositivo || 'computador'] || 0) + 1 }), {});

  const estantes = [...zonas.estantes.values()].sort((a, b) => b.visitantes.length - a.visitantes.length);
  const tiendas = [...zonas.tiendas.entries()].sort((a, b) => b[1].visitantes.length - a[1].visitantes.length);
  const ZONAS_FIJAS = { inicio: 'Inicio', categorias: 'Categorías', buscar: 'Buscador', carrito: 'Carrito', mayoristas: 'Panel de mayoristas', dropshippers: 'Panel de dropshippers', trabaja: 'Trabaja con nosotros (quieren unirse)' };
  const listaZona = zonaSel === null ? vivos
    : ZONAS_FIJAS[zonaSel] ? zonas[zonaSel]
      : zonaSel.startsWith('T:') ? zonas.tiendas.get(zonaSel)?.visitantes || []
        : zonas.estantes.get(zonaSel)?.visitantes || [];
  const nombreZona = ZONAS_FIJAS[zonaSel] || zonas.tiendas.get(zonaSel)?.nombre || zonas.estantes.get(zonaSel)?.nombre;
  const socios = vivos.filter((v) => v.socioTipo);
  const nSocio = (t) => socios.filter((v) => v.socioTipo === t).length;

  return (
    <div className="space-y-3 animate-fadeIn">
      {/* Contador principal */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-lavanda-100 bg-gradient-to-r from-lavanda-50 to-chicle-50 p-3">
        <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white text-red-500 shadow-sm">
          <Radio className="h-6 w-6" />
          {vivos.length > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 animate-ping rounded-full bg-red-400" />}
        </span>
        <div className="flex-1">
          <p className="text-3xl font-extrabold leading-none text-tinta">{vivos.length}</p>
          <p className="text-xs font-bold text-tinta-500">{vivos.length === 1 ? 'persona mirando la tienda ahora' : 'personas mirando la tienda ahora'}</p>
          {socios.length > 0 && <p className="mt-1 text-[11px] font-extrabold text-lavanda-600">{[nSocio('mayorista') && `📦 ${nSocio('mayorista')} mayorista${nSocio('mayorista') > 1 ? 's' : ''}`, nSocio('dropshipper') && `🚀 ${nSocio('dropshipper')} dropshipper${nSocio('dropshipper') > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</p>}
        </div>
        <div className="flex gap-1.5 text-[11px] font-bold text-tinta-500">
          {[['movil', 'Celular'], ['computador', 'PC'], ['tablet', 'Tablet']].map(([t, n]) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1 shadow-sm"><IconoDisp tipo={t} /> {dispositivos[t] || 0} <span className="hidden sm:inline">{n}</span></span>
          ))}
        </div>
      </div>

      {/* Mapa de la tienda */}
      <div className="rounded-2xl border-2 border-tinta/10 bg-papel p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-lavanda-600">🗺️ Mapa de la tienda en vivo</h3>
          {zonaSel !== null && <button onClick={() => setZonaSel(null)} className="text-[11px] font-bold text-lavanda-600 hover:underline">Ver todos</button>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Zona id="inicio" titulo="Entrada · Inicio" icono={Home} tono="bg-lavanda-100" visitantes={zonas.inicio} sel={zonaSel} onSel={setZonaSel} />
          <Zona id="categorias" titulo="Pasillo de categorías" icono={LayoutGrid} tono="bg-cielo-100" visitantes={zonas.categorias} sel={zonaSel} onSel={setZonaSel} />
          <Zona id="buscar" titulo="Buscador" icono={Search} tono="bg-limon-200/60" visitantes={zonas.buscar} sel={zonaSel} onSel={setZonaSel} />
          <Zona id="carrito" titulo="Caja · Carrito abierto" icono={ShoppingCart} tono="bg-menta-100" visitantes={zonas.carrito} sel={zonaSel} onSel={setZonaSel} />
        </div>
        <p className="mb-1.5 mt-3 text-[11px] font-extrabold uppercase tracking-wider text-tinta-300">Estantes (categorías y productos)</p>
        {estantes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-tinta-100 py-4 text-center text-xs text-tinta-300">Nadie está mirando una categoría o producto en este momento.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {estantes.map((e) => (
              <Zona key={e.nombre} id={e.nombre.toUpperCase()} titulo={e.nombre} icono={Eye} tono="bg-chicle-100" visitantes={e.visitantes} sel={zonaSel} onSel={setZonaSel} conProductos />
            ))}
          </div>
        )}
      </div>

      {/* Socios: paneles de mayoristas y dropshippers, y las tiendas de los dropshippers */}
      <div className="rounded-2xl border-2 border-tinta/10 bg-papel p-3">
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-lavanda-600">🤝 Socios en vivo</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Zona id="mayoristas" titulo="Mayoristas" icono={Handshake} tono="bg-durazno-100" visitantes={zonas.mayoristas} sel={zonaSel} onSel={setZonaSel} conDetalle />
          <Zona id="dropshippers" titulo="Dropshippers" icono={Handshake} tono="bg-menta-100" visitantes={zonas.dropshippers} sel={zonaSel} onSel={setZonaSel} conDetalle />
          <Zona id="trabaja" titulo="Quieren unirse" icono={Eye} tono="bg-lavanda-100" visitantes={zonas.trabaja} sel={zonaSel} onSel={setZonaSel} />
        </div>
        <p className="mb-1.5 mt-3 text-[11px] font-extrabold uppercase tracking-wider text-tinta-300">Tiendas de dropshippers (sus clientes)</p>
        {tiendas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-tinta-100 py-4 text-center text-xs text-tinta-300">Nadie está en la tienda de un dropshipper en este momento.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {tiendas.map(([clave, t]) => (
              <Zona key={clave} id={clave} titulo={t.nombre} icono={Store} tono="bg-chicle-100" visitantes={t.visitantes} sel={zonaSel} onSel={setZonaSel} conProductos />
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Visitantes */}
        <div className="rounded-2xl border border-tinta-50 bg-white p-3">
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-lavanda-600">👀 {zonaSel === null ? 'Quién está en la tienda' : `En: ${nombreZona || ''}`}</h3>
          {listaZona.length === 0 ? <p className="py-3 text-center text-xs text-tinta-300">Sin visitantes aquí ahora.</p> : (
            <ul className="space-y-1.5">
              {listaZona.map((v, i) => (
                <li key={v.id} className="flex items-center gap-2 rounded-xl bg-papel px-2.5 py-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[10px] font-extrabold text-white" style={{ background: colorDe(v.id) }}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    {v.socioTipo && <p className="truncate text-[11px] font-extrabold text-lavanda-600">{v.socioTipo === 'mayorista' ? '📦 Mayorista' : '🚀 Dropshipper'} · {v.socioNombre || 'Sin nombre'}</p>}
                    <p className="truncate text-xs font-bold text-tinta">{describir(v)}</p>
                    <p className="flex items-center gap-1 truncate text-[11px] text-tinta-500"><IconoDisp tipo={v.dispositivo} className="h-3 w-3" /> {v.dispositivo === 'movil' ? 'Celular' : v.dispositivo === 'tablet' ? 'Tablet' : 'Computador'} · {FUENTES[v.fuente] || FUENTES.otros}{v.articulosCarrito ? ` · 🛍️ ${v.articulosCarrito} en carrito` : ''}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-menta-600">● {Math.max(0, Math.round((ahora - fechaMs(v.ultimaActividad)) / 1000))}s</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Productos vistos ahora */}
        <div className="rounded-2xl border border-tinta-50 bg-white p-3">
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-lavanda-600">✨ Productos que están mirando</h3>
          {productosVistos.length === 0 ? <p className="py-3 text-center text-xs text-tinta-300">Nadie está en el detalle de un producto ahora.</p> : (
            <ul className="space-y-1.5">
              {productosVistos.map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-xl bg-papel px-2.5 py-2">
                  {p.img ? <img src={p.img} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-lavanda-100">🎁</span>}
                  <p className="min-w-0 flex-1 truncate text-xs font-bold text-tinta">{p.nombre}</p>
                  <span className="shrink-0 rounded-full bg-chicle-100 px-2 py-0.5 text-[11px] font-extrabold text-chicle-600">{p.n} 👀</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="text-center text-[10px] text-tinta-300">Se actualiza solo. Una persona cuenta como “en vivo” si tuvo la tienda abierta y visible en el último minuto y medio. Incluye a los mayoristas y dropshippers en sus paneles y a los clientes de las tiendas de dropshippers. No incluye el panel de administración.</p>
    </div>
  );
}

function describir(v) {
  if (SECCIONES_SOCIO.includes(v.seccion)) {
    const vista = VISTAS_PANEL[v.panelVista] || (v.seccion === 'mayorista' ? 'Panel de mayorista' : 'Panel de dropshipper');
    return v.productoNombre ? `${vista} · Mirando: ${v.productoNombre}` : `En ${vista}`;
  }
  if (v.seccion === 'trabaja') return 'Leyendo “Trabaja con nosotros”';
  if (v.seccion === 'tiendaDrop') {
    const t = v.tiendaNombre || 'la tienda de un dropshipper';
    if (v.carrito) return `Revisando su carrito en ${t}`;
    return v.productoNombre ? `En ${t} · Mirando: ${v.productoNombre}` : `En ${t}`;
  }
  if (v.carrito) return `Revisando su carrito${v.productoNombre ? ` (venía de ${v.productoNombre})` : ''}`;
  if (v.seccion === 'producto') return `Mirando: ${v.productoNombre}`;
  if (v.seccion === 'categoria') return `En la categoría ${v.categoria}`;
  if (v.seccion === 'categorias') return 'Viendo todas las categorías';
  if (v.seccion === 'buscar') return 'Usando el buscador';
  return 'En la página de inicio';
}

function Zona({ id, titulo, icono: Icono, tono, visitantes, sel, onSel, conProductos = false, conDetalle = false }) {
  const activa = sel === id;
  const productos = conProductos ? [...new Set(visitantes.filter((v) => v.productoNombre).map((v) => v.productoNombre))] : [];
  return (
    <button onClick={() => onSel(activa ? null : id)}
      className={`relative min-h-[92px] overflow-hidden rounded-2xl border-2 p-2.5 text-left transition ${tono} ${activa ? 'border-lavanda-500 ring-2 ring-lavanda-200' : visitantes.length ? 'border-tinta/15 hover:border-lavanda-300' : 'border-transparent opacity-70 hover:opacity-100'}`}>
      <div className="flex items-center gap-1.5">
        <Icono className="h-3.5 w-3.5 shrink-0 text-tinta-500" />
        <p className="min-w-0 flex-1 truncate text-[11px] font-extrabold uppercase text-tinta-700">{titulo}</p>
        <span className={`rounded-full px-1.5 text-[11px] font-extrabold ${visitantes.length ? 'bg-white text-tinta' : 'text-tinta-300'}`}>{visitantes.length}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {visitantes.slice(0, 18).map((v) => (
          <span key={v.id} title={describir(v)} className="relative grid h-5 w-5 place-items-center rounded-full text-white shadow-sm animate-zoom-in" style={{ background: colorDe(v.id) }}>
            <IconoDisp tipo={v.dispositivo} className="h-2.5 w-2.5" />
            <span className="absolute inset-0 animate-ping rounded-full opacity-30" style={{ background: colorDe(v.id) }} />
          </span>
        ))}
        {visitantes.length > 18 && <span className="text-[10px] font-bold text-tinta-500">+{visitantes.length - 18}</span>}
      </div>
      {productos.length > 0 && <p className="mt-1.5 line-clamp-2 text-[10px] font-semibold text-tinta-500">👀 {productos.join(' · ')}</p>}
      {conDetalle && visitantes.slice(0, 4).map((v) => (
        <p key={v.id} className="mt-1 truncate text-[10px] font-semibold text-tinta-600"><strong>{(v.socioNombre || 'Socio').split(' ')[0]}</strong> · {describir(v).replace(/^En /, '')}</p>
      ))}
    </button>
  );
}

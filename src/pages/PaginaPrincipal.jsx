import {useState, useEffect, Suspense} from 'react';
import { lazyConReintento } from '../lib/actualizacion';
import { Link, useNavigate } from 'react-router-dom';
import BannerTrabaja from '../components/socios/BannerTrabaja';
import {
  Sparkles, ArrowRight, Truck, ShieldCheck, Gift, Radio, Scissors, Palette, Layers,
  Plus, Star, Rocket, MessageCircle, Target, Eye, Compass,
} from 'lucide-react';
import { obtenerCategorias, leerCache } from '../firebaseTienda';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../lib/cloudinary';
import { obtenerDestacados, obtenerCombos, formatearPrecio, aNumero, enlaceWhatsApp, REDES, TONOS, emojiCategoria } from '../lib/tienda';
import TarjetaProducto, { EsqueletoProductos } from '../components/tienda/TarjetaProducto';
import { useCart } from '../components/cartcontent/CartContext';
import { LOGO_URL } from '../components/ui/Logo';
import { CieloEstrellado, Planeta, Destello, Luna } from '../components/ui/Cosmos';

// El modal (y EmailJS) se descarga solo cuando el cliente lo abre
const ModalPedido = lazyConReintento(() => import('../components/ModalPedido'));

const BENEFICIOS = [
  { icono: Truck, titulo: 'Envíos a todo el país', texto: 'Empacado con amor', tono: 'bg-cielo-100 text-cielo-400' },
  { icono: ShieldCheck, titulo: 'Compra segura', texto: 'Pagos confiables', tono: 'bg-menta-100 text-menta-600' },
  { icono: Gift, titulo: 'Regalos sorpresa', texto: 'En cada pedido', tono: 'bg-chicle-100 text-chicle-600' },
  { icono: Radio, titulo: 'Juegos en vivo', texto: 'Transparentes', tono: 'bg-lavanda-100 text-lavanda-600' },
];

const SERVICIOS = [
  { icono: Scissors, titulo: 'Party & Cake Toppers', texto: 'Decoraciones 3D para tortas y fiestas.', tono: 'bg-chicle-100 text-chicle-600', rot: '-rotate-1' },
  { icono: Layers, titulo: 'Empaques a medida', texto: 'Cajitas y etiquetas personalizadas.', tono: 'bg-lavanda-100 text-lavanda-600', rot: 'rotate-1' },
  { icono: Palette, titulo: 'Diseños exclusivos', texto: 'Creamos el arte según tu temática.', tono: 'bg-limon-100 text-durazno-500', rot: '-rotate-1' },
];

const ESENCIA = [
  { icono: Target, titulo: 'Misión', texto: 'Crear experiencias únicas con sorpresas y juegos en vivo.', fondo: 'bg-limon-200', rot: '-rotate-2' },
  { icono: Eye, titulo: 'Visión', texto: 'Ser líderes en papelería y comercio kawaii.', fondo: 'bg-chicle-200', rot: 'rotate-1' },
  { icono: Compass, titulo: 'Objetivo', texto: 'Conectar con nuestra comunidad con calidad y cercanía.', fondo: 'bg-menta-200', rot: '-rotate-1' },
];

function TituloSeccion({ etiqueta, titulo, resaltado, accion }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 sm:mb-7">
      <div>
        <span className="chip border border-lavanda-200 bg-lavanda-50 text-lavanda-600"><Sparkles className="h-3 w-3" />{etiqueta}</span>
        <h2 className="mt-2 text-2xl font-bold leading-tight text-tinta sm:text-3xl">
          {titulo} <span className="relative whitespace-nowrap text-lavanda-500">
            {resaltado}
            <svg className="absolute -bottom-1.5 left-0 h-2.5 w-full text-limon-300" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M1 7 Q 25 1 50 6 T 99 4" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" /></svg>
          </span>
        </h2>
      </div>
      {accion}
    </div>
  );
}

function Portada({ categorias, onBingo }) {
  const fotos = categorias.filter((c) => c.image).slice(0, 3);
  // Posición de cada "planeta-categoría" sobre la órbita exterior
  const posiciones = ['left-1/2 top-0 -translate-x-1/2 -translate-y-1/2', 'left-[6%] bottom-[14%] -translate-x-1/2 translate-y-1/2', 'right-[6%] bottom-[14%] translate-x-1/2 translate-y-1/2'];
  return (
    <section className="bg-galaxia relative overflow-hidden text-white">
      <CieloEstrellado />
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-lavanda-400/30 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-10 bottom-0 h-72 w-72 rounded-full bg-chicle-400/20 blur-3xl" aria-hidden="true" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-4 px-4 pb-20 pt-6 sm:px-6 sm:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pb-28 lg:pt-14">
        {/* Texto */}
        <div className="order-2 text-center animate-fade-up lg:order-1 lg:text-left">
          <span className="chip -rotate-2 border-2 border-white/20 bg-white/10 px-3 py-1 text-xs text-lavanda-100 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-limon-300" /> Bienvenid@ a nuestra galaxia
          </span>
          <h1 className="mt-4 font-display font-bold leading-[0.95] tracking-tight">
            <span className="block text-[3.2rem] sm:text-7xl lg:text-8xl">Cosmos</span>
            <span className="texto-degradado-claro block animate-gradient text-[3.6rem] sm:text-8xl lg:text-[7.5rem]">Cute</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg font-semibold text-lavanda-100 sm:text-2xl lg:mx-0">
            Papelería que te hace sonreír, traída de otra galaxia <span className="inline-block animate-wiggle">🪐</span>
          </p>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base lg:mx-0">
            Libretas, stickers, accesorios y detallitos cute para tu día a día. Además, juegos en vivo y regalos sorpresa en cada pedido. 💜
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Link to="/categorias" className="btn bg-white px-6 py-3.5 text-base text-lavanda-600 shadow-aura hover:-translate-y-0.5">
              Explorar el universo <ArrowRight className="h-4 w-4" />
            </Link>
            <button onClick={onBingo} className="btn border-2 border-white/30 bg-white/10 px-6 py-3.5 text-base text-white backdrop-blur hover:bg-white/20">
              <Rocket className="h-4 w-4 text-limon-300" /> Bingo galáctico
            </button>
          </div>
          <div className="mt-8 flex items-center justify-center gap-4 lg:justify-start">
            <div className="flex -space-x-2">
              {['bg-chicle-300', 'bg-lavanda-300', 'bg-menta-300', 'bg-limon-300'].map((c, i) => (
                <span key={c} className={`grid h-9 w-9 place-items-center rounded-full border-2 border-noche ${c} text-sm`}>{['🌸', '⭐', '🪐', '🎀'][i]}</span>
              ))}
            </div>
            <div className="text-left text-sm leading-tight">
              <div className="flex text-limon-300">{Array.from({ length: 5 }, (_, i) => <Star key={i} className="h-4 w-4 fill-current" />)}</div>
              <span className="font-semibold text-white/75">Clientas felices en todo el país</span>
            </div>
          </div>
        </div>

        {/* Sistema solar: el logo en el centro y las categorías en órbita */}
        <div className="order-1 mx-auto w-full max-w-[230px] sm:max-w-[380px] lg:order-2 lg:max-w-[460px]">
          <div className="relative aspect-square">
            {/* Órbita exterior con las categorías */}
            <div className="absolute inset-[6%] rounded-full border-2 border-dashed border-lavanda-300/40" aria-hidden="true" />
            <div className="absolute inset-[6%] animate-[orbita_40s_linear_infinite]">
              {[0, 1, 2].map((i) => {
                const foto = fotos[i];
                return (
                  <Link key={i} to={foto ? `/categoria/${encodeURIComponent(foto.nombre)}` : '/categorias'} className={`absolute ${posiciones[i]}`} aria-label={foto?.nombre || 'Categorías'}>
                    <span className="block animate-[orbita_40s_linear_infinite_reverse]">
                      <span className="block h-16 w-16 overflow-hidden rounded-full border-[3px] border-white bg-lavanda-200 shadow-aura transition hover:scale-110 sm:h-20 sm:w-20">
                        <img src={optimizarImg(foto?.image || IMAGEN_POR_DEFECTO, 200)} alt={foto?.nombre || ''} className="h-full w-full object-cover" decoding="async" />
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
            {/* Órbita interior con un planetita y una estrella */}
            <div className="absolute inset-[22%] rounded-full border border-lavanda-200/30" aria-hidden="true" />
            <div className="absolute inset-[22%] animate-orbita-rapida [animation-direction:reverse]" aria-hidden="true">
              <Planeta className="absolute -top-5 left-1/2 h-11 w-11 -translate-x-1/2 sm:h-14 sm:w-14" color="#FFB386" anillo="#FFE066" />
              <Destello className="absolute -bottom-2 left-[20%] h-5 w-5" color="#FFE066" />
            </div>
            {/* Logo protagonista */}
            <div className="absolute inset-[30%] grid place-items-center">
              <div className="relative grid h-full w-full place-items-center rounded-full border-4 border-white bg-white shadow-aura animate-float">
                <img src={optimizarImg(LOGO_URL, 400)} alt="Cosmos Cute" className="h-[88%] w-[88%] rounded-full object-contain" fetchpriority="high" decoding="async" />
              </div>
            </div>
            <Luna className="absolute right-[4%] top-[6%] h-10 w-10 animate-flotar sm:h-12 sm:w-12" />
          </div>
        </div>
      </div>

      {/* Borde inferior ondulado hacia el papel */}
      <svg className="absolute -bottom-px left-0 h-10 w-full text-papel sm:h-14" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 40 C 240 90 480 0 720 36 C 960 72 1200 10 1440 44 L1440 80 L0 80 Z" fill="currentColor" />
      </svg>
    </section>
  );
}

function Beneficios() {
  return (
    <section className="mx-auto -mt-4 max-w-7xl px-4 sm:px-6">
      <div className="grid grid-cols-2 gap-3 rounded-3xl border-2 border-tinta bg-white p-3 shadow-sticker sm:p-4 lg:grid-cols-4">
        {BENEFICIOS.map((b) => (
          <div key={b.titulo} className="flex items-center gap-3 rounded-2xl p-2">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${b.tono}`}><b.icono className="h-5 w-5" /></span>
            <div className="min-w-0 leading-tight">
              <p className="font-display text-sm font-semibold text-tinta">{b.titulo}</p>
              <p className="text-xs text-tinta-300">{b.texto}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Categorias({ categorias, cargando }) {
  const navigate = useNavigate();
  return (
    <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
      <TituloSeccion
        etiqueta="Catálogo"
        titulo="Explora por"
        resaltado="categorías"
        accion={<Link to="/categorias" className="btn-fantasma hidden shrink-0 sm:inline-flex">Ver todas <ArrowRight className="h-4 w-4" /></Link>}
      />
      <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-6">
        {cargando
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="esqueleto aspect-[3/4] w-32 shrink-0 sm:w-auto" />)
          : categorias.slice(0, 11).map((cat, i) => {
              const tono = TONOS[i % TONOS.length];
              return (
                <button
                  key={cat.id}
                  onClick={() => navigate(`/categoria/${encodeURIComponent(cat.nombre)}`)}
                  className={`group relative w-32 shrink-0 snap-start rounded-3xl border-2 border-tinta ${tono.fondo} p-2 text-left shadow-sticker-sm transition-all duration-300 hover:-translate-y-1 hover:-rotate-1 hover:shadow-sticker sm:w-auto animate-fade-up`}
                  style={{ animationDelay: `${i * 50}ms` }}
                >
                  <div className="aspect-square overflow-hidden rounded-2xl border-2 border-white bg-white">
                    <img src={optimizarImg(cat.image || IMAGEN_POR_DEFECTO, 300)} alt={cat.nombre} loading={i < 4 ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
                  </div>
                  <div className="px-1 pb-0.5 pt-2">
                    <p className="truncate font-display text-[13px] font-semibold capitalize text-tinta">{emojiCategoria(cat.nombre)} {cat.nombre.toLowerCase()}</p>
                    <p className={`text-[11px] font-bold ${tono.texto}`}>Ver productos →</p>
                  </div>
                </button>
              );
            })}
        {!cargando && (
          <Link to="/categorias" className="grid w-32 shrink-0 snap-start place-items-center rounded-3xl border-2 border-dashed border-tinta-300 bg-white p-3 text-center transition hover:-translate-y-1 hover:border-lavanda-400 sm:w-auto">
            <div>
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-papel-200 text-2xl">🗂️</span>
              <p className="mt-2 font-display text-sm font-semibold text-tinta">Ver todas</p>
              <p className="text-[11px] text-tinta-300">{categorias.length} categorías</p>
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}

function Combos({ combos }) {
  const { addToCart } = useCart();
  if (!combos.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
      <TituloSeccion etiqueta="Ahorra más" titulo="Combos" resaltado="irresistibles" />
      <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {combos.map((c, i) => (
          <article key={c.id} className="relative flex w-[82%] shrink-0 snap-start flex-col overflow-hidden rounded-4xl border-2 border-tinta bg-white shadow-sticker sm:w-auto animate-fade-up" style={{ animationDelay: `${i * 70}ms` }}>
            <div className="relative aspect-[16/10] overflow-hidden bg-lavanda-100">
              <img src={optimizarImg(c.imagen || IMAGEN_POR_DEFECTO, 640)} alt={c.titulo} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              {aNumero(c.ahorro) > 0 && (
                <span className="absolute right-3 top-3 rotate-6 rounded-2xl border-2 border-tinta bg-limon-300 px-3 py-1.5 text-center font-display text-xs font-bold leading-tight text-tinta shadow-sticker-sm">
                  Ahorras<br /><span className="text-base">{aNumero(c.ahorro)}%</span>
                </span>
              )}
            </div>
            <div className="flex flex-1 flex-col p-4">
              <h3 className="font-display text-lg font-semibold text-tinta">{c.titulo}</h3>
              {c.incluidos.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {c.incluidos.slice(0, 6).map((p, j) => <li key={j} className="chip bg-papel-100 text-tinta-500">✓ {p}</li>)}
                  {c.incluidos.length > 6 && <li className="chip bg-papel-100 text-tinta-300">+{c.incluidos.length - 6} más</li>}
                </ul>
              )}
              <div className="mt-auto flex items-center justify-between pt-4">
                <span className="font-display text-2xl font-bold text-tinta">{formatearPrecio(c.precio)}</span>
                <button onClick={() => addToCart({ id: `combo-${c.id}`, nombre: c.titulo, precio: aNumero(c.precio), img: c.imagen, descripcion: c.incluidos.join(', ') })} className="btn-primario">
                  <Plus className="h-4 w-4" /> Agregar
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Destacados({ productos, cargando }) {
  if (!cargando && !productos.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
      <TituloSeccion
        etiqueta="Lo más lindo"
        titulo="Favoritos de la"
        resaltado="semana"
        accion={<Link to="/buscar" className="btn-fantasma hidden shrink-0 sm:inline-flex">Ver todo <ArrowRight className="h-4 w-4" /></Link>}
      />
      {cargando ? <EsqueletoProductos cantidad={8} /> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {productos.slice(0, 8).map((p, i) => <TarjetaProducto key={p.id} producto={p} indice={i} />)}
        </div>
      )}
      <div className="mt-6 text-center sm:hidden">
        <Link to="/buscar" className="btn-secundario">Ver todos los productos <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </section>
  );
}

function BannerBingo({ onBingo }) {
  return (
    <section id="bingo-galactico" className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-16 sm:px-6">
      <div className="bg-galaxia relative overflow-hidden rounded-5xl border-2 border-tinta p-6 text-white shadow-sticker-lavanda sm:p-10 lg:p-12">
        <div className="bg-puntos absolute inset-0 opacity-30 [filter:invert(1)]" aria-hidden="true" />
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-lavanda-500/40 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-20 left-10 h-64 w-64 rounded-full bg-chicle-500/30 blur-3xl" aria-hidden="true" />
        {['left-[8%] top-6', 'right-[30%] top-10', 'right-[8%] bottom-8', 'left-[45%] bottom-6'].map((p, i) => (
          <Star key={i} className={`absolute ${p} h-4 w-4 fill-limon-300 text-limon-300 animate-pulse`} style={{ animationDelay: `${i * 400}ms` }} aria-hidden="true" />
        ))}
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <span className="chip bg-white/10 text-limon-200 ring-1 ring-white/20"><Radio className="h-3 w-3" /> En vivo</span>
            <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-5xl">Bingo <span className="text-lavanda-300">galáctico</span> 🪐</h2>
            <p className="mt-3 max-w-lg text-white/75">Compra tu partida, juega en vivo con nosotras y gana premios al instante. ¡Cada cartón trae una sorpresa!</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button onClick={onBingo} className="btn bg-lavanda-400 px-6 py-3.5 text-base text-white shadow-brillo hover:bg-lavanda-500">
                <Rocket className="h-4 w-4" /> Comprar partida
              </button>
              <a href={enlaceWhatsApp('¡Hola! Quiero saber cuándo es el próximo Bingo Galáctico 🪐')} target="_blank" rel="noopener noreferrer" className="btn bg-white/10 px-5 py-3.5 text-white ring-1 ring-white/25 hover:bg-white/20">
                ¿Cuándo jugamos?
              </a>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rotate-[-3deg] rounded-3xl bg-white p-5 text-center text-tinta shadow-flotante">
              <p className="font-display text-xs font-semibold uppercase tracking-wider text-tinta-300">1 partida</p>
              <p className="mt-1 font-display text-3xl font-bold">$68.000</p>
            </div>
            <div className="rotate-[3deg] rounded-3xl border-2 border-limon-300 bg-limon-300 p-5 text-center text-tinta shadow-flotante">
              <p className="font-display text-xs font-semibold uppercase tracking-wider text-tinta-500">2 o más</p>
              <p className="mt-1 font-display text-3xl font-bold">$65.000</p>
              <p className="text-[11px] font-bold">c/u 🎉</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function PapeleriaCreativa() {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
      <div className="bg-renglones relative overflow-hidden rounded-5xl border-2 border-tinta p-6 shadow-sticker sm:p-10">
        <span className="absolute bottom-0 left-8 top-0 hidden w-0.5 bg-chicle-200 sm:block" aria-hidden="true" />
        <div className="relative sm:pl-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <TituloSeccion etiqueta="Servicio exclusivo" titulo="Papelería creativa" resaltado="a tu medida" />
            <a href={enlaceWhatsApp('¡Hola! Me interesa cotizar un diseño de papelería creativa ✨')} target="_blank" rel="noopener noreferrer" className="btn-primario mb-6 shrink-0 self-start sm:self-auto">
              <MessageCircle className="h-4 w-4" /> Cotizar por WhatsApp
            </a>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {SERVICIOS.map((s) => (
              <div key={s.titulo} className={`rounded-3xl border border-tinta-100 bg-white p-5 shadow-papel transition hover:rotate-0 hover:-translate-y-1 ${s.rot}`}>
                <span className={`grid h-12 w-12 place-items-center rounded-2xl ${s.tono}`}><s.icono className="h-6 w-6" /></span>
                <h3 className="mt-3 font-display text-lg font-semibold text-tinta">{s.titulo}</h3>
                <p className="mt-1 text-sm text-tinta-500">{s.texto}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 rounded-3xl bg-white/80 p-4 sm:p-5">
            <p className="text-center font-display text-sm font-semibold text-tinta-500">🌸 ¿Cómo pedir tu diseño personalizado? 🌸</p>
            <ol className="mt-4 grid grid-cols-3 gap-2 text-center">
              {['Elige tu idea', 'Te cotizamos', '¡Lo recibes!'].map((paso, i) => (
                <li key={paso} className="flex flex-col items-center gap-2">
                  <span className={`grid h-10 w-10 place-items-center rounded-full border-2 border-tinta font-display text-base font-bold text-tinta shadow-sticker-sm ${['bg-chicle-200', 'bg-lavanda-200', 'bg-menta-200'][i]}`}>{i + 1}</span>
                  <span className="text-xs font-bold text-tinta sm:text-sm">{paso}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

function Esencia() {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
      <TituloSeccion etiqueta="Sobre nosotras" titulo="Nuestra esencia y" resaltado="comunidad" />
      <div className="grid gap-5 sm:grid-cols-3">
        {ESENCIA.map((e) => (
          <div key={e.titulo} className={`relative ${e.fondo} ${e.rot} rounded-md p-6 pt-8 shadow-papel transition hover:rotate-0`}>
            <span className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-2 border-tinta bg-chicle-400 shadow-sticker-sm" aria-hidden="true" />
            <e.icono className="h-6 w-6 text-tinta" />
            <h3 className="mt-2 font-display text-xl font-semibold text-tinta">{e.titulo}</h3>
            <p className="mt-1 text-sm leading-relaxed text-tinta-700">{e.texto}</p>
          </div>
        ))}
      </div>
      <div className="mt-10 rounded-4xl border-2 border-dashed border-chicle-200 bg-white p-6 text-center">
        <p className="font-display text-lg font-semibold text-tinta">¡Síguenos y entérate de todo primero! 💌</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
          {REDES.map((r, i) => (
            <a key={r.nombre} href={r.href} target={r.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer"
              className={`btn border-2 border-tinta ${TONOS[i].fondo} text-tinta shadow-sticker-sm hover:-translate-y-0.5 hover:shadow-sticker`}>
              <span>{r.emoji}</span> {r.nombre}
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function PaginaPrincipal() {
  const [modalBingo, setModalBingo] = useState(false);
  // Si los datos ya se cargaron en esta sesión se pintan al instante
  const [cats, setCats] = useState(() => leerCache('categorias') || []);
  const [cargandoCats, setCargandoCats] = useState(() => !leerCache('categorias'));
  const [destacados, setDestacados] = useState(() => leerCache('destacados') || []);
  const [cargandoDestacados, setCargandoDestacados] = useState(() => !leerCache('destacados'));
  const [combos, setCombos] = useState(() => leerCache('combos') || []);

  useEffect(() => {
    let activo = true;
    obtenerCategorias()
      .then((lista) => { if (activo) setCats(lista); })
      .catch((error) => console.error('Error cargando categorías:', error))
      .finally(() => { if (activo) setCargandoCats(false); });
    obtenerDestacados()
      .then((lista) => { if (activo) setDestacados(lista); })
      .catch((error) => console.error('Error cargando destacados:', error))
      .finally(() => { if (activo) setCargandoDestacados(false); });
    obtenerCombos()
      .then((lista) => { if (activo) setCombos(lista); })
      .catch((error) => console.error('Error cargando combos:', error));
    return () => { activo = false; };
  }, []);

  const abrirBingo = () => setModalBingo(true);

  return (
    <div className="pb-6">
      <Portada categorias={cats} onBingo={() => document.getElementById('bingo-galactico')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
      <Beneficios />
      <Categorias categorias={cats} cargando={cargandoCats} />
      <Combos combos={combos} />
      <Destacados productos={destacados} cargando={cargandoDestacados} />
      <BannerTrabaja />
      <BannerBingo onBingo={abrirBingo} />
      <PapeleriaCreativa />
      <Esencia />

      {modalBingo && (
        <Suspense fallback={null}>
          <ModalPedido isOpen={modalBingo} onClose={() => setModalBingo(false)} />
        </Suspense>
      )}
    </div>
  );
}

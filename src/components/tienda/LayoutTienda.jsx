import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Home, LayoutGrid, Search, ShoppingBag, MessageCircle, Sparkles, Heart } from 'lucide-react';
import Logo from '../ui/Logo';
import { useCart } from '../cartcontent/CartContext';
import { REDES, enlaceWhatsApp } from '../../lib/tienda';

const CartDrawer = lazy(() => import('../cartcontent/CartDrawer'));

const ENLACES = [
  { to: '/', texto: 'Inicio', end: true },
  { to: '/categorias', texto: 'Categorías' },
  { to: '/categoria/PROMOCIONES', texto: 'Promociones' },
  { to: '/categoria/COMBOS', texto: 'Combos' },
];

/* Barra de anuncios que se desplaza */
function Cinta() {
  const mensajes = ['✏️ Papelería cute para todos los días', '🚚 Envíos a todo el país', '🎁 Regalitos sorpresa en tus pedidos', '🎮 Bingo galáctico en vivo', '💖 Compra 100% segura'];
  const lista = [...mensajes, ...mensajes];
  return (
    <div className="overflow-hidden bg-tinta text-white">
      <div className="flex w-max animate-marquee gap-10 py-1.5 font-display text-[12px] font-medium tracking-wide">
        {lista.map((m, i) => <span key={i} className="whitespace-nowrap opacity-90">{m}</span>)}
      </div>
    </div>
  );
}

function BotonCarrito({ className = '' }) {
  const { totalItems, setIsCartOpen, pulsoCarrito } = useCart();
  return (
    <button
      onClick={() => setIsCartOpen(true)}
      aria-label={`Abrir carrito (${totalItems} productos)`}
      className={`relative grid h-11 w-11 place-items-center rounded-2xl border-2 border-tinta bg-chicle-100 text-tinta shadow-sticker-sm transition hover:-translate-y-0.5 hover:shadow-sticker active:translate-y-0 ${className}`}
    >
      <ShoppingBag className="h-5 w-5" />
      {totalItems > 0 && (
        <span key={pulsoCarrito} className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-chicle-500 px-1 text-[11px] font-black text-white animate-pop">
          {totalItems}
        </span>
      )}
    </button>
  );
}

function Encabezado() {
  const navigate = useNavigate();
  const location = useLocation();
  const [texto, setTexto] = useState('');
  const [scroll, setScroll] = useState(false);

  useEffect(() => {
    const alScroll = () => setScroll(window.scrollY > 8);
    alScroll();
    window.addEventListener('scroll', alScroll, { passive: true });
    return () => window.removeEventListener('scroll', alScroll);
  }, []);

  useEffect(() => {
    if (location.pathname !== '/buscar') setTexto('');
  }, [location.pathname]);

  const buscar = (e) => {
    e.preventDefault();
    navigate(`/buscar?q=${encodeURIComponent(texto.trim())}`);
  };

  return (
    <header className={`sticky top-0 z-40 transition-all duration-300 ${scroll ? 'bg-papel/85 shadow-papel backdrop-blur-xl' : 'bg-papel'}`}>
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 sm:px-6 lg:gap-6 lg:py-3">
        <Link to="/" className="group shrink-0" aria-label="Ir al inicio">
          <Logo tamano="md" />
        </Link>

        <nav className="ml-2 hidden items-center gap-1 lg:flex">
          {ENLACES.map((e) => (
            <NavLink
              key={e.to}
              to={e.to}
              end={e.end}
              className={({ isActive }) =>
                `rounded-xl px-3 py-2 font-display text-sm font-medium transition ${isActive ? 'bg-chicle-100 text-chicle-600' : 'text-tinta-500 hover:bg-tinta-50 hover:text-tinta'}`
              }
            >
              {e.texto}
            </NavLink>
          ))}
        </nav>

        <form onSubmit={buscar} className="relative ml-auto hidden max-w-xs flex-1 md:block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar libretas, stickers…"
            className="campo rounded-full py-2 pl-10"
            aria-label="Buscar productos"
          />
        </form>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <Link to="/buscar" className="grid h-11 w-11 place-items-center rounded-2xl text-tinta-500 transition hover:bg-tinta-50 md:hidden" aria-label="Buscar">
            <Search className="h-5 w-5" />
          </Link>
          <a href={enlaceWhatsApp()} target="_blank" rel="noopener noreferrer" className="btn-fantasma hidden lg:inline-flex">
            <MessageCircle className="h-4 w-4" /> Escríbenos
          </a>
          <BotonCarrito className="hidden sm:grid" />
        </div>
      </div>
      <div className="h-1 w-full bg-[repeating-linear-gradient(90deg,#FFC4DA_0_24px,#DCCDFF_24px_48px,#AEEBD0_48px_72px,#FFEC94_72px_96px)] opacity-80" />
    </header>
  );
}

/* Barra de navegación inferior para teléfonos */
function NavegacionMovil() {
  const { totalItems, setIsCartOpen, pulsoCarrito } = useCart();
  const item = 'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold font-display transition';
  const clase = ({ isActive }) => `${item} ${isActive ? 'text-chicle-600' : 'text-tinta-300'}`;
  return (
    <nav className="fixed inset-x-3 bottom-3 z-40 sm:hidden" aria-label="Navegación principal">
      <div className="pb-safe flex items-stretch rounded-3xl border-2 border-tinta bg-white/95 shadow-flotante backdrop-blur-xl">
        <NavLink to="/" end className={clase}><Home className="h-5 w-5" />Inicio</NavLink>
        <NavLink to="/categorias" className={clase}><LayoutGrid className="h-5 w-5" />Categorías</NavLink>
        <button onClick={() => setIsCartOpen(true)} className={`${item} -mt-5`} aria-label="Abrir carrito">
          <span className="relative grid h-14 w-14 place-items-center rounded-2xl border-2 border-tinta bg-chicle-400 text-white shadow-sticker-sm">
            <ShoppingBag className="h-6 w-6" />
            {totalItems > 0 && (
              <span key={pulsoCarrito} className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-tinta px-1 text-[11px] font-black text-white animate-pop">{totalItems}</span>
            )}
          </span>
          <span className="text-tinta">Carrito</span>
        </button>
        <NavLink to="/buscar" className={clase}><Search className="h-5 w-5" />Buscar</NavLink>
        <a href={enlaceWhatsApp()} target="_blank" rel="noopener noreferrer" className={`${item} text-tinta-300`}><MessageCircle className="h-5 w-5" />Ayuda</a>
      </div>
    </nav>
  );
}

function PieDePagina() {
  return (
    <footer className="relative mt-16 border-t-2 border-dashed border-tinta-100 bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 pb-32 pt-12 sm:px-6 sm:pb-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo tamano="md" />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-tinta-500">
            Papelería cute, regalos y detalles que alegran tus días. Juegos en vivo, sorpresas y diseños hechos con mucho amor. 💖
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {REDES.map((r) => (
              <a key={r.nombre} href={r.href} target={r.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer"
                className="chip border border-tinta-100 bg-papel py-1.5 text-tinta-500 transition hover:-translate-y-0.5 hover:border-chicle-200 hover:text-chicle-600">
                <span>{r.emoji}</span>{r.nombre}
              </a>
            ))}
          </div>
        </div>
        <div>
          <h4 className="font-display text-base font-semibold text-tinta">Explora</h4>
          <ul className="mt-3 space-y-2 text-sm text-tinta-500">
            {ENLACES.map((e) => <li key={e.to}><Link className="transition hover:text-chicle-600" to={e.to}>{e.texto}</Link></li>)}
            <li><Link className="transition hover:text-chicle-600" to="/buscar">Buscar productos</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-display text-base font-semibold text-tinta">Contacto</h4>
          <ul className="mt-3 space-y-2 text-sm text-tinta-500">
            {REDES.map((r) => (
              <li key={r.nombre}><a href={r.href} target={r.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="transition hover:text-chicle-600">{r.emoji} {r.usuario}</a></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-tinta-50 py-4 text-center text-xs text-tinta-300 sm:pb-4">
        <span className="hidden sm:inline">Hecho con <Heart className="inline h-3 w-3 fill-chicle-400 text-chicle-400" /> por Cosmos Cute · </span>© {new Date().getFullYear()} <Sparkles className="inline h-3 w-3 text-limon-400" />
      </div>
    </footer>
  );
}

/* Vuelve al inicio de la página al cambiar de ruta */
function ScrollArriba() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  return null;
}

export function CargandoTienda() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:px-6">
      <div className="esqueleto h-40 sm:h-64" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="esqueleto aspect-[4/5]" />)}
      </div>
    </div>
  );
}

export default function LayoutTienda() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col bg-papel">
      <ScrollArriba />
      <Cinta />
      <Encabezado />
      <main className="flex-1">
        <Suspense fallback={<CargandoTienda />}>
          {/* key: cada vista entra con una transición suave */}
          <div key={pathname} className="animate-fade-in">
            <Outlet />
          </div>
        </Suspense>
      </main>
      <PieDePagina />
      <NavegacionMovil />
      <Suspense fallback={null}>
        <CartDrawer />
      </Suspense>
    </div>
  );
}

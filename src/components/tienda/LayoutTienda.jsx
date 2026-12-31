import {Suspense, useEffect, useState} from 'react';
import { lazyConReintento } from '../../lib/actualizacion';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Home, LayoutGrid, Search, ShoppingBag, MessageCircle, Sparkles, Heart, Menu } from 'lucide-react';
import { useSesionCliente } from '../cliente/SesionCliente';
import { Avatar } from '../cliente/PerfilCliente';
import { CampanaAvisos } from '../socios/AvisosSocio';
import Logo from '../ui/Logo';
import { CieloEstrellado, Planeta, Luna } from '../ui/Cosmos';
import { useCart } from '../cartcontent/CartContext';
import { REDES, enlaceWhatsApp } from '../../lib/tienda';

const CartDrawer = lazyConReintento(() => import('../cartcontent/CartDrawer'));
const MenuCliente = lazyConReintento(() => import('../cliente/MenuCliente'));

const ENLACES = [
  { to: '/', texto: 'Inicio', end: true },
  { to: '/categorias', texto: 'Categorías' },
  { to: '/categoria/PROMOCIONES', texto: 'Promociones' },
  { to: '/categoria/COMBOS', texto: 'Combos' },
  { to: '/medios-de-pago', texto: 'Medios de pago' },
  { to: '/resenas', texto: 'Reseñas' },
];

/* Barra de anuncios que se desplaza */
function Cinta() {
  const mensajes = ['🪐 Bienvenid@ al universo Cosmos Cute', '✏️ Papelería cute para todos los días', '🚀 Envíos a todo el país', '🎁 Regalitos sorpresa en tus pedidos', '🌙 Bingo galáctico en vivo', '🤝 ¿Quieres vender Cosmos? Trabaja con nosotros', '💜 Compra 100% segura'];
  const lista = [...mensajes, ...mensajes];
  return (
    <div className="bg-galaxia overflow-hidden text-white">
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
      className={`relative grid h-11 w-11 place-items-center rounded-2xl border-2 border-tinta bg-lavanda-200 text-tinta shadow-sticker-sm transition hover:-translate-y-0.5 hover:shadow-sticker active:translate-y-0 ${className}`}
    >
      <ShoppingBag className="h-5 w-5" />
      {totalItems > 0 && (
        <span key={pulsoCarrito} className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-chicle-400 px-1 text-[11px] font-black text-white animate-pop">
          {totalItems}
        </span>
      )}
    </button>
  );
}

/* Hamburguesa de la cuenta del cliente: el menú se descarga la primera vez que se abre */
function BotonCuenta() {
  const { usuario, perfil } = useSesionCliente();
  const [abierto, setAbierto] = useState(false);
  const [usado, setUsado] = useState(false);
  const abrir = () => { setUsado(true); setAbierto(true); };
  // Solo los socios (mayoristas y dropshippers) tienen cuenta: los clientes compran sin registrarse
  if (!usuario) return null;
  return (
    <>
      <button onClick={abrir} aria-label="Abrir menú de mi cuenta"
        className="relative flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-tinta bg-white px-2.5 text-tinta shadow-sticker-sm transition hover:-translate-y-0.5 hover:shadow-sticker active:translate-y-0 sm:pr-1.5">
        <Menu className="h-5 w-5" />
        {usuario
          ? <Avatar perfil={perfil} className="absolute -bottom-1.5 -right-1.5 h-6 w-6 sm:static sm:h-7 sm:w-7" texto="text-[9px]" />
          : null}
      </button>
      {usado && (
        <Suspense fallback={null}>
          <MenuCliente abierto={abierto} onClose={() => setAbierto(false)} />
        </Suspense>
      )}
    </>
  );
}

function Encabezado({ modoDrop = false, modoSocio = false }) {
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
    <header className={`sticky top-0 z-40 pt-[env(safe-area-inset-top)] transition-all duration-300 ${scroll ? 'bg-papel/85 shadow-papel backdrop-blur-xl' : 'bg-papel'}`}>
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 sm:px-6 lg:gap-6 lg:py-3">
        {modoDrop || modoSocio
          ? <div className="shrink-0"><Logo tamano="md" subtitulo="papelería cute · universo" /></div>
          : (
            <Link to="/" className="group shrink-0" aria-label="Ir al inicio">
              <Logo tamano="md" subtitulo="papelería cute · universo" />
            </Link>
          )}
        {modoSocio ? <div className="ml-auto flex items-center gap-2"><CampanaAvisos /><BotonCuenta /></div> : modoDrop ? <div className="ml-auto"><BotonCarrito /></div> : (<>

        <nav className="ml-2 hidden items-center gap-1 lg:flex">
          {ENLACES.map((e) => (
            <NavLink
              key={e.to}
              to={e.to}
              end={e.end}
              className={({ isActive }) =>
                `rounded-xl px-3 py-2 font-display text-sm font-medium transition ${isActive ? 'bg-lavanda-100 text-lavanda-600' : 'text-tinta-500 hover:bg-lavanda-50 hover:text-lavanda-600'}`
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
          <CampanaAvisos />
          <BotonCuenta />
        </div>
        </>)}
      </div>
      <div className="h-1 w-full bg-gradient-to-r from-lavanda-300 via-chicle-300 to-lavanda-400" />
    </header>
  );
}

/* Barra de navegación inferior para teléfonos */
function NavegacionMovil({ modoDrop = false }) {
  const { totalItems, setIsCartOpen, pulsoCarrito } = useCart();
  if (modoDrop) return null;
  const item = 'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold font-display transition';
  const clase = ({ isActive }) => `${item} ${isActive ? 'text-lavanda-600' : 'text-tinta-300'}`;
  return (
    <nav className="fixed inset-x-3 bottom-3 z-40 sm:hidden" aria-label="Navegación principal">
      <div className="pb-safe flex items-stretch rounded-3xl border-2 border-tinta bg-white/95 shadow-flotante backdrop-blur-xl">
        <NavLink to="/" end className={clase}><Home className="h-5 w-5" />Inicio</NavLink>
        <NavLink to="/categorias" className={clase}><LayoutGrid className="h-5 w-5" />Categorías</NavLink>
        <button onClick={() => setIsCartOpen(true)} className={`${item} -mt-5`} aria-label="Abrir carrito">
          <span className="relative grid h-14 w-14 place-items-center rounded-2xl border-2 border-tinta bg-lavanda-500 text-white shadow-sticker-sm">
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

/* Botón fijo del carrito para la tienda de un dropshipper (en el celular) */
function CarritoFlotante() {
  const { totalItems, totalPrice, setIsCartOpen, pulsoCarrito } = useCart();
  if (!totalItems) return null;
  return (
    <button onClick={() => setIsCartOpen(true)} aria-label="Abrir carrito"
      className="fixed inset-x-4 bottom-4 z-40 flex items-center gap-3 rounded-3xl border-2 border-tinta bg-lavanda-500 px-4 py-3 text-white shadow-flotante sm:hidden">
      <span key={pulsoCarrito} className="relative grid h-10 w-10 place-items-center rounded-2xl bg-white/20 animate-pop">
        <ShoppingBag className="h-5 w-5" />
        <span className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-tinta px-1 text-[11px] font-black">{totalItems}</span>
      </span>
      <span className="flex-1 text-left font-display text-base font-bold">Ver carrito</span>
      {typeof totalPrice === 'number' && <span className="font-display text-base font-bold">${Math.round(totalPrice).toLocaleString('es-CO')}</span>}
    </button>
  );
}

function PieDePagina() {
  return (
    <footer className="bg-galaxia relative mt-20 overflow-hidden text-white">
      <CieloEstrellado />
      <Planeta className="pointer-events-none absolute -right-8 -top-6 h-36 w-36 animate-flotar opacity-90 sm:h-44 sm:w-44" />
      <Luna className="pointer-events-none absolute bottom-24 left-4 h-12 w-12 animate-float opacity-80 sm:bottom-10" />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-32 pt-14 sm:px-6 sm:pb-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo tamano="lg" claro subtitulo="papelería cute · universo" />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/75">
            En Cosmos Cute cada detalle viene de otra galaxia: papelería cute, regalos y sorpresas hechas con mucho amor. 💜
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {REDES.map((r) => (
              <a key={r.nombre} href={r.href} target={r.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer"
                className="chip border border-white/15 bg-white/10 py-1.5 text-white/85 backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/20">
                <span>{r.emoji}</span>{r.nombre}
              </a>
            ))}
          </div>
        </div>
        <div>
          <h4 className="font-display text-base font-semibold text-lavanda-200">Explora</h4>
          <ul className="mt-3 space-y-2 text-sm text-white/75">
            {ENLACES.map((e) => <li key={e.to}><Link className="transition hover:text-white" to={e.to}>{e.texto}</Link></li>)}
            <li><Link className="transition hover:text-white" to="/buscar">Buscar productos</Link></li>
            <li><Link className="font-semibold text-limon-200 transition hover:text-white" to="/trabaja-con-nosotros">🤝 Trabaja con nosotros</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-display text-base font-semibold text-lavanda-200">Contacto</h4>
          <ul className="mt-3 space-y-2 text-sm text-white/75">
            {REDES.map((r) => (
              <li key={r.nombre}><a href={r.href} target={r.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="transition hover:text-white">{r.emoji} {r.usuario}</a></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="relative border-t border-white/10 py-4 text-center text-xs text-white/60 sm:pb-4">
        <span className="hidden sm:inline">Hecho con <Heart className="inline h-3 w-3 fill-chicle-300 text-chicle-300" /> desde la galaxia Cosmos Cute · </span>© {new Date().getFullYear()} <Sparkles className="inline h-3 w-3 text-limon-300" />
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
  // El link de un dropshipper protege su venta: sin enlaces que lleven al resto de Cosmos Cute
  const modoDrop = pathname.startsWith('/t/');
  // Socios en su panel: sin enlaces a la tienda (solo navegan en su panel)
  const { esMayorista, esDropshipper } = useSesionCliente();
  const modoSocio = (esMayorista || esDropshipper) && (pathname.startsWith('/mayorista') || pathname.startsWith('/dropshipping'));
  return (
    <div className="bg-estrellas-lila flex min-h-screen flex-col bg-papel">
      <ScrollArriba />
      {!modoDrop && !modoSocio && <Cinta />}
      <Encabezado modoDrop={modoDrop} modoSocio={modoSocio} />
      <main className="flex-1">
        <Suspense fallback={<CargandoTienda />}>
          {/* key: cada vista entra con una transición suave */}
          <div key={pathname} className="animate-fade-in">
            <Outlet />
          </div>
        </Suspense>
      </main>
      {!modoDrop && !modoSocio && <PieDePagina />}
      <NavegacionMovil modoDrop={modoDrop || modoSocio} />
      {modoDrop && <CarritoFlotante />}
      <Suspense fallback={null}>
        <CartDrawer />
      </Suspense>
    </div>
  );
}

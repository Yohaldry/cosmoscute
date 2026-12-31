import { Suspense, Component, useEffect } from 'react';
import { lazyConReintento as lazy, vigilarActualizaciones, recargarUnaVez } from './lib/actualizacion';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import PaginaPrincipal from './pages/PaginaPrincipal';
import LayoutTienda from './components/tienda/LayoutTienda';
import Notificaciones from './components/ui/Notificaciones';
import EfectosTemporada from './components/ui/EfectosTemporada';
import { CartProvider } from './components/cartcontent/CartContext';
import { SesionClienteProvider, useSesionCliente } from './components/cliente/SesionCliente';
import { AvisosSocioProvider } from './components/socios/AvisosSocio';
import useContadorVisitas, { detectarFuente } from './pages/estadisticas_web/useContadorVisitas';
import { usePresenciaTienda } from './lib/presencia';

// Las vistas secundarias y el panel de administración se descargan solo cuando se visitan.
const CategoriasTotales = lazy(() => import('./components/CategoriasTotales'));
const VistaCategoria = lazy(() => import('./components/VistaCategoria'));
const VistaDetalleProducto = lazy(() => import('./components/VistaDetalleProducto'));
const Buscar = lazy(() => import('./components/Buscar'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const TrabajaConNosotros = lazy(() => import('./components/socios/TrabajaConNosotros'));
const PaginaMediosPago = lazy(() => import('./components/tienda/PaginaMediosPago'));
const PaginaResenas = lazy(() => import('./components/tienda/PaginaResenas'));
const PanelMayorista = lazy(() => import('./components/socios/PanelMayorista'));
const PanelDropshipping = lazy(() => import('./components/socios/PanelDropshipping'));
const TiendaDrop = lazy(() => import('./components/socios/TiendaDrop'));
const ConfirmarEntrega = lazy(() => import('./components/ConfirmarEntrega'));

function CargandoAdmin() {
  return (
    <div className="grid min-h-screen place-items-center bg-papel">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-chicle-300 border-t-transparent" />
    </div>
  );
}

const FUENTE_VISITA = detectarFuente();
vigilarActualizaciones();

// Si una vista falla al cargar, ofrece recargar en vez de dejar la pantalla en blanco
class SiFalla extends Component {
  state = { error: false, detalle: '' };
  static getDerivedStateFromError(error) { return { error: true, detalle: String(error?.message || error || '').slice(0, 140) }; }
  componentDidCatch(error) {
    if (/dynamically imported module|Failed to fetch|Importing a module script failed|ChunkLoadError/i.test(String(error?.message))) recargarUnaVez();
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-[60vh] place-items-center px-6 text-center">
        <div>
          <p className="text-5xl">🪐</p>
          <p className="mt-3 font-display text-xl font-semibold text-tinta">Algo no cargó bien</p>
          <p className="mt-1 text-sm text-tinta-500">Puede ser la conexión. Vuelve a intentarlo.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button onClick={() => this.setState({ error: false, detalle: '' })} className="btn-secundario">Reintentar</button>
            <button onClick={() => window.location.reload()} className="btn-primario">Recargar</button>
          </div>
          {this.state.detalle && <p className="mx-auto mt-4 max-w-xs break-words text-[10px] text-tinta-300">Código: {this.state.detalle}</p>}
        </div>
      </div>
    );
  }
}

// Registra una visita por sesión y la presencia en vivo en la tienda pública (no en el panel).
function ContadorVisitas() {
  const { pathname } = useLocation();
  const enTienda = !pathname.startsWith('/admin');
  useContadorVisitas(enTienda);
  usePresenciaTienda(enTienda, FUENTE_VISITA);
  return null;
}

// Mayoristas y dropshippers con sesión iniciada solo navegan en su panel:
// cualquier otra página de la tienda (incluso con el botón atrás) los devuelve a su panel.
function SoloPanelSocio() {
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const { cargando, perfil, esMayorista, esDropshipper } = useSesionCliente();
  useEffect(() => {
    if (cargando || (!esMayorista && !esDropshipper) || pathname.startsWith('/admin')) return;
    const permitidas = ['/confirmar-entrega'];
    if (esMayorista) permitidas.push('/mayorista');
    if (esDropshipper) permitidas.push('/dropshipping');
    if (esDropshipper && perfil?.tiendaSlug) permitidas.push(`/t/${perfil.tiendaSlug}`); // vista previa de su propia tienda
    const ruta = pathname.replace(/\/+$/, '') || '/';
    if (permitidas.some((p) => ruta === p || ruta.startsWith(`${p}/`))) return;
    navegar(esDropshipper ? '/dropshipping' : '/mayorista', { replace: true });
  }, [cargando, esMayorista, esDropshipper, perfil?.tiendaSlug, pathname, navegar]);
  return null;
}

export default function App() {
  return (
    <Router>
      <CartProvider>
      <SesionClienteProvider>
      <AvisosSocioProvider>
        <ContadorVisitas />
        <SoloPanelSocio />
        <Notificaciones />
        <EfectosTemporada />
        <SiFalla>
        <Routes>
          {/* Tienda pública: encabezado, menú móvil, pie de página y carrito compartidos */}
          <Route element={<LayoutTienda />}>
            <Route path="/" element={<PaginaPrincipal />} />
            <Route path="/categorias" element={<CategoriasTotales />} />
            <Route path="/categoria/:nombreCategoria" element={<VistaCategoria />} />
            <Route path="/producto/:id" element={<VistaDetalleProducto />} />
            <Route path="/buscar" element={<Buscar />} />
            <Route path="/trabaja-con-nosotros" element={<TrabajaConNosotros />} />
            <Route path="/medios-de-pago" element={<PaginaMediosPago />} />
            <Route path="/resenas" element={<PaginaResenas />} />
            <Route path="/mayorista" element={<PanelMayorista />} />
            <Route path="/dropshipping" element={<PanelDropshipping />} />
            <Route path="/t/:slug" element={<TiendaDrop />} />
            <Route path="/confirmar-entrega" element={<ConfirmarEntrega />} />
            <Route path="*" element={<PaginaPrincipal />} />
          </Route>

          {/* Panel de administración */}
          <Route path="/admin" element={<Suspense fallback={<CargandoAdmin />}><AdminPanel /></Suspense>} />
        </Routes>
        </SiFalla>
      </AvisosSocioProvider>
      </SesionClienteProvider>
      </CartProvider>
    </Router>
  );
}

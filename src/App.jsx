import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import PaginaPrincipal from './pages/PaginaPrincipal';
import LayoutTienda from './components/tienda/LayoutTienda';
import Notificaciones from './components/ui/Notificaciones';
import { CartProvider } from './components/cartcontent/CartContext';
import useContadorVisitas from './pages/estadisticas_web/useContadorVisitas';

// Las vistas secundarias y el panel de administración se descargan solo cuando se visitan.
const CategoriasTotales = lazy(() => import('./components/CategoriasTotales'));
const VistaCategoria = lazy(() => import('./components/VistaCategoria'));
const VistaDetalleProducto = lazy(() => import('./components/VistaDetalleProducto'));
const Buscar = lazy(() => import('./components/Buscar'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));

function CargandoAdmin() {
  return (
    <div className="grid min-h-screen place-items-center bg-papel">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-chicle-300 border-t-transparent" />
    </div>
  );
}

// Registra una visita por sesión en la tienda pública (no en el panel de administración).
function ContadorVisitas() {
  const { pathname } = useLocation();
  useContadorVisitas(!pathname.startsWith('/admin'));
  return null;
}

export default function App() {
  return (
    <Router>
      <CartProvider>
        <ContadorVisitas />
        <Notificaciones />
        <Routes>
          {/* Tienda pública: encabezado, menú móvil, pie de página y carrito compartidos */}
          <Route element={<LayoutTienda />}>
            <Route path="/" element={<PaginaPrincipal />} />
            <Route path="/categorias" element={<CategoriasTotales />} />
            <Route path="/categoria/:nombreCategoria" element={<VistaCategoria />} />
            <Route path="/producto/:id" element={<VistaDetalleProducto />} />
            <Route path="/buscar" element={<Buscar />} />
            <Route path="*" element={<PaginaPrincipal />} />
          </Route>

          {/* Panel de administración */}
          <Route path="/admin" element={<Suspense fallback={<CargandoAdmin />}><AdminPanel /></Suspense>} />
        </Routes>
      </CartProvider>
    </Router>
  );
}

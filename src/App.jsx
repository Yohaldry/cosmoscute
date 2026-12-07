import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import PaginaPrincipal from './pages/PaginaPrincipal';
// Proveedor del Carrito y Botón Flotante (el Drawer se carga bajo demanda)
import { CartProvider } from './components/cartcontent/CartContext';
import BotonFlotanteCarrito from './components/BotonFlotanteCarrito';
import useContadorVisitas from './pages/estadisticas_web/useContadorVisitas';

// Las vistas secundarias y el panel de administración se descargan solo cuando se visitan.
const CategoriasTotales = lazy(() => import('./components/CategoriasTotales'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const VistaCategoria = lazy(() => import('./components/VistaCategoria'));
const VistaDetalleProducto = lazy(() => import('./components/VistaDetalleProducto'));
const CartDrawer = lazy(() => import('./components/cartcontent/CartDrawer'));

function CargandoVista() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f7fc]">
      <div className="w-8 h-8 border-4 border-pink-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

// Registra una visita por sesión en la tienda pública (no en el panel de administración).
function ContadorVisitas() {
  const { pathname } = useLocation();
  useContadorVisitas(!pathname.startsWith('/admin'));
  return null;
}

function ElementosTienda() {
  return (
    <>
      <BotonFlotanteCarrito />
      <Suspense fallback={null}>
        <CartDrawer />
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <Router>
      <CartProvider>
        <ContadorVisitas />
        <Suspense fallback={<CargandoVista />}>
          <Routes>
            {/* Página principal */}
            <Route path="/" element={<PaginaPrincipal />} />

            {/* Vista completa de todas las categorías con buscador */}
            <Route path="/categorias" element={<CategoriasTotales />} />

            {/* Panel de administración */}
            <Route path="/admin" element={<AdminPanel />} />

            {/* Vista dinámica por categoría */}
            <Route path="/categoria/:nombreCategoria" element={<VistaCategoria />} />

            {/* Detalle de producto individual */}
            <Route path="/producto/:id" element={<VistaDetalleProducto />} />
          </Routes>
        </Suspense>

        {/* 🛒 Elementos globales visibles en TODAS las vistas */}
        <ElementosTienda />
      </CartProvider>
    </Router>
  );
}

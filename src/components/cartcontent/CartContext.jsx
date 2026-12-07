import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { notificar } from '../ui/Notificaciones';

const CartContext = createContext();
const CLAVE_CARRITO = 'cosmos_carrito_v1';

const leerCarritoGuardado = () => {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_CARRITO) || '[]');
    return Array.isArray(guardado) ? guardado : [];
  } catch {
    return [];
  }
};

export function CartProvider({ children }) {
  // El carrito se conserva aunque el cliente recargue o cierre la página
  const [cartItems, setCartItems] = useState(leerCarritoGuardado);
  const [isCartOpen, setIsCartOpen] = useState(false);
  // Se incrementa con cada producto agregado: sirve para animar el ícono del carrito
  const [pulsoCarrito, setPulsoCarrito] = useState(0);

  useEffect(() => {
    try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(cartItems)); } catch { /* sin espacio */ }
  }, [cartItems]);

  // Añadir producto o combo con sus datos normalizados
  const addToCart = useCallback((product, { silencioso = false, cantidad = 1 } = {}) => {
    // Priorizamos 'precio', luego 'price' y por último 'costo' para que tome el valor correcto de venta
    const precioFinal = Number(product.precio ?? product.price ?? product.costo ?? 0);
    const nombreFinal = product.nombre || product.title || product.titulo || product.name || 'Producto';
    const imagenFinal = product.img || product.image || product.imagen || '';

    const productoNormalizado = {
      id: product.id || Date.now().toString(),
      nombre: nombreFinal,
      name: nombreFinal, // Por compatibilidad con vistas anteriores
      price: precioFinal,
      image: imagenFinal,
      img: imagenFinal,
      descripcion: product.descripcion || ''
    };

    setCartItems(prev => {
      const existing = prev.find(item => item.id === productoNormalizado.id);
      if (existing) {
        return prev.map(item =>
          item.id === productoNormalizado.id ? { ...item, quantity: item.quantity + cantidad } : item
        );
      }
      return [...prev, { ...productoNormalizado, quantity: cantidad }];
    });

    setPulsoCarrito((n) => n + 1);
    if (!silencioso) notificar.exito(`${nombreFinal} ya está en tu carrito 🛍️`, { titulo: '¡Agregado!' });
  }, []);

  const removeFromCart = useCallback((id) => {
    setCartItems(prev => {
      const existing = prev.find(item => item.id === id);
      if (!existing) return prev;
      if (existing.quantity > 1) {
        return prev.map(item => (item.id === id ? { ...item, quantity: item.quantity - 1 } : item));
      }
      return prev.filter(item => item.id !== id);
    });
  }, []);

  const deleteItem = useCallback((id) => {
    setCartItems(prev => prev.filter(item => item.id !== id));
  }, []);

  const vaciarCarrito = useCallback(() => setCartItems([]), []);

  const valor = useMemo(() => {
    const totalItems = cartItems.reduce((sum, item) => sum + item.quantity, 0);
    const productsPrice = cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    return {
      cartItems,
      addToCart,
      removeFromCart,
      deleteItem,
      vaciarCarrito,
      totalItems,
      productsPrice,
      shippingCost: 0,
      totalPrice: productsPrice,
      isCartOpen,
      setIsCartOpen,
      pulsoCarrito,
    };
  }, [cartItems, addToCart, removeFromCart, deleteItem, vaciarCarrito, isCartOpen, pulsoCarrito]);

  return <CartContext.Provider value={valor}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);

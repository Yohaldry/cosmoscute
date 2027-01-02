import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { notificar, confirmar } from '../ui/Notificaciones';
import { disponiblesDe } from '../../lib/tienda';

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
  // Un carrito solo lleva productos de una tienda: Cosmos o el catálogo de un dropshipper
  const tiendaDelCarrito = cartItems[0]?.tiendaDrop?.slug || null;
  const addToCart = useCallback(async (product, { silencioso = false, cantidad = 1 } = {}) => {
    const tiendaNueva = product.tiendaDrop?.slug || null;
    let vaciar = false;
    if (cartItems.length && tiendaNueva !== tiendaDelCarrito) {
      const ok = await confirmar({
        titulo: 'Tu carrito es de otra tienda',
        mensaje: tiendaNueva ? `Para comprar en la tienda de ${product.tiendaDrop.nombre} hay que vaciar el carrito actual.` : 'Para comprar en Cosmos Cute hay que vaciar el carrito de la otra tienda.',
        textoConfirmar: 'Vaciar y agregar',
      });
      if (!ok) return;
      vaciar = true;
    }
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
      descripcion: product.descripcion || '',
      ...(product.codigo ? { codigo: product.codigo } : {}),
      // Producto con colores: cada color es una línea propia que apunta al mismo producto del inventario
      ...(product.color ? { color: product.color, inventarioId: product.inventarioId } : {}),
      ...(product.tiendaDrop ? { tiendaDrop: product.tiendaDrop } : {}),
      ...(product.tipo === 'combo' ? { tipo: 'combo', comboId: product.comboId, componentes: product.componentes || [] } : {}),
    };

    // Tope de unidades: lo que hay disponible en inventario (los combos no tienen tope)
    const yaEnCarrito = vaciar ? null : cartItems.find((item) => item.id === productoNormalizado.id);
    const maximo = product.udisponibles !== undefined || product.stock !== undefined
      ? disponiblesDe(product)
      : (Number.isFinite(product.maximo) ? product.maximo : yaEnCarrito?.maximo);
    if (Number.isFinite(maximo)) {
      productoNormalizado.maximo = maximo;
      const tendria = (yaEnCarrito?.quantity || 0) + cantidad;
      if (maximo <= 0) {
        notificar.error(`${nombreFinal} está agotado 😿`, { titulo: 'Agotado' });
        return;
      }
      if (tendria > maximo) {
        if ((yaEnCarrito?.quantity || 0) >= maximo) {
          notificar.error(`Solo ${maximo === 1 ? 'queda 1 unidad' : `quedan ${maximo} unidades`} de ${nombreFinal}`, { titulo: 'Sin más unidades' });
          return;
        }
        cantidad = maximo - (yaEnCarrito?.quantity || 0);
        notificar.info(`Solo ${maximo === 1 ? 'queda 1 unidad' : `quedan ${maximo} unidades`} de ${nombreFinal}`);
      }
    }

    setCartItems(anterior => {
      const prev = vaciar ? [] : anterior;
      const existing = prev.find(item => item.id === productoNormalizado.id);
      if (existing) {
        return prev.map(item =>
          item.id === productoNormalizado.id ? { ...item, quantity: item.quantity + cantidad, ...(Number.isFinite(productoNormalizado.maximo) ? { maximo: productoNormalizado.maximo } : {}) } : item
        );
      }
      return [...prev, { ...productoNormalizado, quantity: cantidad }];
    });

    setPulsoCarrito((n) => n + 1);
    if (!silencioso) notificar.exito(`${nombreFinal} ya está en tu carrito 🛍️`, { titulo: '¡Agregado!' });
  }, [cartItems, tiendaDelCarrito]);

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

  // Para quién es cada combo (niña, niño o surtido), uno por unidad
  const setGenerosCombo = useCallback((id, generos) => {
    setCartItems((prev) => prev.map((item) => (item.id === id ? { ...item, generos } : item)));
  }, []);

  const deleteItem = useCallback((id) => {
    setCartItems(prev => prev.filter(item => item.id !== id));
  }, []);

  const vaciarCarrito = useCallback(() => setCartItems([]), []);

  // Actualiza el tope de unidades de cada producto con el stock real: { id: disponibles }.
  // `extras` ({ id: { campo: valor } }) actualiza otros datos de la línea (p. ej. siempreDisponible de un combo).
  const actualizarTopes = useCallback((topes, extras = {}) => {
    setCartItems((prev) => {
      let cambio = false;
      const nuevos = prev.map((item) => {
        const extra = extras[item.id];
        const cambiaExtra = extra && Object.entries(extra).some(([k, v]) => !!item[k] !== !!v);
        if ((!(item.id in topes) || item.maximo === topes[item.id]) && !cambiaExtra) return item;
        cambio = true;
        return { ...item, ...(item.id in topes ? { maximo: topes[item.id] } : {}), ...(cambiaExtra ? extra : {}) };
      });
      return cambio ? nuevos : prev;
    });
  }, []);

  const valor = useMemo(() => {
    const totalItems = cartItems.reduce((sum, item) => sum + item.quantity, 0);
    const productsPrice = cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    return {
      cartItems,
      addToCart,
      removeFromCart,
      deleteItem,
      vaciarCarrito,
      actualizarTopes,
      setGenerosCombo,
      totalItems,
      productsPrice,
      shippingCost: 0,
      totalPrice: productsPrice,
      tiendaDrop: cartItems[0]?.tiendaDrop || null,
      isCartOpen,
      setIsCartOpen,
      pulsoCarrito,
    };
  }, [cartItems, addToCart, removeFromCart, deleteItem, vaciarCarrito, actualizarTopes, setGenerosCombo, isCartOpen, pulsoCarrito]);

  return <CartContext.Provider value={valor}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);

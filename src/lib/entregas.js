// Formas de entrega de los pedidos de la tienda.
export const COSTO_DOMICILIO_BOGOTA = 10000;

export const ENTREGAS = {
  tienda: { titulo: 'Recoger en tienda', corto: 'Recoger', sub: 'Gratis', correo: 'Recoger en tienda (sin costo)' },
  envio: { titulo: 'Domicilio en Bogotá', corto: 'Bogotá', sub: 'Contra entrega', correo: 'Domicilio contra entrega en Bogotá ($10.000 COP)' },
  nacional: { titulo: 'Envío nacional', corto: 'Nacional', sub: 'Transportadora', correo: 'Envío nacional por transportadora (el envío lo cobra la transportadora)' },
};

/** Texto corto de la forma de entrega de un pedido (los pedidos antiguos con 'envio' son domicilio). */
export const textoEntrega = (pedido) => ENTREGAS[pedido?.tipoEntrega]?.titulo || (pedido?.direccion === 'RECOGE EN TIENDA' ? ENTREGAS.tienda.titulo : 'Domicilio');

export const LOCALIDADES_BOGOTA = [
  'Usaquén', 'Chapinero', 'Santa Fe', 'San Cristóbal', 'Usme', 'Tunjuelito', 'Bosa', 'Kennedy', 'Fontibón', 'Engativá',
  'Suba', 'Barrios Unidos', 'Teusaquillo', 'Los Mártires', 'Antonio Nariño', 'Puente Aranda', 'La Candelaria',
  'Rafael Uribe Uribe', 'Ciudad Bolívar', 'Sumapaz',
];

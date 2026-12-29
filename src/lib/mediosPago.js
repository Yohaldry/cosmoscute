// Medios de pago para los clientes. Se configuran en el admin (sección Medios de pago) y se
// publican en la tienda (/medios-de-pago y al terminar un pedido).
// Se guardan en config_socios/medios_pago: todos lo leen y solo la administradora lo cambia.

export const DOC_MEDIOS_PAGO = ['config_socios', 'medios_pago'];

/** Tipos de medio de pago con su color y emoji. */
export const TIPOS_PAGO = {
  nequi: { titulo: 'Nequi', emoji: '💜', fondo: 'from-[#2c0a4b] to-[#da0081]', texto: 'text-white', campoNumero: 'Número de celular' },
  daviplata: { titulo: 'Daviplata', emoji: '❤️', fondo: 'from-[#e1251b] to-[#ff6b5e]', texto: 'text-white', campoNumero: 'Número de celular' },
  bancolombia: { titulo: 'Bancolombia', emoji: '💛', fondo: 'from-[#fdda24] to-[#ffe97a]', texto: 'text-tinta', campoNumero: 'Número de cuenta' },
  llave: { titulo: 'Llave Bre-B', emoji: '🔑', fondo: 'from-cielo-400 to-lavanda-500', texto: 'text-white', campoNumero: 'Llave (celular, correo, cédula o alfanumérica)' },
  banco: { titulo: 'Cuenta bancaria', emoji: '🏦', fondo: 'from-lavanda-500 to-lavanda-600', texto: 'text-white', campoNumero: 'Número de cuenta' },
  qr: { titulo: 'Código QR', emoji: '📱', fondo: 'from-menta-400 to-cielo-400', texto: 'text-white', campoNumero: 'Número o referencia (opcional)' },
  efectivo: { titulo: 'Efectivo', emoji: '💵', fondo: 'from-menta-500 to-menta-400', texto: 'text-white', campoNumero: '' },
  otro: { titulo: 'Otro', emoji: '✨', fondo: 'from-chicle-400 to-durazno-400', texto: 'text-white', campoNumero: 'Número o dato para copiar' },
};

export const MEDIO_VACIO = { tipo: 'nequi', nombre: '', titular: '', numero: '', tipoCuenta: '', documento: '', qr: '', nota: '', activo: true };

export const nuevoMedio = (tipo = 'nequi') => ({ ...MEDIO_VACIO, id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, tipo, nombre: TIPOS_PAGO[tipo]?.titulo || '' });

/** Datos guardados con todo lo que falte rellenado. */
export function normalizarMedios(datos) {
  const d = datos || {};
  return {
    mensaje: d.mensaje || '',
    metodos: (Array.isArray(d.metodos) ? d.metodos : []).filter((m) => m && m.id).map((m) => ({ ...MEDIO_VACIO, ...m, tipo: TIPOS_PAGO[m.tipo] ? m.tipo : 'otro' })),
  };
}

/** Solo lo que se publica: activos y con algo que mostrar. */
export const mediosPublicos = (cfg) => normalizarMedios(cfg).metodos.filter((m) => m.activo !== false && (m.numero || m.qr || m.nota || m.tipo === 'efectivo'));

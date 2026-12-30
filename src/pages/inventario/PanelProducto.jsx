import { useState } from 'react';
import { ArrowUpCircle, ArrowDownCircle, History, X, Minus, Plus } from 'lucide-react';
import HojaModal from '../../components/ui/HojaModal';
import { notificar, confirmar } from '../../components/ui/Notificaciones';
import { registrarMovimiento } from '../../lib/inventario';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';
import Movimientos from '../movimientos/Movimientos';

const MOTIVOS_DESCARGO = ['DAÑO', 'VENCIMIENTO', 'OBSEQUIO', 'USO INTERNO', 'ERROR DE INGRESO', 'OTRO'];
const CLAVE_ERROR_INGRESO = '270523';

const PESTANAS = [
  { id: 'carga', texto: 'Cargo', icono: ArrowUpCircle, activo: 'bg-menta-500 text-white' },
  { id: 'descargo', texto: 'Descargo', icono: ArrowDownCircle, activo: 'bg-durazno-400 text-white' },
  { id: 'historial', texto: 'Historial', icono: History, activo: 'bg-lavanda-500 text-white' },
];

/**
 * Vida propia de cada producto: cargo, descargo e historial de movimientos.
 * `producto` llega en tiempo real desde el inventario, así el stock se ve actualizado al instante.
 */
export default function PanelProducto({ producto, pestanaInicial = 'carga', onClose }) {
  const [pestana, setPestana] = useState(pestanaInicial);
  const [cantidad, setCantidad] = useState(1);
  const [motivo, setMotivo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [autorizado, setAutorizado] = useState('');
  const [clave, setClave] = useState('');
  const [guardando, setGuardando] = useState(false);
  // Producto con colores: el cargo o descargo se hace sobre un color
  const colores = Array.isArray(producto.colores) ? producto.colores.filter((c) => c?.nombre) : [];
  const [color, setColor] = useState('');
  const colorActual = colores.find((c) => c.nombre === color);

  const stockTotal = Number(producto.udisponibles ?? producto.stock ?? 0) || 0;
  const stock = colorActual ? Number(colorActual.udisponibles) || 0 : stockTotal;
  const esCarga = pestana === 'carga';
  // Unidades que se deben por combos vendidos sin stock: la carga las cubre primero
  const debidas = Number(producto.udebidas) || 0;
  const cubre = esCarga ? Math.min(debidas, cantidad) : 0;
  const stockResultante = esCarga ? stock + cantidad - cubre : stock - cantidad;

  const limpiar = () => { setCantidad(1); setMotivo(''); setDetalle(''); setAutorizado(''); setClave(''); };
  const cambiarPestana = (id) => { setPestana(id); limpiar(); };

  const guardar = async (e) => {
    e.preventDefault();
    if (!cantidad || cantidad < 1) return notificar.aviso('La cantidad debe ser mayor a 0.');
    if (colores.length && !colorActual) return notificar.aviso('Elige el color al que le vas a hacer el movimiento.');
    let justificacion = '';
    if (esCarga) {
      if (!detalle.trim()) return notificar.aviso('Escribe el motivo del cargo (ej. compra a proveedor).');
      justificacion = detalle.trim();
    } else {
      if (cantidad > stock) return notificar.aviso(`Solo hay ${stock} unidades disponibles.`);
      if (!motivo) return notificar.aviso('Selecciona el motivo del descargo.');
      if (motivo === 'USO INTERNO' && !autorizado.trim()) return notificar.aviso('Indica quién autoriza el uso interno.');
      if (['OBSEQUIO', 'USO INTERNO', 'OTRO'].includes(motivo) && !detalle.trim()) return notificar.aviso('Escribe el justificante del descargo.');
      if (motivo === 'ERROR DE INGRESO' && clave !== CLAVE_ERROR_INGRESO) return notificar.error('La clave del administrador no es correcta.');
      justificacion = motivo;
      if (motivo === 'USO INTERNO') justificacion += ` (Autorizado por: ${autorizado.trim()})`;
      if (['OBSEQUIO', 'USO INTERNO', 'OTRO'].includes(motivo)) justificacion += ` · ${detalle.trim()}`;
    }

    const ok = await confirmar({
      titulo: esCarga ? '¿Registrar el cargo?' : '¿Registrar el descargo?',
      mensaje: `${esCarga ? 'Se sumarán' : 'Se descontarán'} ${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'} de "${producto.nombre}${colorActual ? ` · ${colorActual.nombre}` : ''}". ${cubre ? `Primero se cubren ${cubre} que se debían por combos vendidos sin stock. ` : ''}${colorActual ? `Ese color quedará con ${stockResultante}.` : `El stock quedará en ${stockResultante}.`}`,
      textoConfirmar: esCarga ? 'Sí, cargar' : 'Sí, descargar',
      peligro: !esCarga,
    });
    if (!ok) return;

    setGuardando(true);
    try {
      await registrarMovimiento({ productoId: producto.id, tipo: pestana, cantidad, justificacion: colorActual ? `${justificacion} · color ${colorActual.nombre}` : justificacion, color: colorActual?.nombre || '' });
      notificar.exito(`${esCarga ? 'Cargo' : 'Descargo'} registrado: ${esCarga ? '+' : '−'}${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}`);
      limpiar();
      setPestana('historial');
    } catch (error) {
      console.error(error);
      notificar.error('No se pudo actualizar el stock. Intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const cabecera = (
    <div className="shrink-0 border-b border-tinta-50">
      <div className="flex items-center gap-3 px-5 pb-3 pt-4">
        <img src={optimizarImg(producto.img || IMAGEN_POR_DEFECTO, 120)} alt="" className="h-14 w-14 shrink-0 rounded-2xl border-2 border-tinta-50 object-cover" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] font-bold text-lavanda-500">{producto.codigo || 'Sin código'}</p>
          <h3 className="truncate text-lg font-bold leading-tight text-tinta">{producto.nombre}</h3>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className={`rounded-full px-2 py-0.5 ${stockTotal > 0 ? 'bg-menta-50 text-menta-600' : 'bg-rose-50 text-rose-500'}`}>Disponibles: {stockTotal}</span>
            <span className="rounded-full bg-tinta-50 px-2 py-0.5 text-tinta-500">Ingresadas: {Number(producto.uingresadas) || 0}</span>
            <span className="rounded-full bg-lavanda-50 px-2 py-0.5 text-lavanda-600">Vendidas: {Number(producto.uvendidas) || 0}</span>
            {Number(producto.udebidas) > 0 && <span className="rounded-full bg-durazno-100 px-2 py-0.5 text-durazno-500" title="Vendidas en combos sin stock: la próxima carga las cubre primero">🧾 Se deben: {Number(producto.udebidas)}</span>}
          </div>
        </div>
        <button onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center self-start rounded-xl bg-tinta-50 text-tinta-500 hover:bg-tinta-100" aria-label="Cerrar"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-3 gap-1.5 px-4 pb-3">
        {PESTANAS.map((p) => (
          <button key={p.id} onClick={() => cambiarPestana(p.id)}
            className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-bold transition ${pestana === p.id ? `${p.activo} shadow-sticker-sm` : 'bg-tinta-50 text-tinta-500 hover:bg-tinta-100'}`}>
            <p.icono className="h-4 w-4" /> {p.texto}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <HojaModal onClose={onClose} cabecera={cabecera} ancho="sm:max-w-xl">
      {pestana === 'historial' ? (
        <Movimientos productoSeleccionado={producto} compacto />
      ) : (
        <form onSubmit={guardar} className="space-y-4 p-5" key={pestana}>
          {colores.length > 0 && (
            <div>
              <span className="etiqueta">Color *</span>
              <div className="flex flex-wrap gap-2">
                {colores.map((c) => (
                  <button key={c.nombre} type="button" onClick={() => setColor(c.nombre)}
                    className={`flex items-center gap-2 rounded-2xl border-2 py-1.5 pl-1.5 pr-3 text-sm font-bold transition ${color === c.nombre ? 'border-tinta bg-lavanda-50 shadow-sticker-sm' : 'border-tinta-100'}`}>
                    <span className="h-6 w-6 rounded-full border-2 border-white shadow ring-1 ring-tinta/10" style={{ background: c.hex || '#c4b5fd' }} />
                    {c.nombre}
                    <span className={`rounded-full px-1.5 text-[11px] ${Number(c.udisponibles) > 0 ? 'bg-menta-50 text-menta-600' : 'bg-rose-50 text-rose-500'}`}>{Number(c.udisponibles) || 0}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div>
            <label className="etiqueta">Cantidad</label>
            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-2xl border-2 border-tinta-100 bg-white p-1">
                <button type="button" onClick={() => setCantidad((c) => Math.max(1, c - 1))} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-tinta-50" aria-label="Menos"><Minus className="h-4 w-4" /></button>
                <input type="number" inputMode="numeric" min="1" value={cantidad} onChange={(e) => setCantidad(Math.max(1, parseInt(e.target.value, 10) || 1))} className="w-16 bg-transparent text-center font-display text-xl font-bold text-tinta focus:outline-none" aria-label="Cantidad" />
                <button type="button" onClick={() => setCantidad((c) => c + 1)} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-tinta-50" aria-label="Más"><Plus className="h-4 w-4" /></button>
              </div>
              <p className="text-sm text-tinta-500">{colorActual ? colorActual.nombre : 'Stock'}: {stock} → <strong className={stockResultante < 0 ? 'text-rose-500' : 'text-tinta'}>{stockResultante}</strong></p>
            </div>
          </div>

          {esCarga ? (
            <div>
              <label className="etiqueta">Motivo del cargo</label>
              <input value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Ej. Compra a proveedor, devolución…" className="campo" />
            </div>
          ) : (
            <>
              <div>
                <label className="etiqueta">Motivo del descargo</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {MOTIVOS_DESCARGO.map((m) => (
                    <button key={m} type="button" onClick={() => { setMotivo(m); setDetalle(''); setAutorizado(''); setClave(''); }}
                      className={`rounded-2xl border-2 px-2 py-2.5 text-xs font-bold transition ${motivo === m ? 'border-durazno-400 bg-durazno-50 text-durazno-500' : 'border-tinta-100 text-tinta-500 hover:border-durazno-200'}`}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              {motivo === 'USO INTERNO' && <div><label className="etiqueta">¿Quién lo autoriza?</label><input value={autorizado} onChange={(e) => setAutorizado(e.target.value)} className="campo" /></div>}
              {motivo === 'ERROR DE INGRESO' && <div><label className="etiqueta">Clave del administrador</label><input type="password" value={clave} onChange={(e) => setClave(e.target.value)} className="campo" /></div>}
              {['OBSEQUIO', 'USO INTERNO', 'OTRO'].includes(motivo) && (
                <div>
                  <label className="etiqueta">Justificante del descargo *</label>
                  <textarea value={detalle} onChange={(e) => setDetalle(e.target.value)} rows={3}
                    placeholder={motivo === 'OBSEQUIO' ? 'Ej. Regalo a la clienta Paula por su compra de cumpleaños' : motivo === 'USO INTERNO' ? 'Ej. Se usó para empacar los pedidos de la semana' : 'Explica el motivo del descargo'}
                    className="campo resize-none" />
                  <p className="mt-1 text-[11px] text-tinta-300">Queda guardado en el historial de movimientos del producto.</p>
                </div>
              )}
            </>
          )}

          <button type="submit" disabled={guardando} className={`btn w-full py-3.5 text-base text-white ${esCarga ? 'bg-menta-500 hover:bg-menta-600' : 'bg-durazno-400 hover:bg-durazno-500'}`}>
            {guardando ? 'Guardando…' : esCarga ? `Cargar ${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}` : `Descargar ${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}`}
          </button>
        </form>
      )}
    </HojaModal>
  );
}

// Formulario para crear o editar un producto del inventario.
// Costo y precio se escriben a mano; el margen de ganancia se calcula solo y no se puede editar.
// El descuento (%) muestra el precio final que verá el cliente en la tienda y en el panel.
import { useMemo, useState } from 'react';
import { addDoc, collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { Package, Camera, X, Sparkles } from 'lucide-react';
import { db } from '../../firebase';
import HojaModal from '../../components/ui/HojaModal';
import { notificar } from '../../components/ui/Notificaciones';
import { asegurarUrlImagen, optimizarImg, comprimirImagen } from '../../lib/cloudinary';
import { reservarCodigo } from '../../lib/inventario';

const num = (v) => Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0;
const pesos = (v) => `$${Math.round(num(v)).toLocaleString('es-CO')}`;
const esVerdadero = (v) => v === true || v === 1 || ['true', 'activo'].includes(String(v ?? '').toLowerCase());

/** Margen de ganancia sobre el precio de venta: (precio − costo) / precio. */
export const margenDe = (costo, precio) => (num(precio) > 0 ? Math.round(((num(precio) - num(costo)) / num(precio)) * 1000) / 10 : 0);
/** Precio final con el descuento aplicado. */
export const precioConDescuento = (precio, porcentaje) => Math.round(num(precio) * (1 - Math.min(90, Math.max(0, num(porcentaje))) / 100));

/** Explica en palabras simples por qué no se guardó (para saber qué revisar). */
function motivoError(err, paso) {
  const codigo = String(err?.code || '');
  const texto = String(err?.message || '');
  if (!navigator.onLine) return 'No hay internet. Revisa la conexión e inténtalo de nuevo.';
  if (paso === 'foto') {
    if (/failed to fetch|network|load failed/i.test(texto)) return 'No se pudo conectar con el servicio de fotos (Cloudinary). Puede ser la conexión, un bloqueador de anuncios o el antivirus. Prueba en otra red o en el celular.';
    return `No se pudo subir la foto${texto ? ` (${texto})` : ''}. Prueba con otra foto o tómale una captura de pantalla y súbela.`;
  }
  if (/unavailable|failed to fetch|network/i.test(`${codigo} ${texto}`)) return 'Se perdió la conexión con la base de datos. Recarga la página e inténtalo de nuevo.';
  if (codigo.includes('permission-denied')) return 'Tu sesión no tiene permiso para crear productos. Cierra sesión, vuelve a entrar con la cuenta de administradora e inténtalo otra vez.';
  if (codigo.includes('unauthenticated')) return 'Tu sesión se cerró. Vuelve a iniciar sesión e inténtalo otra vez.';
  return `Error al guardar (${codigo || 'sin código'}${texto ? `: ${texto.slice(0, 120)}` : ''}). Recarga la página e inténtalo de nuevo; si sigue, mándame una foto de este mensaje.`;
}

function Foto({ etiqueta, valor, onCambiar, obligatoria }) {
  const elegir = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    try { onCambiar(await comprimirImagen(archivo)); } catch { notificar.error('No se pudo leer la foto'); }
  };
  return (
    <div>
      <span className="etiqueta">{etiqueta}{obligatoria && ' *'}</span>
      <label className="relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-lavanda-200 bg-lavanda-50/50 transition hover:border-lavanda-400">
        {valor ? (
          <img src={valor.startsWith('data:') ? valor : optimizarImg(valor, 300)} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs font-bold text-lavanda-500"><Camera className="h-6 w-6" /> Subir foto</span>
        )}
        <input type="file" accept="image/*" onChange={elegir} className="sr-only" />
        {valor && (
          <button type="button" onClick={(e) => { e.preventDefault(); onCambiar(''); }} className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-tinta-500 shadow" aria-label="Quitar foto">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </label>
    </div>
  );
}

/**
 * @param producto  null para crear; el producto para editar
 * @param conStock  si false, el producto nuevo se crea con 0 unidades (p. ej. desde una compra)
 * @param onGuardado(id, datos)
 */
export default function FormularioProducto({ producto = null, categorias = [], inventario = [], onClose, onGuardado, conStock = true, zIndex }) {
  const editando = Boolean(producto?.id);
  const [f, setF] = useState(() => ({
    nombre: producto?.nombre || producto?.productos || '',
    categoria: producto?.categoria || '',
    proveedor: producto?.proveedor || '',
    descripcion: producto?.descripcion || '',
    costo: producto?.costo ? String(num(producto.costo)) : '',
    precio: producto?.precio ? String(num(producto.precio)) : '',
    porcentajeDescuento: producto?.porcentajeDescuento ? String(num(producto.porcentajeDescuento)) : '',
    stock: '',
    estado: producto ? esVerdadero(producto.estado) : true,
    promocion: esVerdadero(producto?.promocion),
    img: producto?.img || '',
    img1: producto?.img1 || '',
  }));
  const [guardando, setGuardando] = useState(false);
  const cambiar = (campo) => (e) => setF((x) => ({ ...x, [campo]: e?.target ? e.target.value : e }));

  const nombresCategoria = useMemo(() => {
    const lista = categorias.map((c) => c.nombre).filter(Boolean);
    if (f.categoria && !lista.includes(f.categoria)) lista.unshift(f.categoria);
    return lista;
  }, [categorias, f.categoria]);

  const margen = margenDe(f.costo, f.precio);
  const ganancia = num(f.precio) - num(f.costo);
  const final = precioConDescuento(f.precio, f.porcentajeDescuento);
  const conDescuento = num(f.porcentajeDescuento) > 0;

  const guardar = async (e) => {
    e.preventDefault();
    if (!f.categoria) return notificar.aviso('Elige la categoría del producto.');
    if (!f.nombre.trim()) return notificar.aviso('Escribe el nombre del producto.');
    if (num(f.precio) <= 0) return notificar.aviso('Escribe el precio de venta.');
    if (num(f.porcentajeDescuento) < 0 || num(f.porcentajeDescuento) > 90) return notificar.aviso('El descuento debe estar entre 0 y 90 %.');
    if (!f.img) return notificar.aviso('Sube la foto principal del producto.');
    setGuardando(true);
    let paso = 'foto';
    try {
      const [img, img1] = await Promise.all([asegurarUrlImagen(f.img), asegurarUrlImagen(f.img1)]);
      paso = 'guardar';
      const datos = {
        nombre: f.nombre.trim(),
        categoria: f.categoria,
        proveedor: f.proveedor.trim(),
        descripcion: f.descripcion.trim(),
        costo: num(f.costo),
        precio: num(f.precio),
        porcentajeGanancia: margen,
        porcentajeDescuento: num(f.porcentajeDescuento),
        descuento: conDescuento ? final : 0,
        estado: f.estado,
        promocion: f.promocion ? 'true' : 'false',
        img: img || '',
        img1: img1 || '',
      };
      if (editando) {
        await setDoc(doc(db, 'inventario', producto.id), datos, { merge: true });
        notificar.exito('¡Producto actualizado! ✨');
        onGuardado?.(producto.id, { ...producto, ...datos });
      } else {
        const stock = conStock ? num(f.stock) : 0;
        const codigo = await reservarCodigo(f.categoria, categorias, inventario);
        const ref = await addDoc(collection(db, 'inventario'), {
          ...datos, codigo,
          udisponibles: stock, uingresadas: stock, uvendidas: 0,
          fechaIngreso: new Date().toLocaleDateString(), createdAt: serverTimestamp(),
        });
        notificar.exito(`¡Producto creado con el código ${codigo}!`);
        onGuardado?.(ref.id, { id: ref.id, ...datos, codigo, udisponibles: stock });
      }
      onClose();
    } catch (err) {
      console.error(`Error al guardar el producto (${paso}):`, err);
      notificar.error(motivoError(err, paso), { titulo: 'No se pudo guardar el producto', duracion: 12000 });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <HojaModal
      titulo={editando ? 'Editar producto' : 'Nuevo producto'}
      subtitulo={editando ? `${producto.codigo || 'Sin código'} · ${f.nombre}` : 'Se le asigna un código según la categoría'}
      icono={Package} onClose={onClose} ancho="sm:max-w-2xl" zIndex={zIndex}
      pie={(
        // Botones siempre visibles, aunque el formulario sea largo
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="btn-suave flex-1">Cancelar</button>
          <button type="submit" form="formulario-producto" disabled={guardando} className="btn-primario flex-[2] disabled:opacity-60">
            {guardando ? 'Guardando…' : editando ? 'Guardar cambios ✨' : 'Crear producto ✨'}
          </button>
        </div>
      )}
    >
      <form id="formulario-producto" onSubmit={guardar} className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="etiqueta">Nombre *</label>
            <input value={f.nombre} onChange={cambiar('nombre')} className="campo" placeholder="Ej. Cuaderno argollado kawaii" required />
          </div>
          <div>
            <label className="etiqueta">Categoría *</label>
            <select value={f.categoria} onChange={cambiar('categoria')} className={`campo ${f.categoria ? '' : 'text-tinta-300'}`} required>
              <option value="" disabled>Selecciona una categoría…</option>
              {nombresCategoria.map((n) => <option key={n} value={n} className="text-tinta">{n}</option>)}
            </select>
            {editando && f.categoria !== (producto.categoria || '') && (
              <p className="mt-1 text-[11px] text-durazno-500">El código actual ({producto.codigo || '—'}) se conserva.</p>
            )}
          </div>
          <div>
            <label className="etiqueta">Proveedor</label>
            <input value={f.proveedor} onChange={cambiar('proveedor')} className="campo" placeholder="Opcional" />
          </div>
        </div>

        {/* Precios */}
        <div className="rounded-3xl border-2 border-lavanda-100 bg-lavanda-50/40 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="etiqueta">Costo</label>
              <input type="number" inputMode="numeric" min="0" value={f.costo} onChange={cambiar('costo')} className="campo" placeholder="0" />
            </div>
            <div>
              <label className="etiqueta">Precio de venta *</label>
              <input type="number" inputMode="numeric" min="0" value={f.precio} onChange={cambiar('precio')} className="campo" placeholder="0" required />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="etiqueta">Margen de ganancia</span>
              <div className={`campo flex items-center justify-between bg-white/60 font-extrabold ${ganancia < 0 ? 'text-rose-500' : 'text-menta-600'}`} title="Se calcula solo con el costo y el precio">
                <span>{num(f.precio) > 0 ? `${margen}%` : '—'}</span>
                <span className="text-xs font-bold text-tinta-300">{num(f.precio) > 0 ? pesos(ganancia) : ''}</span>
              </div>
            </div>
          </div>
          {ganancia < 0 && num(f.precio) > 0 && <p className="mt-2 text-xs font-bold text-rose-500">⚠️ El precio es menor que el costo: se vendería con pérdida.</p>}

          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-lavanda-100 pt-3">
            <div>
              <label className="etiqueta">Descuento (%)</label>
              <input type="number" inputMode="numeric" min="0" max="90" value={f.porcentajeDescuento} onChange={cambiar('porcentajeDescuento')} className="campo" placeholder="0" />
            </div>
            <div>
              <span className="etiqueta">Precio final</span>
              <div className="campo flex items-baseline gap-2 bg-white/60">
                <span className="font-extrabold text-lavanda-600">{pesos(final)}</span>
                {conDescuento && <span className="text-xs text-tinta-300 line-through">{pesos(f.precio)}</span>}
              </div>
            </div>
          </div>
          {conDescuento && (
            <p className="mt-2 text-[11px] font-semibold text-tinta-500">
              Así se verá en la tienda y en el inventario: <span className="line-through">{pesos(f.precio)}</span> → <strong className="text-lavanda-600">{pesos(final)}</strong> (−{num(f.porcentajeDescuento)}%). Ganancia con descuento: <strong className={final - num(f.costo) < 0 ? 'text-rose-500' : 'text-menta-600'}>{pesos(final - num(f.costo))}</strong>.
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {!editando && conStock && (
            <div>
              <label className="etiqueta">Unidades iniciales</label>
              <input type="number" inputMode="numeric" min="0" value={f.stock} onChange={cambiar('stock')} className="campo" placeholder="0" />
            </div>
          )}
          {editando && (
            <div>
              <span className="etiqueta">Unidades disponibles</span>
              <div className="campo bg-tinta-50 text-tinta-500">{num(producto.udisponibles ?? producto.stockactual)} · cámbialas con Cargo o Descargo</div>
            </div>
          )}
          <div className="flex items-end gap-2">
            <button type="button" onClick={() => setF((x) => ({ ...x, estado: !x.estado }))}
              className={`flex-1 rounded-2xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${f.estado ? 'border-menta-200 bg-menta-50 text-menta-600' : 'border-rose-200 bg-rose-50 text-rose-600'}`}>
              {f.estado ? '● Visible en la tienda' : '○ Oculto en la tienda'}
            </button>
            <button type="button" onClick={() => setF((x) => ({ ...x, promocion: !x.promocion }))}
              className={`flex flex-1 items-center justify-center gap-1 rounded-2xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${f.promocion ? 'border-chicle-300 bg-chicle-100 text-chicle-600' : 'border-tinta-100 bg-white text-tinta-500'}`}>
              <Sparkles className="h-3.5 w-3.5" /> {f.promocion ? 'En promoción' : 'Sin promoción'}
            </button>
          </div>
        </div>

        <div>
          <label className="etiqueta">Descripción</label>
          <textarea value={f.descripcion} onChange={cambiar('descripcion')} rows={3} className="campo resize-none" placeholder="Cuéntale al cliente cómo es el producto" />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:w-2/3">
          <Foto etiqueta="Foto principal" obligatoria valor={f.img} onCambiar={cambiar('img')} />
          <Foto etiqueta="Segunda foto" valor={f.img1} onCambiar={cambiar('img1')} />
        </div>
      </form>
    </HojaModal>
  );
}

import { useEffect, useState } from 'react';
import { anunciarProducto } from '../../lib/presencia';
import { FileText } from 'lucide-react';
import FotoZoom from '../ui/FotoZoom';
import HojaModal from '../ui/HojaModal';
import { obtenerCatalogo, obtenerCombos, disponiblesDe, formatearPrecio, precioProducto, coloresDe, disponiblesColor, tieneColores } from '../../lib/tienda';
import SelectorColores from '../tienda/SelectorColores';
import { optimizarImg, IMAGEN_POR_DEFECTO } from '../../lib/cloudinary';
import { leerPreciosSocios, leerConfigSocios, leerBonosDrop, precioBaseDrop, leerHabilitados, habilitadoDrop, comboComoProducto } from '../../lib/socios';

export const unidadesDe = (p) => disponiblesDe(p);

/**
 * Catálogo con el precio especial del socio (campo: 'mayorista' | 'dropshipping'); solo productos con precio.
 * Solo lo que la administradora activó para ese tipo de socio, combos incluidos.
 */
export function useCatalogoSocio(campo, uid) {
  const [estado, setEstado] = useState({ cargando: true, productos: [], precios: {}, config: null, bono: 0, error: '' });
  useEffect(() => {
    let vigente = true;
    const conBono = campo === 'dropshipping' && uid;
    Promise.all([obtenerCatalogo(), leerPreciosSocios(), leerConfigSocios(), conBono ? leerBonosDrop() : {}, leerHabilitados(campo), obtenerCombos().catch(() => [])])
      .then(([productosInv, precios, config, bonos, habilitados, combos]) => {
        if (!vigente) return;
        // Dropshipper con porcentaje extra: su precio base (mínimo) baja ese porcentaje
        const bono = conBono ? Number(bonos[uid]) || 0 : 0;
        const catalogo = [...combos.map(comboComoProducto), ...productosInv];
        const productos = catalogo
          .filter((p) => Number(precios[p.id]?.[campo]) > 0)
          .filter((p) => habilitadoDrop(habilitados, p.id, precios[p.id]?.[campo]))
          .map((p) => ({ ...p, precioSocio: bono ? precioBaseDrop(precios[p.id][campo], bono) : Number(precios[p.id][campo]) }))
          .sort((a, b) => (unidadesDe(b) > 0) - (unidadesDe(a) > 0) || String(a.categoria).localeCompare(String(b.categoria)) || a.nombre.localeCompare(b.nombre));
        setEstado({ cargando: false, productos, precios, config, bono, habilitados, error: '' });
      })
      .catch(() => vigente && setEstado((e) => ({ ...e, cargando: false, error: 'No pudimos cargar el catálogo. Revisa tu conexión.' })));
    return () => { vigente = false; };
  }, [campo, uid]);
  return estado;
}

export function Pestanas({ opciones, activa, onCambiar }) {
  return (
    <div className="scroll-suave -mx-4 mb-5 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {opciones.map(([id, texto]) => (
        <button key={id} onClick={() => onCambiar(id)}
          className={`shrink-0 rounded-2xl px-4 py-2 text-sm font-bold transition ${activa === id ? 'bg-lavanda-500 text-white shadow' : 'bg-white text-tinta-500 hover:bg-lavanda-50'}`}>
          {texto}
        </button>
      ))}
    </div>
  );
}

export function Terminos({ texto }) {
  return (
    <div className="rounded-3xl border-2 border-tinta-50 bg-white p-5">
      <p className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-tinta"><FileText className="h-5 w-5 text-lavanda-500" /> Términos y condiciones</p>
      <div className="whitespace-pre-line text-sm leading-relaxed text-tinta-700">{texto || 'Cosmos Cute aún no ha publicado los términos. Escríbenos por WhatsApp si tienes dudas.'}</div>
    </div>
  );
}

const fotosDe = (p) => [p?.img, p?.img1, p?.image].filter((v, i, arr) => typeof v === 'string' && v.startsWith('http') && arr.indexOf(v) === i);

/** Ficha ampliada de un producto para el socio: fotos grandes, descripción y precios. */
export function FichaProductoSocio({ producto: p, etiquetaPrecio = 'Tu precio', onClose, pie, precio, paraCliente = false, color = '', onColor }) {
  // El panel En vivo del admin ve qué producto está mirando
  useEffect(() => { anunciarProducto(p.id, p.nombre); return () => anunciarProducto('', ''); }, [p.id, p.nombre]);
  const colorActual = coloresDe(p).find((c) => c.nombre === color);
  const fotos = [...new Set([colorActual?.img, ...fotosDe(p)].filter((f) => typeof f === 'string' && f.startsWith('http')))];
  const [activa, setActiva] = useState(0);
  useEffect(() => { setActiva(0); }, [color]);
  const foto = fotos[activa] || IMAGEN_POR_DEFECTO;
  const stock = colorActual ? disponiblesColor(p, colorActual.nombre) : unidadesDe(p);
  return (
    <HojaModal titulo={p.nombre} subtitulo={[p.codigo, p.categoria].filter(Boolean).join(' · ')} onClose={onClose} ancho="sm:max-w-2xl" pie={pie}>
      <div className="space-y-4 p-5">
        <FotoZoom src={optimizarImg(foto, 1400)} alt={p.nombre} className="aspect-square w-full rounded-3xl bg-lavanda-50" imgClassName={stock ? '' : 'grayscale'} />
        {fotos.length > 1 && (
          <div className="flex gap-2">
            {fotos.map((f, i) => (
              <button key={f} onClick={() => setActiva(i)} className={`h-16 w-16 overflow-hidden rounded-2xl border-2 ${i === activa ? 'border-tinta' : 'border-tinta-100 opacity-70'}`} aria-label={`Foto ${i + 1}`}>
                <img src={optimizarImg(f, 160)} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <p><span className="block text-xs font-bold uppercase text-tinta-300">{etiquetaPrecio}</span><strong className="font-display text-3xl text-lavanda-600">{formatearPrecio(precio ?? p.precioSocio)}</strong></p>
          {!paraCliente && <p className="pb-1 text-sm text-tinta-400">Precio web <span className="line-through">{formatearPrecio(precioProducto(p).precio)}</span></p>}
          <p className={`pb-1 text-sm font-bold ${stock ? 'text-menta-600' : 'text-chicle-600'}`}>{!stock ? 'Agotado' : paraCliente ? (stock <= 3 ? `¡${stock === 1 ? 'Queda 1' : `Quedan ${stock}`}!` : 'Disponible') : `${stock} disponibles`}</p>
        </div>
        {tieneColores(p) && onColor && <SelectorColores producto={p} elegido={color} onElegir={onColor} mostrarUnidades={!paraCliente} />}
        {p.descripcion && <p className="whitespace-pre-line rounded-2xl bg-papel p-4 text-sm leading-6 text-tinta-700">{p.descripcion}</p>}
      </div>
    </HojaModal>
  );
}

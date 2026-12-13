import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { obtenerCatalogo } from '../../lib/tienda';
import { leerPreciosSocios, leerConfigSocios } from '../../lib/socios';

export const unidadesDe = (p) => Number(p.udisponibles ?? p.stock ?? 0) || 0;

/** Catálogo con el precio especial del socio (campo: 'mayorista' | 'dropshipping'); solo productos con precio. */
export function useCatalogoSocio(campo) {
  const [estado, setEstado] = useState({ cargando: true, productos: [], precios: {}, config: null, error: '' });
  useEffect(() => {
    let vigente = true;
    Promise.all([obtenerCatalogo(), leerPreciosSocios(), leerConfigSocios()])
      .then(([catalogo, precios, config]) => {
        if (!vigente) return;
        const productos = catalogo
          .filter((p) => Number(precios[p.id]?.[campo]) > 0)
          .map((p) => ({ ...p, precioSocio: Number(precios[p.id][campo]) }))
          .sort((a, b) => (unidadesDe(b) > 0) - (unidadesDe(a) > 0) || String(a.categoria).localeCompare(String(b.categoria)) || a.nombre.localeCompare(b.nombre));
        setEstado({ cargando: false, productos, precios, config, error: '' });
      })
      .catch(() => vigente && setEstado((e) => ({ ...e, cargando: false, error: 'No pudimos cargar el catálogo. Revisa tu conexión.' })));
    return () => { vigente = false; };
  }, [campo]);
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

import { useEffect, useRef, useState } from 'react';
import { MapPin, Loader2 } from 'lucide-react';

// Sugerencias de direcciones. Con la clave VITE_GOOGLE_MAPS_KEY se usa Google Maps
// (Places API New), que es el más preciso con la nomenclatura colombiana. Sin clave, o si
// Google falla, se usa OpenStreetMap (Photon, gratis). Se prioriza Cúcuta y se limita a Colombia.
const CLAVE_GOOGLE = import.meta.env.VITE_GOOGLE_MAPS_KEY || '';
const URL_GOOGLE = 'https://places.googleapis.com/v1/';
const URL_BUSQUEDA = 'https://photon.komoot.io/api/';
const CENTRO = { lat: 7.8939, lon: -72.5078 };
const COLOMBIA = '-79.1,-4.3,-66.8,12.5';

// "Calle 23 #23-09" → { via: "Calle 23", numero: "23-09" }
function separarNumero(texto) {
  const [via, ...resto] = String(texto || '').split(/#|\bno\.?\s/i);
  return { via: via.trim(), numero: resto.join(' ').trim() };
}

function aSugerencia(f, numeroEscrito) {
  const p = f.properties || {};
  const via = p.street || p.name || '';
  const numero = p.housenumber || numeroEscrito;
  const direccion = numero ? `${via} #${numero}` : via;
  const barrio = p.district || p.locality || p.suburb || (p.street && p.name !== p.street ? p.name : '') || '';
  const ciudad = p.city || p.county || p.state || '';
  const detalle = [barrio, ciudad, p.state && p.state !== ciudad ? p.state : ''].filter(Boolean).join(', ');
  return { clave: `${p.osm_type}${p.osm_id}`, direccion, barrio, ciudad, detalle };
}

// Una "sesión" de Google agrupa lo que se escribe y la dirección elegida en un solo cobro
const nuevaSesion = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

async function buscarEnGoogle(texto, ciudad, sesion, signal) {
  const res = await fetch(`${URL_GOOGLE}places:autocomplete`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': CLAVE_GOOGLE },
    body: JSON.stringify({
      input: [texto, ciudad].filter(Boolean).join(', '),
      includedRegionCodes: ['co'],
      languageCode: 'es',
      sessionToken: sesion,
      locationBias: { circle: { center: { latitude: CENTRO.lat, longitude: CENTRO.lon }, radius: 50000 } },
    }),
  });
  if (!res.ok) throw new Error(`Google ${res.status}`);
  const datos = await res.json();
  return (datos.suggestions || []).map((x) => x.placePrediction).filter(Boolean).map((p) => ({
    clave: p.placeId,
    placeId: p.placeId,
    direccion: p.structuredFormat?.mainText?.text || p.text?.text || '',
    detalle: p.structuredFormat?.secondaryText?.text || '',
    barrio: '',
    ciudad: '',
  }));
}

async function detalleDeGoogle(s, numeroEscrito, sesion) {
  const res = await fetch(`${URL_GOOGLE}places/${encodeURIComponent(s.placeId)}?languageCode=es&sessionToken=${sesion}`, {
    headers: { 'X-Goog-Api-Key': CLAVE_GOOGLE, 'X-Goog-FieldMask': 'addressComponents,shortFormattedAddress' },
  });
  if (!res.ok) throw new Error(`Google ${res.status}`);
  const d = await res.json();
  const de = (...tipos) => (d.addressComponents || []).find((c) => tipos.some((t) => c.types?.includes(t)))?.longText || '';
  const via = de('route');
  const numero = de('street_number') || numeroEscrito;
  return {
    direccion: via ? (numero ? `${via} #${numero}` : via) : s.direccion,
    barrio: de('neighborhood', 'sublocality_level_1', 'sublocality'),
    ciudad: de('locality', 'administrative_area_level_2'),
  };
}

async function buscarEnOsm(via, numero, ciudad, signal) {
  const q = [via, ciudad].filter(Boolean).join(', ');
  const url = `${URL_BUSQUEDA}?q=${encodeURIComponent(q)}&limit=6&lat=${CENTRO.lat}&lon=${CENTRO.lon}&bbox=${COLOMBIA}`;
  const res = await fetch(url, { signal });
  const datos = await res.json();
  return (datos.features || []).map((f) => aSugerencia(f, numero));
}

/**
 * Campo de dirección con sugerencias. `onElegir({ direccion, barrio, ciudad })` se llama al tocar una sugerencia.
 * Lo que el usuario escriba después de "#" (la placa) se conserva si el mapa no lo conoce.
 */
export default function CampoDireccion({ etiqueta, value, onChange, onElegir, ciudad = '', name = 'direccion', className = '', mayusculas = true, ...props }) {
  const [sugerencias, setSugerencias] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);
  const escribiendo = useRef(false);
  const sesion = useRef(nuevaSesion());
  const [fuente, setFuente] = useState(CLAVE_GOOGLE ? 'google' : 'osm');

  useEffect(() => {
    if (!escribiendo.current) return undefined;
    const { via, numero } = separarNumero(value);
    if (via.length < 4) { setSugerencias([]); return undefined; }
    const control = new AbortController();
    const espera = setTimeout(async () => {
      setCargando(true);
      try {
        let crudas;
        let de = 'osm';
        if (CLAVE_GOOGLE) {
          try { crudas = await buscarEnGoogle(String(value).trim(), ciudad, sesion.current, control.signal); de = 'google'; } catch (e) { if (e.name === 'AbortError') throw e; }
        }
        if (!crudas) crudas = await buscarEnOsm(via, numero, ciudad, control.signal);
        setFuente(de);
        const vistas = new Set();
        const lista = crudas
          .filter((s) => s.direccion && !vistas.has(s.direccion + s.detalle) && vistas.add(s.direccion + s.detalle));
        setSugerencias(lista);
        setActiva(-1);
        setAbierto(true);
      } catch (e) {
        if (e.name !== 'AbortError') setSugerencias([]);
      } finally {
        setCargando(false);
      }
    }, 400);
    return () => { clearTimeout(espera); control.abort(); };
  }, [value, ciudad]);

  const elegir = async (s) => {
    escribiendo.current = false;
    setAbierto(false);
    setSugerencias([]);
    if (s.placeId) {
      // Google: se piden los datos exactos (vía, placa, barrio y ciudad) de la dirección elegida
      try { s = { ...s, ...(await detalleDeGoogle(s, separarNumero(value).numero, sesion.current)) }; } catch { /* se usa lo que ya mostró */ }
      sesion.current = nuevaSesion();
    }
    const direccion = mayusculas ? s.direccion.toUpperCase() : s.direccion;
    onChange?.({ target: { name, value: direccion } });
    onElegir?.({
      direccion,
      barrio: mayusculas ? s.barrio.toUpperCase() : s.barrio,
      ciudad: mayusculas ? s.ciudad.toUpperCase() : s.ciudad,
    });
  };

  const teclas = (e) => {
    if (!abierto || !sugerencias.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiva((i) => (i + 1) % sugerencias.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiva((i) => (i <= 0 ? sugerencias.length - 1 : i - 1)); }
    else if (e.key === 'Enter' && activa >= 0) { e.preventDefault(); elegir(sugerencias[activa]); }
    else if (e.key === 'Escape') setAbierto(false);
  };

  return (
    <div className={`relative block ${className}`}>
      <label className="block">
        {etiqueta && <span className="etiqueta">{etiqueta}</span>}
        <div className="relative">
          <input
            {...props}
            name={name}
            value={value}
            autoComplete="off"
            onChange={(e) => { escribiendo.current = true; onChange?.(e); }}
            onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 300); if (sugerencias.length) setAbierto(true); }}
            onBlur={() => setTimeout(() => setAbierto(false), 150)}
            onKeyDown={teclas}
            role="combobox"
            aria-expanded={abierto}
            aria-autocomplete="list"
            className={`campo pr-9 ${mayusculas ? 'uppercase placeholder:normal-case' : ''}`}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-tinta-300">
            {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
          </span>
        </div>
      </label>
      {abierto && sugerencias.length > 0 && (
        <ul role="listbox" className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-2xl border-2 border-lavanda-100 bg-white py-1 shadow-xl">
          {sugerencias.map((s, i) => (
            <li key={s.clave + i} role="option" aria-selected={i === activa}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(s)}
                className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm transition ${i === activa ? 'bg-lavanda-50' : 'hover:bg-lavanda-50'}`}>
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-lavanda-500" />
                <span className="min-w-0">
                  <span className="block truncate font-bold text-tinta">{s.direccion}</span>
                  {s.detalle && <span className="block truncate text-xs text-tinta-300">{s.detalle}</span>}
                </span>
              </button>
            </li>
          ))}
          <li className="px-3 pb-1 pt-1.5 text-[10px] text-tinta-300">Si tu placa no aparece, escríbela después de “#”. {fuente === 'google' ? 'Con tecnología de Google' : 'Mapa © OpenStreetMap'}</li>
        </ul>
      )}
    </div>
  );
}

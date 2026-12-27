// Formulario para crear o editar un producto del inventario.
// Costo y precio se escriben a mano; el margen de ganancia se calcula solo y no se puede editar.
// El descuento (%) muestra el precio final que verá el cliente en la tienda y en el panel.
import { useMemo, useState } from 'react';
import { addDoc, collection, doc, setDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { Package, Camera, X, Sparkles, Palette, Plus, Trash2 } from 'lucide-react';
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

// Colores sugeridos para elegir rápido
const SUGERIDOS = [['Rosado', '#f9a8d4'], ['Lila', '#c4b5fd'], ['Azul', '#93c5fd'], ['Verde', '#86efac'], ['Amarillo', '#fde047'], ['Blanco', '#ffffff'], ['Negro', '#1f2937'], ['Rojo', '#f87171'], ['Gris', '#9ca3af'], ['Café', '#a16207']];
const nuevoColor = (nombre = '', hex = '#c4b5fd') => ({ clave: Math.random().toString(36).slice(2), nombre, hex, img: '', unidades: '', nuevo: true });

/** Foto pequeña de un color (opcional). */
function FotoColor({ valor, onCambiar }) {
  const elegir = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    try { onCambiar(await comprimirImagen(archivo)); } catch { notificar.error('No se pudo leer la foto'); }
  };
  return (
    <label className="relative grid h-11 w-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border-2 border-dashed border-lavanda-200 bg-white" title="Foto de este color">
      {valor ? <img src={valor.startsWith('data:') ? valor : optimizarImg(valor, 120)} alt="" className="h-full w-full object-cover" /> : <Camera className="h-5 w-5 text-lavanda-400" />}
      <input type="file" accept="image/*" onChange={elegir} className="sr-only" />
      {valor && <button type="button" onClick={(e) => { e.preventDefault(); onCambiar(''); }} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-white/90 text-tinta-500 shadow" aria-label="Quitar foto"><X className="h-3 w-3" /></button>}
    </label>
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
  // Colores: cada uno con su nombre, su tono, su foto y sus unidades
  const coloresGuardados = (Array.isArray(producto?.colores) ? producto.colores : []).filter((c) => c?.nombre);
  const [conColores, setConColores] = useState(coloresGuardados.length > 0);
  const [colores, setColores] = useState(() => coloresGuardados.map((c) => ({ clave: c.nombre, nombre: c.nombre, hex: c.hex || '#c4b5fd', img: c.img || '', unidades: String(Number(c.udisponibles) || 0), nuevo: false })));
  // Editando un producto que aún no tenía colores: se reparten entre los colores las unidades que ya tiene
  const convirtiendo = editando && coloresGuardados.length === 0;
  const stockActual = Number(producto?.udisponibles ?? producto?.stockactual ?? 0) || 0;
  const unidadesEditables = () => (!editando && conStock) || convirtiendo;
  const sumaColores = colores.reduce((s, c) => s + num(c.unidades), 0);
  const cambiarColor = (clave, campo, valor) => setColores((l) => l.map((c) => (c.clave === clave ? { ...c, [campo]: valor } : c)));
  const agregarColor = (nombre, hex) => setColores((l) => [...l, nuevoColor(nombre, hex)]);
  const quitarColor = (c) => {
    if (!c.nuevo && num(c.unidades) > 0) return notificar.aviso(`${c.nombre} todavía tiene ${num(c.unidades)} unidades. Descárgalas primero para poder quitar el color.`);
    if (!c.nuevo && Number(producto?.reservadoColores?.[c.nombre]) > 0) return notificar.aviso(`Hay pedidos sin despachar con el color ${c.nombre}. Quítalo cuando salgan.`);
    setColores((l) => l.filter((x) => x.clave !== c.clave));
  };
  const activarColores = () => {
    if (conColores) {
      if (editando && coloresGuardados.some((c) => Number(c.udisponibles) > 0)) return notificar.aviso('Este producto tiene unidades en sus colores. Descárgalas antes de quitar los colores.');
      setConColores(false);
      return;
    }
    setConColores(true);
    if (!colores.length) setColores([nuevoColor()]);
  };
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
    const listaColores = conColores ? colores.map((c) => ({ ...c, nombre: c.nombre.trim().replace(/\s+/g, ' ') })) : [];
    if (conColores) {
      if (!listaColores.length) return notificar.aviso('Agrega al menos un color o quita la opción de colores.');
      if (listaColores.some((c) => !c.nombre)) return notificar.aviso('Escribe el nombre de cada color.');
      const nombres = listaColores.map((c) => c.nombre.toLowerCase());
      if (new Set(nombres).size !== nombres.length) return notificar.aviso('Hay dos colores con el mismo nombre.');
      if (convirtiendo && listaColores.reduce((s, c) => s + num(c.unidades), 0) !== stockActual) {
        return notificar.aviso(`Reparte las ${stockActual} unidades que tiene el producto entre los colores (ahora suman ${listaColores.reduce((s, c) => s + num(c.unidades), 0)}).`);
      }
    }
    setGuardando(true);
    let paso = 'foto';
    try {
      const [img, img1, ...fotosColores] = await Promise.all([asegurarUrlImagen(f.img), asegurarUrlImagen(f.img1), ...listaColores.map((c) => asegurarUrlImagen(c.img))]);
      paso = 'guardar';
      const coloresListos = listaColores.map((c, i) => ({ nombre: c.nombre, hex: c.hex || '#c4b5fd', img: fotosColores[i] || '', udisponibles: num(c.unidades) }));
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
      if (editando && (conColores || coloresGuardados.length)) {
        // Las unidades de los colores que ya existían se toman de la base en el momento de guardar,
        // así no se pisa una venta o un cargo que haya pasado mientras se editaba
        const ref = doc(db, 'inventario', producto.id);
        const final = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          const actual = snap.data() || {};
          const previos = new Map((Array.isArray(actual.colores) ? actual.colores : []).map((c) => [c.nombre, Number(c.udisponibles) || 0]));
          const stockBase = Number(actual.udisponibles ?? actual.stockactual ?? 0) || 0;
          let lista = coloresListos;
          if (previos.size) {
            lista = coloresListos.map((c) => ({ ...c, udisponibles: previos.has(c.nombre) ? previos.get(c.nombre) : 0 }));
          } else if (lista.length && lista.reduce((s, c) => s + c.udisponibles, 0) !== stockBase) {
            throw Object.assign(new Error(`Las unidades cambiaron mientras editabas: ahora hay ${stockBase}. Vuelve a repartirlas.`), { code: 'colores' });
          }
          const cambios = { ...datos, colores: lista };
          if (lista.length) cambios.udisponibles = lista.reduce((s, c) => s + c.udisponibles, 0);
          tx.set(ref, cambios, { merge: true });
          return cambios;
        });
        notificar.exito('¡Producto actualizado! ✨');
        onGuardado?.(producto.id, { ...producto, ...final });
      } else if (editando) {
        await setDoc(doc(db, 'inventario', producto.id), datos, { merge: true });
        notificar.exito('¡Producto actualizado! ✨');
        onGuardado?.(producto.id, { ...producto, ...datos });
      } else {
        const stock = conColores ? (conStock ? coloresListos.reduce((s, c) => s + c.udisponibles, 0) : 0) : conStock ? num(f.stock) : 0;
        if (conColores) datos.colores = coloresListos.map((c) => ({ ...c, udisponibles: conStock ? c.udisponibles : 0 }));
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
      if (err?.code === 'colores') { notificar.aviso(err.message); return; }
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
          {!editando && conStock && !conColores && (
            <div>
              <label className="etiqueta">Unidades iniciales</label>
              <input type="number" inputMode="numeric" min="0" value={f.stock} onChange={cambiar('stock')} className="campo" placeholder="0" />
            </div>
          )}
          {editando && (
            <div>
              <span className="etiqueta">Unidades disponibles</span>
              <div className="campo bg-tinta-50 text-tinta-500">{num(producto.udisponibles ?? producto.stockactual)} · cámbialas con Cargo o Descargo{coloresGuardados.length ? ' (por color)' : ''}</div>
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

        {/* Colores */}
        <div className={`rounded-3xl border-2 p-4 transition ${conColores ? 'border-chicle-200 bg-chicle-50/40' : 'border-tinta-100'}`}>
          <button type="button" onClick={activarColores} className="flex w-full items-center gap-3 text-left">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-chicle-200 via-lavanda-200 to-cielo-200"><Palette className="h-5 w-5 text-tinta" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold text-tinta">Este producto viene en varios colores</span>
              <span className="block text-xs text-tinta-400">Una sola publicación con todos sus colores, cada uno con sus unidades y su foto.</span>
            </span>
            <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${conColores ? 'bg-chicle-500' : 'bg-tinta-100'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${conColores ? 'left-6' : 'left-1'}`} /></span>
          </button>

          {conColores && (
            <div className="mt-4 space-y-2">
              {convirtiendo && stockActual > 0 && (
                <p className="rounded-2xl bg-limon-100 px-3 py-2 text-xs font-bold text-tinta-600">Este producto tiene {stockActual} unidades: repártelas entre los colores (van {sumaColores} de {stockActual}).</p>
              )}
              {colores.map((c) => (
                <div key={c.clave} className="flex items-center gap-1.5 rounded-2xl bg-white p-1.5 shadow-sm">
                  <FotoColor valor={c.img} onCambiar={(v) => cambiarColor(c.clave, 'img', v)} />
                  <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-white shadow ring-1 ring-tinta/10" style={{ background: c.hex }} title="Tono del color">
                    <input type="color" value={c.hex} onChange={(e) => cambiarColor(c.clave, 'hex', e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={`Tono de ${c.nombre || 'este color'}`} />
                  </label>
                  <input value={c.nombre} onChange={(e) => cambiarColor(c.clave, 'nombre', e.target.value)} disabled={!c.nuevo} placeholder="Nombre del color" className="campo min-w-0 flex-1 px-2.5 py-2 disabled:bg-tinta-50 disabled:text-tinta-500" aria-label="Nombre del color" />
                  {unidadesEditables(c) ? (
                    <input type="number" inputMode="numeric" min="0" value={c.unidades} onChange={(e) => cambiarColor(c.clave, 'unidades', e.target.value)} placeholder="Unid." className="campo w-14 px-1 py-2 text-center" aria-label={`Unidades de ${c.nombre || 'este color'}`} />
                  ) : (
                    <span className="w-14 shrink-0 rounded-xl bg-tinta-50 py-2 text-center text-sm font-bold text-tinta-500" title="Se cambian con Cargo o Descargo">{c.nuevo ? 0 : num(c.unidades)} u.</span>
                  )}
                  <button type="button" onClick={() => quitarColor(c)} className="grid h-8 w-7 shrink-0 place-items-center rounded-xl text-tinta-300 hover:bg-rose-50 hover:text-rose-500" aria-label={`Quitar ${c.nombre || 'color'}`}><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button type="button" onClick={() => agregarColor()} className="inline-flex items-center gap-1 rounded-full bg-lavanda-500 px-3 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> Agregar color</button>
                {SUGERIDOS.filter(([n]) => !colores.some((c) => c.nombre.toLowerCase() === n.toLowerCase())).slice(0, 6).map(([n, hex]) => (
                  <button key={n} type="button" onClick={() => agregarColor(n, hex)} className="inline-flex items-center gap-1 rounded-full border border-tinta-100 bg-white px-2.5 py-1 text-xs font-bold text-tinta-500">
                    <span className="h-3 w-3 rounded-full border border-tinta/20" style={{ background: hex }} /> {n}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-tinta-400">
                {editando && !convirtiendo ? 'Las unidades de cada color se cambian con Cargo o Descargo (eligiendo el color). Un color nuevo empieza en 0.' : `Total: ${sumaColores} unidades. `}
                Cuando un color se acaba, en la tienda sale agotado solo ese color.
              </p>
            </div>
          )}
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

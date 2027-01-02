import { useSesionActual } from '../../lib/auth';
import SelectorGenero from '../../components/ui/SelectorGenero';
import { ajustarGeneros } from '../../lib/generoCombo';
import { correosPedidoNuevo } from '../../lib/correos';
import CampoDireccion from '../../components/ui/CampoDireccion';
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, runTransaction, setDoc } from 'firebase/firestore';
import { crearPedidoNumerado } from '../../lib/numeroPedido';
import { COLECCION_ACCESO, accesoDePedido } from '../../lib/resenas';
import EscanerCliente from '../../components/ui/EscanerCliente';
import { db } from '../../firebase';
import { Plus, Minus, Trash2, Gift, ShoppingBag, Truck, Store, Pencil, Package, Sparkles, X } from 'lucide-react';
import HojaModal from '../../components/ui/HojaModal';
import MenuPuntos from '../../components/ui/MenuPuntos';
import { notificar, confirmar } from '../../components/ui/Notificaciones';
import { optimizarImg, IMAGEN_POR_DEFECTO, subirImagen, comprimirImagen } from '../../lib/cloudinary';
import BuscadorInventario from '../../components/ui/BuscadorInventario';

const COSTO_ENVIO = 10000;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pesos = (v) => `$${Math.round(num(v)).toLocaleString('es-CO')}`;
const stockDe = (p) => num(p?.udisponibles ?? p?.stock);

const FORM_CLIENTE = { nombre: '', apellido: '', telefono: '', correo: '', direccion: '', barrio: '', ciudad: '', quienrecibe: '', categoria: '' };

// Fuera del componente principal para que el campo no pierda el foco al escribir
function CampoCliente({ etiqueta, name, cliente, onCambiar, ...props }) {
  return (
    <label className="block"><span className="etiqueta">{etiqueta}</span><input name={name} value={cliente[name]} onChange={onCambiar} className="campo uppercase placeholder:normal-case" {...props} /></label>
  );
}

function Contador({ valor, onCambiar, min = 1 }) {
  return (
    <div className="flex items-center rounded-xl border-2 border-tinta-100 bg-white">
      <button type="button" onClick={() => onCambiar(Math.max(min, valor - 1))} className="grid h-8 w-8 place-items-center hover:bg-tinta-50" aria-label="Menos"><Minus className="h-3.5 w-3.5" /></button>
      <span className="w-7 text-center text-sm font-black text-tinta">{valor}</span>
      <button type="button" onClick={() => onCambiar(valor + 1)} className="grid h-8 w-8 place-items-center hover:bg-tinta-50" aria-label="Más"><Plus className="h-3.5 w-3.5" /></button>
    </div>
  );
}

/* ─────────────────────────── Formulario de combo ─────────────────────────── */
function FormularioCombo({ combo, inventario, onClose }) {
  const [nombre, setNombre] = useState(combo?.nombre || '');
  const [precio, setPrecio] = useState(combo?.precio ?? '');
  const [descripcion, setDescripcion] = useState(combo?.descripcion || '');
  const [imagen, setImagen] = useState(combo?.imagen || '');
  const [subiendo, setSubiendo] = useState(false);
  const [productos, setProductos] = useState(combo?.productos || []);
  const [guardando, setGuardando] = useState(false);

  const porId = useMemo(() => new Map(inventario.map((p) => [p.id, p])), [inventario]);
  const costo = productos.reduce((a, c) => a + num(porId.get(c.id)?.costo) * num(c.cantidad), 0);
  const precioNormal = productos.reduce((a, c) => a + num(porId.get(c.id)?.precio) * num(c.cantidad), 0);
  const unidades = productos.reduce((a, c) => a + num(c.cantidad), 0);
  const valorUnidad = unidades ? num(precio) / unidades : 0;

  const agregar = (p) => setProductos((lista) => lista.some((c) => c.id === p.id)
    ? lista.map((c) => (c.id === p.id ? { ...c, cantidad: c.cantidad + 1 } : c))
    : [...lista, { id: p.id, nombre: p.nombre, codigo: p.codigo || '', cantidad: 1 }]);

  const guardar = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) return notificar.aviso('Ponle un nombre al combo.');
    if (!productos.length) return notificar.aviso('Agrega al menos un producto del inventario.');
    if (!(num(precio) > 0)) return notificar.aviso('Escribe el valor de venta del combo.');
    setGuardando(true);
    const datos = {
      nombre: nombre.trim().toUpperCase(),
      descripcion: descripcion.trim(),
      imagen: imagen || '',
      precio: Math.round(num(precio)),
      costo: Math.round(costo),
      productos: productos.map(({ id, nombre: n, codigo, cantidad }) => ({ id, nombre: n, codigo: codigo || '', cantidad: num(cantidad) || 1 })),
      estado: combo?.estado || 'activo',
      actualizado: serverTimestamp(),
    };
    try {
      if (combo?.id) await updateDoc(doc(db, 'combos', combo.id), datos);
      else await addDoc(collection(db, 'combos'), { ...datos, createdAt: serverTimestamp() });
      notificar.exito(combo?.id ? 'Combo actualizado ✨' : '¡Combo creado! 🎁');
      onClose();
    } catch (error) {
      console.error(error);
      notificar.error('No se pudo guardar el combo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <HojaModal titulo={combo?.id ? 'Editar combo' : 'Nuevo combo'} subtitulo="Arma un combo con productos del inventario" icono={Gift} onClose={onClose} ancho="sm:max-w-2xl"
      pie={<button form="form-combo" type="submit" disabled={guardando || subiendo} className="btn-primario w-full py-3.5 text-base">{guardando ? 'Guardando…' : combo?.id ? 'Guardar cambios' : 'Crear combo'}</button>}>
      <form id="form-combo" onSubmit={guardar} className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="etiqueta">Nombre del combo *</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Combo regreso a clases" className="campo uppercase placeholder:normal-case" /></label>
          <label className="block"><span className="etiqueta">Valor de venta *</span><input type="number" inputMode="numeric" min="0" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="Ej. 45000" className="campo" /></label>
        </div>
        <label className="block"><span className="etiqueta">Descripción (opcional)</span><input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Ej. Ideal para regalo" className="campo" /></label>
        <div>
          <span className="etiqueta">Foto del combo (se ve en la página principal)</span>
          <div className="flex items-center gap-3">
            <span className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-lavanda-200 bg-lavanda-50 text-2xl">
              {imagen ? <img src={optimizarImg(imagen, 160)} alt="" className="h-full w-full object-cover" /> : '🎁'}
            </span>
            <div className="flex flex-wrap gap-2">
              <label className={`btn-suave cursor-pointer text-sm ${subiendo ? 'pointer-events-none opacity-60' : ''}`}>
                {subiendo ? 'Subiendo…' : imagen ? 'Cambiar foto' : 'Subir foto'}
                <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                  const archivo = e.target.files?.[0]; e.target.value = '';
                  if (!archivo) return;
                  setSubiendo(true);
                  try { setImagen(await subirImagen(await comprimirImagen(archivo, 1200))); } catch (err) { console.error(err); notificar.error('No se pudo subir la foto.'); } finally { setSubiendo(false); }
                }} />
              </label>
              {imagen && <button type="button" onClick={() => setImagen('')} className="text-sm font-bold text-rose-500">Quitar</button>}
            </div>
          </div>
          <p className="mt-1 text-[11px] text-tinta-300">Sin foto, la tienda muestra las fotos de los productos del combo.</p>
        </div>

        <div>
          <span className="etiqueta">Productos del combo *</span>
          <BuscadorInventario inventario={inventario} onElegir={agregar} />
          <ul className="mt-2 space-y-2">
            {productos.map((c) => {
              const p = porId.get(c.id);
              return (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl border-2 border-tinta-50 p-2">
                  <img src={optimizarImg(p?.img || IMAGEN_POR_DEFECTO, 80)} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-tinta">{c.nombre}</span>
                    <span className="block text-[11px] text-tinta-300">
                      <span className="font-mono text-lavanda-500">{c.codigo || p?.codigo || '—'}</span> · Costo {pesos(p?.costo)} · Stock {stockDe(p)}
                      {!p && <span className="ml-1 font-bold text-rose-500">· ya no está en el inventario</span>}
                    </span>
                  </span>
                  <Contador valor={c.cantidad} onCambiar={(v) => setProductos((l) => l.map((x) => (x.id === c.id ? { ...x, cantidad: v } : x)))} />
                  <button type="button" onClick={() => setProductos((l) => l.filter((x) => x.id !== c.id))} className="grid h-8 w-8 place-items-center rounded-xl text-rose-500 hover:bg-rose-50" aria-label="Quitar"><Trash2 className="h-4 w-4" /></button>
                </li>
              );
            })}
            {!productos.length && <li className="rounded-2xl border-2 border-dashed border-lavanda-200 p-4 text-center text-sm text-tinta-300">Busca productos arriba para agregarlos al combo 🪐</li>}
          </ul>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-3xl bg-lavanda-50 p-3 text-sm sm:grid-cols-4">
          <div><p className="text-[11px] text-tinta-300">Costo del combo</p><p className="font-bold text-tinta">{pesos(costo)}</p></div>
          <div><p className="text-[11px] text-tinta-300">Precio por separado</p><p className="font-bold text-tinta">{pesos(precioNormal)}</p></div>
          <div><p className="text-[11px] text-tinta-300">Ganancia</p><p className={`font-bold ${num(precio) - costo >= 0 ? 'text-menta-600' : 'text-rose-500'}`}>{pesos(num(precio) - costo)}</p></div>
          <div><p className="text-[11px] text-tinta-300">Valor por unidad</p><p className="font-bold text-lavanda-600">{pesos(valorUnidad)}</p></div>
          <p className="col-span-full text-[11px] text-tinta-500">Al enviar un pedido con este combo, cada unidad se descarga del inventario con un valor de <strong>{pesos(valorUnidad)}</strong> (valor del combo ÷ {unidades || 0} unidades).</p>
        </div>
      </form>
    </HojaModal>
  );
}

/* ─────────────────────────── Vista principal ─────────────────────────── */
export default function PedidosInternos({ inventario = [], modo = 'pedido', onVolver, onCreado, abrirNuevoCombo = false }) {
  // Los empleados pueden crear pedidos y usar combos, pero no crear, editar ni borrar combos ni ver costos
  const { esAdmin } = useSesionActual();
  const vista = modo;
  const [combos, setCombos] = useState([]);
  const [cargandoCombos, setCargandoCombos] = useState(true);
  // abrirNuevoCombo puede traer un combo armado en el simulador (sin id) para crearlo ya lleno
  const [comboEditando, setComboEditando] = useState(() => (abrirNuevoCombo ? (typeof abrirNuevoCombo === 'object' ? abrirNuevoCombo : {}) : null)); // null | {} | combo

  // Carrito interno
  const [lineas, setLineas] = useState([]); // { clave, tipo, id, nombre, precio, cantidad, codigo?, componentes? }
  const [tipoEntrega, setTipoEntrega] = useState('envio');
  const [costoEnvio, setCostoEnvio] = useState(COSTO_ENVIO);
  const [cliente, setCliente] = useState(FORM_CLIENTE);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => onSnapshot(collection(db, 'combos'), (snap) => {
    const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    lista.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
    setCombos(lista);
    setCargandoCombos(false);
  }, (error) => { console.error('Error al cargar combos:', error); setCargandoCombos(false); }), []);

  const porId = useMemo(() => new Map(inventario.map((p) => [p.id, p])), [inventario]);
  const combosActivos = combos.filter((c) => c.estado !== 'inactivo');

  const agregarProducto = (p) => setLineas((l) => {
    const clave = `p-${p.id}`;
    if (l.some((x) => x.clave === clave)) return l.map((x) => (x.clave === clave ? { ...x, cantidad: x.cantidad + 1 } : x));
    return [...l, { clave, tipo: 'producto', id: p.id, nombre: p.nombre, codigo: p.codigo || '', precio: num(p.precio), cantidad: 1 }];
  });
  const agregarCombo = (c) => setLineas((l) => {
    const clave = `c-${c.id}`;
    if (l.some((x) => x.clave === clave)) return l.map((x) => (x.clave === clave ? { ...x, cantidad: x.cantidad + 1 } : x));
    return [...l, { clave, tipo: 'combo', id: c.id, nombre: c.nombre, precio: num(c.precio), cantidad: 1, componentes: c.productos || [] }];
  });

  const subtotal = lineas.reduce((a, l) => a + num(l.precio) * l.cantidad, 0);
  // Envío nacional: lo cobra la transportadora (igual que en la tienda), por eso no suma costo
  const envio = tipoEntrega === 'envio' ? num(costoEnvio) : 0;
  const conDireccion = tipoEntrega !== 'tienda';
  const total = subtotal + envio;

  // Unidades que necesita el pedido por producto (sueltos + combos) para avisar si falta stock
  const faltantes = useMemo(() => {
    const necesita = new Map();
    for (const l of lineas) {
      if (l.tipo === 'producto') necesita.set(l.id, (necesita.get(l.id) || 0) + l.cantidad);
      else for (const c of l.componentes) necesita.set(c.id, (necesita.get(c.id) || 0) + num(c.cantidad) * l.cantidad);
    }
    return [...necesita.entries()]
      .map(([id, cant]) => ({ id, cant, p: porId.get(id) }))
      .filter(({ cant, p }) => !p || cant > stockDe(p));
  }, [lineas, porId]);

  const cambiarCliente = (e) => setCliente({ ...cliente, [e.target.name]: e.target.value.toUpperCase() });

  const crearPedido = async (e) => {
    e.preventDefault();
    if (!lineas.length) return notificar.aviso('Agrega productos o combos al pedido.');
    if (lineas.some((l) => l.tipo === 'combo' && ajustarGeneros(l.generos, l.cantidad).some((g) => !g))) return notificar.aviso('Elige para quién es cada combo: niña, niño o surtido 👧👦🌈');
    if (faltantes.length) {
      const seguir = await confirmar({
        titulo: 'Hay productos sin stock suficiente',
        mensaje: `${faltantes.map(({ p, cant }) => `${p?.nombre || 'Producto eliminado'} (pide ${cant}, hay ${stockDe(p)})`).join(', ')}. ¿Crear el pedido de todas formas?`,
        textoConfirmar: 'Sí, crear',
        peligro: true,
      });
      if (!seguir) return;
    }
    setEnviando(true);
    const pedido = {
      id: Date.now(),
      origen: 'interno',
      fechaCreacion: serverTimestamp(),
      fecha: new Date().toLocaleDateString('es-CO'),
      // Fuera de Bogotá va por transportadora: al enviarlo se pide la foto de la guía
      tipoEntrega: tipoEntrega === 'envio' && cliente.ciudad && !/bogot/i.test(cliente.ciudad) ? 'nacional' : tipoEntrega,
      ...(tipoEntrega === 'nacional' ? { envioPorTransportadora: true } : {}),
      costoEnvio: envio,
      nombre: cliente.nombre,
      apellido: cliente.apellido,
      telefono: cliente.telefono,
      correo: cliente.correo,
      direccion: conDireccion ? cliente.direccion : 'RECOGE EN TIENDA',
      barrio: conDireccion ? (cliente.barrio || (tipoEntrega === 'nacional' ? cliente.ciudad : '')) : 'RECOGE EN TIENDA',
      ciudad: conDireccion ? (cliente.ciudad || (tipoEntrega === 'envio' ? 'BOGOTÁ' : '')) : 'RECOGE EN TIENDA',
      quienrecibe: cliente.quienrecibe,
      categoria: cliente.categoria || 'PEDIDO INTERNO',
      productos: lineas.map((l) => (l.tipo === 'combo'
        ? { tipo: 'combo', comboId: l.id, name: l.nombre.toUpperCase(), quantity: l.cantidad, price: num(l.precio), generos: ajustarGeneros(l.generos, l.cantidad), componentes: l.componentes.map(({ id, nombre, codigo, cantidad }) => ({ id, nombre, codigo: codigo || '', cantidad: num(cantidad) || 1 })) }
        : { inventarioId: l.id, codigo: l.codigo || '', name: String(l.nombre).toUpperCase(), quantity: l.cantidad, price: num(l.precio) })),
      cantidadPartidas: lineas.reduce((a, l) => a + l.cantidad, 0),
      precio: total,
      estado: 'recibido',
      estadoventa: 'venta',
    };
    try {
      const { numero } = await crearPedidoNumerado(db, { runTransaction, doc, collection, addDoc }, pedido);
      notificar.exito(`¡Pedido interno ${numero} creado! Lo encuentras en Pedidos › Recibidos 🪐`);
      // La página de reseñas ya puede decirle al cliente en qué va su pedido
      setDoc(doc(db, COLECCION_ACCESO, numero), { ...accesoDePedido({ ...pedido, numero }), fecha: serverTimestamp() }, { merge: true }).catch(() => {});
      // Factura al correo del cliente (si lo tiene)
      const fotos = Object.fromEntries(lineas.map((l) => [l.id, l.imagen || l.img || '']));
      correosPedidoNuevo({ ...pedido, numero, productos: pedido.productos.map((l) => ({ ...l, imagen: fotos[l.inventarioId || l.comboId] || '' })) }, { aviso: false });
      onCreado?.();
      setLineas([]);
      setCliente(FORM_CLIENTE);
      setTipoEntrega('envio');
      setCostoEnvio(COSTO_ENVIO);
    } catch (error) {
      console.error(error);
      notificar.error('No se pudo crear el pedido interno.');
    } finally {
      setEnviando(false);
    }
  };

  const eliminarCombo = async (c) => {
    const ok = await confirmar({ titulo: '¿Eliminar combo?', mensaje: `"${c.nombre}" dejará de estar disponible. Los pedidos que ya lo tienen no cambian.`, textoConfirmar: 'Sí, eliminar', peligro: true });
    if (!ok) return;
    try { await deleteDoc(doc(db, 'combos', c.id)); notificar.exito('Combo eliminado'); } catch { notificar.error('No se pudo eliminar el combo.'); }
  };
  // "Siempre disponible": el combo se vende en la tienda aunque le falten productos.
  // Apagado, depende de que haya unidades de todos sus productos.
  const alternarSiempre = async (c) => {
    const nuevo = !c.siempreDisponible;
    try {
      await updateDoc(doc(db, 'combos', c.id), { siempreDisponible: nuevo });
      notificar.exito(nuevo ? `"${c.nombre}" siempre disponible en la tienda ✨` : `"${c.nombre}" ahora depende del inventario`);
    } catch { notificar.error('No se pudo actualizar el combo.'); }
  };
  const alternarCombo = async (c) => {
    try { await updateDoc(doc(db, 'combos', c.id), { estado: c.estado === 'inactivo' ? 'activo' : 'inactivo' }); } catch { notificar.error('No se pudo actualizar el combo.'); }
  };

  return (
    <div className="scroll-suave flex flex-1 flex-col overflow-y-auto bg-white">
      {/* Encabezado */}
      <div className="relative shrink-0 overflow-hidden bg-galaxia px-4 py-5 text-white sm:px-6">
        <span className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-lavanda-400/30 blur-2xl" />
        {onVolver && (
          <button onClick={onVolver} className="relative mb-2 inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20">← Volver a pedidos</button>
        )}
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-lavanda-200"><Sparkles className="h-3.5 w-3.5" /> Cosmos Cute · {vista === 'combos' ? 'inventario' : 'pedidos'}</p>
        <h2 className="mt-1 flex items-center gap-2 font-display text-2xl font-bold">{vista === 'combos' ? <><Gift className="h-6 w-6" /> Combos ({combos.length})</> : <><ShoppingBag className="h-6 w-6" /> Crear pedido nuevo</>}</h2>
        <p className="text-sm text-lavanda-100/80">{vista === 'combos' ? 'Arma combos con productos del inventario y véndelos con su propio precio.' : 'Crea un pedido a nombre de la tienda (WhatsApp, venta en persona, regalos…).'}</p>
      </div>

      {vista === 'combos' ? (
        <div className="p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-sm text-tinta-500">Cada combo tiene su propio valor. Al <strong>enviar</strong> el pedido, cada producto del combo se descarga con su parte del valor.</p>
            {esAdmin && <button onClick={() => setComboEditando({})} className="btn-primario shrink-0 py-2.5 text-sm"><Plus className="h-4 w-4" /> Nuevo combo</button>}
          </div>
          {cargandoCombos ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="esqueleto h-40" />)}</div>
          ) : combos.length === 0 ? (
            <div className="rounded-4xl border-2 border-dashed border-lavanda-200 py-14 text-center">
              <p className="text-4xl">🎁</p>
              <p className="mt-2 font-display font-semibold text-tinta">Aún no hay combos</p>
              <p className="text-sm text-tinta-300">Crea el primero con productos del inventario.</p>
            </div>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {combos.map((c) => {
                const unidades = (c.productos || []).reduce((a, x) => a + num(x.cantidad), 0);
                const inactivo = c.estado === 'inactivo';
                // Cuántos combos alcanzan con el inventario actual
                const alcanzan = (c.productos || []).length ? Math.min(...c.productos.map((x) => { const p = porId.get(x.id); return p ? Math.floor(Math.max(0, stockDe(p) - num(p.reservado)) / Math.max(1, num(x.cantidad))) : 0; })) : 0;
                const siempre = c.siempreDisponible === true;
                return (
                  <li key={c.id} className={`rounded-3xl border-2 p-4 transition ${inactivo ? 'border-tinta-50 bg-tinta-50/40 opacity-70' : 'border-lavanda-100 bg-white hover:border-lavanda-300'}`}>
                    <div className="flex items-start gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-lavanda-100 text-lavanda-600"><Gift className="h-5 w-5" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-tinta">{c.nombre}</p>
                        <p className="text-[11px] text-tinta-300">{unidades} unidades · {inactivo ? 'Inactivo' : 'Activo'}</p>
                      </div>
                      <MenuPuntos acciones={[
                        ...(esAdmin ? [
                          { texto: 'Editar', icono: Pencil, onClick: () => setComboEditando(c) },
                          { texto: inactivo ? 'Activar' : 'Desactivar', icono: Package, onClick: () => alternarCombo(c) },
                          { separador: true },
                          { texto: 'Eliminar', icono: Trash2, peligro: true, onClick: () => eliminarCombo(c) },
                        ] : []),
                      ]} />
                    </div>
                    {!inactivo && (
                      <div className={`mt-3 flex items-center gap-3 rounded-2xl px-3 py-2 ${siempre ? 'bg-menta-50' : alcanzan > 0 ? 'bg-lavanda-50' : 'bg-rose-50'}`}>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-tinta">Siempre disponible</p>
                          <p className="text-[11px] leading-snug text-tinta-400">
                            {siempre ? 'Se vende en la tienda aunque falten productos.' : alcanzan > 0 ? `Según inventario: alcanzan ${alcanzan}.` : 'Según inventario: sale agotado (faltan productos).'}
                          </p>
                        </div>
                        <button type="button" role="switch" aria-checked={siempre} aria-label="Siempre disponible en la tienda" disabled={!esAdmin} onClick={() => alternarSiempre(c)}
                          className={`relative h-7 w-12 shrink-0 rounded-full border-2 border-tinta transition disabled:opacity-50 ${siempre ? 'bg-menta-500' : 'bg-tinta-100'}`}>
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${siempre ? 'left-[22px]' : 'left-0.5'}`} />
                        </button>
                      </div>
                    )}
                    <ul className="mt-3 space-y-1 text-xs text-tinta-500">
                      {(c.productos || []).map((x) => <li key={x.id} className="flex justify-between gap-2"><span className="truncate">{x.cantidad}× {x.nombre}</span><span className="shrink-0 font-mono text-lavanda-500">{x.codigo}</span></li>)}
                    </ul>
                    <div className="mt-3 flex items-end justify-between border-t border-tinta-50 pt-2">
                      <span className="text-[11px] text-tinta-300">{esAdmin && <>Costo {pesos(c.costo)} · </>}{pesos(unidades ? num(c.precio) / unidades : 0)} c/u</span>
                      <span className="font-display text-lg font-bold text-lavanda-600">{pesos(c.precio)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <form onSubmit={crearPedido} className="grid shrink-0 grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Productos y combos */}
          <section className="min-w-0 space-y-4">
            <div>
              <p className="etiqueta">1 · Agrega productos o combos</p>
              <BuscadorInventario inventario={inventario} onElegir={agregarProducto} combos={combosActivos} onElegirCombo={agregarCombo} placeholder="Buscar producto, código o combo…" />
            </div>
            {combosActivos.length > 0 && (
              <div>
                <p className="etiqueta">o agrega un combo</p>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {combosActivos.map((c) => (
                    <button type="button" key={c.id} onClick={() => agregarCombo(c)} className="flex shrink-0 items-center gap-2 rounded-2xl border-2 border-lavanda-100 bg-lavanda-50 px-3 py-2 text-left transition hover:border-lavanda-300">
                      <Gift className="h-4 w-4 text-lavanda-500" />
                      <span><span className="block max-w-[160px] truncate text-xs font-bold text-tinta">{c.nombre}</span><span className="block text-[11px] font-bold text-lavanda-600">{pesos(c.precio)}</span></span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <ul className="space-y-2">
              {lineas.map((l) => {
                const p = l.tipo === 'producto' ? porId.get(l.id) : null;
                return (
                  <li key={l.clave} className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-tinta-50 p-2.5">
                    {l.tipo === 'combo'
                      ? <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-lavanda-100 text-lavanda-600"><Gift className="h-5 w-5" /></span>
                      : <img src={optimizarImg(p?.img || IMAGEN_POR_DEFECTO, 96)} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-tinta">{l.nombre}</span>
                      <span className="block truncate text-[11px] text-tinta-300">
                        {l.tipo === 'combo'
                          ? `🎁 Combo · ${l.componentes.map((c) => `${c.cantidad}× ${c.nombre}`).join(' · ')}`
                          : <><span className="font-mono text-lavanda-500">{l.codigo || '—'}</span> · Stock {stockDe(p)}</>}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-xs text-tinta-500">
                        $<input type="number" min="0" value={l.precio} onChange={(e) => setLineas((ls) => ls.map((x) => (x.clave === l.clave ? { ...x, precio: num(e.target.value) } : x)))} className="w-24 rounded-lg border border-tinta-100 px-1.5 py-0.5 font-bold text-tinta focus:border-lavanda-400 focus:outline-none" aria-label="Precio unitario" /> c/u
                      </span>
                    </span>
                    <div className="flex flex-col items-end gap-1.5">
                      <Contador valor={l.cantidad} onCambiar={(v) => setLineas((ls) => ls.map((x) => (x.clave === l.clave ? { ...x, cantidad: v } : x)))} />
                      <span className="text-sm font-bold text-tinta">{pesos(l.precio * l.cantidad)}</span>
                    </div>
                    <button type="button" onClick={() => setLineas((ls) => ls.filter((x) => x.clave !== l.clave))} className="grid h-8 w-8 shrink-0 place-items-center self-start rounded-xl text-rose-500 hover:bg-rose-50" aria-label="Quitar"><X className="h-4 w-4" /></button>
                    {l.tipo === 'combo' && <div className="w-full"><SelectorGenero generos={l.generos} cantidad={l.cantidad} compacto resaltar onCambiar={(g) => setLineas((ls) => ls.map((x) => (x.clave === l.clave ? { ...x, generos: g } : x)))} /></div>}
                  </li>
                );
              })}
              {!lineas.length && (
                <li className="rounded-3xl border-2 border-dashed border-lavanda-200 py-10 text-center">
                  <p className="text-3xl">🛍️</p>
                  <p className="mt-1 text-sm text-tinta-300">El pedido está vacío. Busca productos o elige un combo.</p>
                </li>
              )}
            </ul>
            {faltantes.length > 0 && (
              <p className="rounded-2xl bg-durazno-50 p-3 text-xs font-semibold text-durazno-500">⚠️ Sin stock suficiente: {faltantes.map(({ p, cant }) => `${p?.nombre || 'producto eliminado'} (pide ${cant}, hay ${stockDe(p)})`).join(' · ')}</p>
            )}
          </section>

          {/* Datos y resumen (igual al pedido de la tienda) */}
          <section className="min-w-0 space-y-4 lg:sticky lg:top-0 lg:self-start">
            <div>
              <p className="etiqueta">2 · Entrega</p>
              <div className="grid grid-cols-3 gap-2">
                {[['envio', 'Domicilio', Truck, 'Bogotá'], ['nacional', 'Nacional', Package, 'Transportadora'], ['tienda', 'Recoger', Store, 'En tienda']].map(([id, texto, Icono, sub]) => (
                  <button key={id} type="button" onClick={() => setTipoEntrega(id)} className={`flex flex-col items-center gap-0.5 rounded-2xl border-2 px-1.5 py-2 text-center text-sm font-bold leading-tight transition sm:flex-row sm:gap-2 sm:p-2.5 sm:text-left ${tipoEntrega === id ? 'border-tinta bg-lavanda-50 text-tinta shadow-sticker-sm' : 'border-tinta-100 text-tinta-500 hover:border-tinta-300'}`}>
                    <Icono className="h-4 w-4 shrink-0 text-lavanda-500" />
                    <span>{texto}<span className="block text-[10px] font-semibold text-tinta-300">{sub}</span></span>
                  </button>
                ))}
              </div>
              {tipoEntrega === 'nacional' && (
                <p className="mt-2 rounded-2xl bg-cielo-100 px-3 py-2 text-xs text-tinta-600">📦 Envío por transportadora a cualquier ciudad de Colombia. El envío lo cobra la transportadora al cliente; al marcarlo como enviado se pide la foto de la guía.</p>
              )}
              {tipoEntrega === 'envio' && (
                <label className="mt-2 block"><span className="etiqueta">Costo del domicilio</span><input type="number" min="0" value={costoEnvio} onChange={(e) => setCostoEnvio(e.target.value)} className="campo" /></label>
              )}
            </div>

            <div className="space-y-3">
              <p className="etiqueta">3 · Datos de quien recibe</p>
              <EscanerCliente onDatos={(d) => {
                // Solo se llenan los datos encontrados; lo que ya estaba escrito y no se encontró se conserva
                setCliente((f) => {
                  const nuevo = { ...f };
                  ['nombre', 'apellido', 'telefono', 'direccion', 'barrio', 'ciudad', 'quienrecibe'].forEach((k) => { if (d[k]) nuevo[k] = String(d[k]).toUpperCase(); });
                  if (d.correo) nuevo.correo = d.correo;
                  return nuevo;
                });
                // Con dirección: fuera de Bogotá va por transportadora, en Bogotá a domicilio
                if (d.direccion) setTipoEntrega(d.ciudad && !/bogot/i.test(d.ciudad) ? 'nacional' : 'envio');
              }} />
              <div className="grid grid-cols-2 gap-3">
                <CampoCliente cliente={cliente} onCambiar={cambiarCliente} etiqueta="Nombre *" name="nombre" required placeholder="Ej. Laura" />
                <CampoCliente cliente={cliente} onCambiar={cambiarCliente} etiqueta="Apellido" name="apellido" placeholder="Ej. Pérez" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <CampoCliente cliente={cliente} onCambiar={cambiarCliente} etiqueta="Teléfono" name="telefono" type="tel" inputMode="tel" placeholder="3001234567" />
                <CampoCliente cliente={cliente} onCambiar={cambiarCliente} etiqueta="Correo" name="correo" type="email" placeholder="opcional" />
              </div>
              {conDireccion && (
                <>
                  <CampoDireccion etiqueta="Dirección *" name="direccion" required placeholder="Ej. Calle 23 #23-09" value={cliente.direccion} onChange={cambiarCliente} ciudad={cliente.ciudad} onElegir={(d) => setCliente((f) => ({ ...f, direccion: d.direccion, barrio: d.barrio || f.barrio, ciudad: d.ciudad || f.ciudad }))} />
                  <div className="grid grid-cols-2 gap-3">
                    <CampoCliente cliente={cliente} onCambiar={cambiarCliente} etiqueta="Barrio" name="barrio" placeholder="Ej. Rosales" />
                    <CampoCliente cliente={cliente} onCambiar={cambiarCliente} etiqueta={tipoEntrega === 'nacional' ? 'Ciudad *' : 'Ciudad'} name="ciudad" required={tipoEntrega === 'nacional'} placeholder={tipoEntrega === 'nacional' ? 'Ej. Medellín' : 'Bogotá'} />
                  </div>
                </>
              )}
              <div className="grid grid-cols-2 gap-3">
                <CampoCliente cliente={cliente} onCambiar={cambiarCliente} etiqueta="¿Quién recibe?" name="quienrecibe" placeholder="Titular / familiar" />
                <CampoCliente cliente={cliente} onCambiar={cambiarCliente} etiqueta="Motivo / nota" name="categoria" placeholder="Ej. Evento, regalo…" />
              </div>
            </div>

            <div className="space-y-1.5 rounded-3xl border-2 border-tinta bg-papel p-4 text-sm shadow-sticker-sm">
              <div className="flex justify-between text-tinta-500"><span>Subtotal</span><span className="font-bold">{pesos(subtotal)}</span></div>
              {tipoEntrega === 'nacional'
                ? <div className="flex justify-between text-tinta-500"><span>Envío nacional</span><span className="font-bold">Lo cobra la transportadora</span></div>
                : <div className="flex justify-between text-tinta-500"><span>Domicilio <span className="text-[11px] text-tinta-300">(no suma a estadísticas)</span></span><span className="font-bold">{envio ? pesos(envio) : 'Gratis'}</span></div>}
              <div className="flex items-end justify-between border-t border-tinta-100 pt-2"><span className="font-display font-semibold text-tinta">Total</span><span className="font-display text-2xl font-bold text-tinta">{pesos(total)}</span></div>
              <button type="submit" disabled={enviando || !lineas.length} className="btn-primario mt-2 w-full py-3.5 text-base">{enviando ? 'Creando pedido…' : 'Crear pedido interno'}</button>
              <p className="text-center text-[11px] text-tinta-300">Aparecerá en Pedidos › Recibidos con la etiqueta “Interno”.</p>
            </div>
          </section>
        </form>
      )}

      {comboEditando && <FormularioCombo combo={comboEditando.id || comboEditando.productos ? comboEditando : null} inventario={inventario} onClose={() => setComboEditando(null)} />}
    </div>
  );
}

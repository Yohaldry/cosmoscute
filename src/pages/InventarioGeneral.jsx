import React, { useState } from "react";
import CapaModal from '../components/ui/CapaModal';
import { updateDoc, deleteDoc, doc, addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { optimizarImg } from "../lib/cloudinary";
import { notificar, confirmar } from "../components/ui/Notificaciones";
import MenuPuntos from "../components/ui/MenuPuntos";
import ModalAutorizacion from "../components/ui/Autorizacion";
import { useSesionActual } from "../lib/auth";
import PanelProducto from "./inventario/PanelProducto";
import FormularioProducto, { precioConDescuento } from "./inventario/FormularioProducto";
import { asignarCodigosFaltantes } from "../lib/inventario";
import { Eye, Pencil, ArrowUpCircle, ArrowDownCircle, History, Trash2, Hash, Printer } from "lucide-react";
import { imprimirReporte } from "../lib/reporte";
const FILAS_POR_PAGINA = 60;
const unidadesDe = (p) => Number(p?.udisponibles ?? p?.stockactual ?? 0) || 0;
export const POCAS_UNIDADES = 3;
/** Precio de venta; si tiene descuento muestra el precio final y el anterior tachado. */
function PrecioFinal({ item }) {
  const precio = Number(item.precio || 0);
  const pct = Number(item.porcentajeDescuento || 0);
  if (pct <= 0) return <span>${precio.toLocaleString("es-CO")}</span>;
  return (
    <span className="inline-flex flex-col leading-tight">
      <span>${precioConDescuento(precio, pct).toLocaleString("es-CO")}</span>
      <span className="text-[10px] font-semibold text-tinta-300"><s>${precio.toLocaleString("es-CO")}</s> −{pct}%</span>
    </span>
  );
}
/** Aviso según las unidades: agotado, pocas unidades o nada. */
export function AvisoStock({ producto, className = "" }) {
  const u = unidadesDe(producto);
  // Unidades apartadas por pedidos de la tienda que aún no se cobran
  const apartadas = Math.max(0, Number(producto?.reservado) || 0);
  const libres = u - apartadas;
  // Unidades que se deben por combos "siempre disponible" que salieron sin stock
  const debidas = Math.max(0, Number(producto?.udebidas) || 0);
  const chipDebidas = debidas > 0 && <span className={`inline-flex items-center gap-1 rounded-full bg-durazno-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-durazno-500 ${className}`} title="Unidades que se deben por combos vendidos sin stock: se cubren con la próxima carga">🧾 Debe {debidas}</span>;
  const chipApartadas = apartadas > 0 && <span className={`inline-flex items-center gap-1 rounded-full bg-lavanda-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-lavanda-700 ${className}`} title="Apartadas por pedidos de la tienda sin cobrar">🔒 {apartadas} apartada{apartadas === 1 ? '' : 's'}</span>;
  if (u <= 0) return <>{chipDebidas}<span className={`inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white ${className}`}>Agotado · Sold out</span></>;
  if (libres <= 0) return <>{chipDebidas}{chipApartadas}<span className={`inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white ${className}`}>Agotado en la web</span></>;
  if (libres <= POCAS_UNIDADES) return <>{chipDebidas}{chipApartadas}<span className={`inline-flex items-center gap-1 rounded-full bg-limon-200 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-tinta ${className}`}>⚠️ Pocas unidades</span></>;
  return chipDebidas || chipApartadas ? <>{chipDebidas}{chipApartadas}</> : null;
}

/** Unidades de cada color del producto (bolita del color + unidades; en rojo si se acabó). */
export function ColoresStock({ producto, className = "" }) {
  const colores = Array.isArray(producto?.colores) ? producto.colores.filter((c) => c?.nombre) : [];
  if (!colores.length) return null;
  return (
    <span className={`flex flex-wrap gap-1 ${className}`}>
      {colores.map((c) => {
        const u = Number(c.udisponibles) || 0;
        return (
          <span key={c.nombre} title={`${c.nombre}: ${u} unidades`} className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold ${u > 0 ? 'border-tinta-100 bg-white text-tinta-600' : 'border-rose-200 bg-rose-50 text-rose-500 line-through'}`}>
            <span className="h-2.5 w-2.5 rounded-full border border-tinta/20" style={{ background: c.hex || '#c4b5fd' }} />{c.nombre} {u}
          </span>
        );
      })}
    </span>
  );
}

export default function InventarioGeneral({
  onNuevoCombo,
  inventario,
  productosBingo,
  categorias,
  triggerSuccessAlert,
  triggerErrorAlert
}) {
  // Los empleados no ven costos ni márgenes y no pueden crear, editar, borrar ni activar/desactivar productos
  const { esAdmin, usuario } = useSesionActual();
  const [searchTerm, setSearchTerm] = useState("");
  // Renderizado progresivo de la tabla: se pintan pocas filas y se amplía bajo demanda
  const [filasVisibles, setFilasVisibles] = useState(FILAS_POR_PAGINA);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [detailImgIndex, setDetailImgIndex] = useState(0);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItemData, setEditingItemData] = useState(null);
  // Panel propio de cada producto (cargo, descargo, historial)
  const [panelProducto, setPanelProducto] = useState(null); // { id, pestana }
  const [asignandoCodigos, setAsignandoCodigos] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ nombre: "", categoria: "", costo: 0, stockactual: 0 });
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null, name: "", isMultiple: false });

  // Modal del "Ojito" para ver detalles completos
  const [detailModal, setDetailModal] = useState({ isOpen: false, item: null });


  // Filtrado ultra seguro con React.memo para optimizar la búsqueda en tiempo real
  const filteredInventario = React.useMemo(() => {
    if (!Array.isArray(inventario)) return [];
    if (!searchTerm.trim()) return inventario;

    const term = searchTerm.toLowerCase().trim();

    return inventario.filter(item => {
      const nombreItem = (item.nombre || item.productos || "").toLowerCase();
      const categoriaItem = (item.categoria || "").toLowerCase();
      const id = (item.id || "").toLowerCase();
      const codigoItem = (item.codigo || "").toLowerCase();

      return nombreItem.includes(term) || categoriaItem.includes(term) || id.includes(term) || codigoItem.includes(term);
    });
  }, [inventario, searchTerm]);

  // Al cambiar la búsqueda se vuelve a la primera "página"
  React.useEffect(() => { setFilasVisibles(FILAS_POR_PAGINA); }, [searchTerm]);

  // Reporte imprimible del inventario (con la búsqueda aplicada); el empleado no ve costos
  const imprimirInventario = () => {
    const lista = [...filteredInventario].sort((a, b) => String(a.categoria || "").localeCompare(String(b.categoria || "")) || String(a.nombre || "").localeCompare(String(b.nombre || "")));
    const $ = (v) => `$${Math.round(Number(v) || 0).toLocaleString("es-CO")}`;
    const precioFinal = (it) => { const pct = Number(it.porcentajeDescuento || 0); return pct > 0 ? precioConDescuento(Number(it.precio || 0), pct) : Number(it.precio || 0); };
    const unidades = lista.reduce((a, it) => a + unidadesDe(it), 0);
    const valorCosto = lista.reduce((a, it) => a + unidadesDe(it) * Number(it.costo || 0), 0);
    const valorVenta = lista.reduce((a, it) => a + unidadesDe(it) * precioFinal(it), 0);
    imprimirReporte({
      titulo: "Inventario general",
      lineas: [searchTerm.trim() ? `Búsqueda: “${searchTerm.trim()}”` : "Todos los productos"],
      horizontal: esAdmin,
      bloques: [
        { tipo: "resumen", datos: [["Productos", String(lista.length)], ["Unidades", unidades.toLocaleString("es-CO")], ["Agotados", String(lista.filter((it) => unidadesDe(it) <= 0).length), "mal"],
          ...(esAdmin ? [["Valor a costo", $(valorCosto)], ["Valor a precio de venta", $(valorVenta), "ok"]] : [])] },
        {
          tipo: "tabla",
          columnas: ["Código", "Producto", "Categoría", ...(esAdmin ? [{ t: "Costo", der: true }] : []), { t: "Precio", der: true }, { t: "Stock", der: true }, { t: "Vendidas", der: true }],
          filas: lista.map((it) => {
            const colores = Array.isArray(it.colores) ? it.colores.filter((c) => c?.nombre) : [];
            const stock = unidadesDe(it);
            return [it.codigo || "", { t: it.nombre || it.productos || "Producto", nota: colores.map((c) => `${c.nombre}: ${Number(c.udisponibles || 0)}`).join(" · ") },
              it.categoria || "", ...(esAdmin ? [$(it.costo)] : []), $(precioFinal(it)), { t: String(stock), clase: stock <= 0 ? "mal" : stock <= POCAS_UNIDADES ? "sobra" : "", b: true }, String(it.uvendidas ?? 0)];
          }),
          total: ["", `${lista.length} productos`, "", ...(esAdmin ? [""] : []), "", unidades.toLocaleString("es-CO"), ""],
        },
      ],
    });
  };

  // Manejar selección de todos los elementos filtrados
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(filteredInventario.map(item => item.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleEstadoDirecto = async (item) => {
  if (!esAdmin) return notificar.aviso("Solo el administrador puede activar o desactivar productos.");
  try {
    // Calculamos el estado actual real
    const isActivoActual = 
      item.estado === true || 
      item.activo === true || 
      String(item.estado || "").toLowerCase() === "activo" || 
      String(item.estado || "").toLowerCase() === "true" || 
      item.estado === 1;

    // Invertimos el valor para guardarlo al contrario
    const nuevoEstado = !isActivoActual;

    const productoRef = doc(db, "inventario", item.id);
    await updateDoc(productoRef, { estado: nuevoEstado });
    
    // Si no usas onSnapshot y necesitas refrescar localmente, puedes actualizar tu estado aquí
  } catch (error) {
    console.error("Error al cambiar estado directo:", error);
  }
};

  const handleSelectOne = (id) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(item => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  // Abrir el formulario de edición del producto
  const startEditing = (item) => {
    setEditingItemData(item);
    setIsEditModalOpen(true);
  };

  // Guardar cambios de edición en línea (Fallback por compatibilidad)
  const saveEditing = async (id) => {
    try {
      const costoNum = Number(editForm.costo) || 0;
      const precioCalculado = costoNum / 0.50;

      const docRef = doc(db, "inventario", id);
      await updateDoc(docRef, {
        nombre: editForm.nombre,
        categoria: editForm.categoria,
        costo: String(costoNum),
        precio: precioCalculado,
        udisponibles: String(editForm.stockactual) || "0"
      });
      setEditingId(null);
      triggerSuccessAlert("¡Producto de inventario actualizado!");
    } catch (error) {
      console.error("Error al actualizar inventario:", error);
      triggerErrorAlert("Error al actualizar el producto.");
    }
  };

  

  // Enviar múltiples productos seleccionados al Bingo de forma masiva
 

  // Solicitar eliminación de inventario (individual o múltiple)
  const confirmDelete = (target, isMultiple = false) => {
    if (isMultiple) {
      // Validar si alguno de los seleccionados existe en el bingo
      const hayEnBingo = target.some(id => {
        const item = inventario.find(i => i.id === id);
        if (!item) return false;
        const itemName = (item.nombre || item.productos || "").toLowerCase().trim();
        const bingoItem = productosBingo.find(
          p => (p.nombre || "").toLowerCase().trim() === itemName
        );
        return !!bingoItem; // Retorna true si existe en el bingo
      });

      if (hayEnBingo) {
        triggerErrorAlert("Primero saca el producto del bingo");
        return; // Frena totalmente
      }

      setDeleteModal({ isOpen: true, id: target, name: `${target.length} productos seleccionados`, isMultiple: true });
    } else {
      const item = inventario.find(i => i.id === target);
      if (!item) return;

      const itemName = (item.nombre || item.productos || "").toLowerCase().trim();
      const bingoItem = productosBingo.find(
        p => (p.nombre || "").toLowerCase().trim() === itemName
      );

      // 👉 REGLA ESTRICTA: Si el producto está registrado en el bingo, se bloquea la eliminación
      if (bingoItem) {
        triggerErrorAlert("Primero saca el producto del bingo");
        return; // Frena y no abre el modal
      }

      setDeleteModal({ isOpen: true, id: target, name: item?.nombre || item?.productos || "este producto", isMultiple: false });
    }
  };

  const sinCodigo = (inventario || []).filter((p) => !p.codigo).length;
  const productoDelPanel = panelProducto ? (inventario || []).find((p) => p.id === panelProducto.id) : null;

  const asignarCodigos = async () => {
    const ok = await confirmar({
      titulo: "¿Asignar códigos?",
      mensaje: `Se asignará un código a ${sinCodigo} ${sinCodigo === 1 ? "producto" : "productos"} según su categoría, continuando la numeración (ej. CCU-PAP-0001). Los códigos que ya existen no cambian.`,
      textoConfirmar: "Sí, asignar",
    });
    if (!ok) return;
    setAsignandoCodigos(true);
    try {
      const hechos = await asignarCodigosFaltantes(inventario, categorias);
      notificar.exito(`Se asignaron ${hechos.length} códigos ✨`);
    } catch (error) {
      console.error(error);
      notificar.error("No se pudieron asignar los códigos");
    } finally {
      setAsignandoCodigos(false);
    }
  };

  const accionesProducto = (item) => [
    { texto: "Ver detalle", icono: Eye, onClick: () => setDetailModal({ isOpen: true, item }) },
    ...(esAdmin ? [{ texto: "Editar", icono: Pencil, onClick: () => startEditing(item) }] : []),
    { separador: true },
    { texto: "Cargo (+)", icono: ArrowUpCircle, tono: "bg-menta-50 text-menta-600", onClick: () => setPanelProducto({ id: item.id, pestana: "carga" }) },
    { texto: "Descargo (−)", icono: ArrowDownCircle, tono: "bg-durazno-50 text-durazno-500", onClick: () => setPanelProducto({ id: item.id, pestana: "descargo" }) },
    { texto: "Historial", icono: History, onClick: () => setPanelProducto({ id: item.id, pestana: "historial" }) },
    ...(esAdmin ? [{ separador: true }, { texto: "Eliminar", icono: Trash2, peligro: true, onClick: () => confirmDelete(item.id, false) }] : []),
  ];

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-white">
      {sinCodigo > 0 && esAdmin && (
        <div className="mx-3 mt-3 flex flex-col gap-2 rounded-2xl border-2 border-dashed border-lavanda-300 bg-lavanda-50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm font-bold text-lavanda-600"><Hash className="h-4 w-4 shrink-0" /> {sinCodigo} {sinCodigo === 1 ? "producto no tiene" : "productos no tienen"} código todavía.</p>
          <button onClick={asignarCodigos} disabled={asignandoCodigos} className="btn-primario py-2 text-sm">{asignandoCodigos ? "Asignando…" : "Asignar códigos"}</button>
        </div>
      )}
      <div className="p-3 sm:p-4 border-b border-tinta-100 bg-papel-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {esAdmin && (
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="btn-primario py-2.5 text-sm"
          >
            <span className="text-base font-extrabold">+</span> Nuevo producto
          </button>
          )}
          {onNuevoCombo && (
            <button onClick={onNuevoCombo} className="btn-secundario py-2.5 text-sm">🎁 Nuevo combo</button>
          )}
          <button type="button" onClick={imprimirInventario} className="btn-suave py-2.5 text-sm" title="Imprimir o guardar en PDF"><Printer className="h-4 w-4" /> Imprimir</button>
          <div className="text-xs font-bold text-tinta-300">
            {(inventario || []).length} productos
          </div>
        </div>
        <div className="w-full sm:w-80">
          <input
            type="text"
            placeholder="🔍 Buscar por nombre, categoría o código..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="campo rounded-full py-2.5 text-sm"
          />
        </div>
      </div>
     {selectedIds.length > 0 && esAdmin && (
  <div className="flex items-center justify-between bg-tinta-900 text-white px-4 py-2 rounded-xl my-3 text-xs shadow-lg">
    <span>{selectedIds.length} productos seleccionados</span>
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => confirmDelete(selectedIds, true)} // O tu función para eliminar múltiples IDs
        className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-3 py-1.5 rounded-lg transition-all"
      >
        🗑️ Eliminar seleccionados ({selectedIds.length})
      </button>
    </div>
  </div>
)}
  <div className="flex-1 overflow-y-auto overflow-x-auto p-2 md:p-4 bg-gradient-to-br from-lavanda-50/40 via-white to-chicle-50/30 relative">
  {/* Móvil: tarjetas */}
  <div className="space-y-2.5 md:hidden">
    {filteredInventario.length > 0 && esAdmin && (
      <label className="flex items-center gap-2 px-1 text-xs font-bold text-tinta-500">
        <input type="checkbox" onChange={handleSelectAll} checked={filteredInventario.length > 0 && selectedIds.length === filteredInventario.length} className="h-4 w-4 rounded accent-lavanda-500" />
        Seleccionar todos ({filteredInventario.length})
      </label>
    )}
    {filteredInventario.length === 0 ? (
      <div className="py-16 text-center text-sm font-semibold text-tinta-300"><div className="mb-2 text-4xl">📦</div>No se encontraron productos.</div>
    ) : filteredInventario.slice(0, filasVisibles).map((item) => {
      const itemName = item.nombre || item.productos || "";
      const isActivo = item.estado === true || item.activo === true || String(item.estado || "").toLowerCase() === "activo" || String(item.estado || "").toLowerCase() === "true" || item.estado === 1 || item.activo === 1;
      const stock = item.udisponibles ?? item.stockactual ?? 0;
      return (
        <div key={item.id} className={`rounded-3xl border-2 bg-white p-3 shadow-papel transition ${selectedIds.includes(item.id) ? "border-lavanda-400" : "border-tinta-50"}`}>
          <div className="flex items-start gap-3">
            {esAdmin && <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => handleSelectOne(item.id)} className="mt-1 h-4 w-4 shrink-0 rounded accent-lavanda-500" aria-label={`Seleccionar ${itemName}`} />}
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold leading-tight text-tinta">{itemName}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-lavanda-50 px-2 py-0.5 text-[11px] font-bold text-lavanda-600">{item.categoria || "General"}</span>
                <span className="font-mono text-[11px] font-bold text-lavanda-500">{item.codigo || "Sin código"}</span>
                <AvisoStock producto={item} />
              </div>
            </div>
            <button type="button" onClick={() => handleToggleEstadoDirecto(item)} className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-extrabold transition active:scale-95 ${isActivo ? "border-menta-200 bg-menta-50 text-menta-600" : "border-rose-200 bg-rose-50 text-rose-600"}`}>
              {isActivo ? "● Activo" : "○ Inactivo"}
            </button>
          </div>
          <div className={`mt-3 grid gap-1.5 text-center ${esAdmin ? "grid-cols-4" : "grid-cols-3"}`}>
            {[...(esAdmin ? [["Costo", `$${Number(item.costo || 0).toLocaleString()}`]] : []), ["Precio", <PrecioFinal key="p" item={item} />], ["Stock", stock], ["Vendidas", item.uvendidas ?? 0]].map(([t, v]) => (
              <div key={t} className="rounded-2xl bg-papel-100 px-1 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-tinta-300">{t}</p>
                <p className={`text-sm font-extrabold ${t === "Precio" ? "text-lavanda-600" : t === "Stock" && Number(stock) <= 0 ? "text-rose-500" : "text-tinta"}`}>{v}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setPanelProducto({ id: item.id, pestana: "carga" })} className="btn flex-1 bg-menta-50 py-2 text-sm text-menta-600 hover:bg-menta-100"><ArrowUpCircle className="h-4 w-4" /> Cargo</button>
            <button onClick={() => setPanelProducto({ id: item.id, pestana: "descargo" })} className="btn flex-1 bg-durazno-50 py-2 text-sm text-durazno-500 hover:bg-durazno-100"><ArrowDownCircle className="h-4 w-4" /> Descargo</button>
            <MenuPuntos acciones={accionesProducto(item)} className="h-10 w-10" />
          </div>
        </div>
      );
    })}
  </div>

  {/* Escritorio: tabla */}
  <table className="hidden md:table w-full text-left border-collapse text-xs relative whitespace-nowrap">
    <thead className="sticky top-0 z-10 bg-lavanda-50/90 backdrop-blur-md">
      <tr className="border-b border-lavanda-100 text-lavanda-600 uppercase text-xs font-extrabold tracking-wider">
        <th className="py-3 px-2 w-10 text-center">
          <input
            type="checkbox"
            onChange={handleSelectAll}
            checked={filteredInventario.length > 0 && selectedIds.length === filteredInventario.length}
            className="rounded accent-lavanda-500 cursor-pointer w-4 h-4 shadow-xs"
          />
        </th>
        <th className="py-3 px-3">Código</th>
        <th className="py-3 px-3">Producto</th>
        <th className="py-3 px-3">Categoría</th>
        {esAdmin && <th className="py-3 px-3">Costo</th>}
        <th className="py-3 px-3">Precio</th>
        <th className="py-3 px-3">Stock (Disp)</th>
        <th className="py-3 px-3">Ingresadas</th>
        <th className="py-3 px-3">Vendidas</th>
        <th className="py-3 px-3 text-center">Estado</th>
        <th className="py-3 px-3 text-center">Acciones</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-lavanda-50">
      {filteredInventario.length === 0 ? (
        <tr>
          <td colSpan="11" className="text-center py-16 text-tinta-300 font-semibold text-xs">
            <div className="text-3xl mb-2">📦</div>
            No se encontraron productos coincidentes en el inventario.
          </td>
        </tr>
      ) : (
        filteredInventario.slice(0, filasVisibles).map((item) => {
          const itemName = item.nombre || item.productos || "";
          const isSelected = selectedIds.includes(item.id);
          const isEditing = editingId === item.id;
          const isActivo = item.estado === true || item.activo === true || String(item.estado || "").toLowerCase() === "activo" || String(item.estado || "").toLowerCase() === "true" || item.estado === 1 || item.activo === 1;
          const rowStyle = isActivo
            ? 'bg-menta-50/60 hover:bg-menta-50/90 border-l-4 border-l-menta-500 shadow-2xs'
            : 'bg-white/80 hover:bg-lavanda-50/30 border-l-4 border-l-tinta-300';
          const editCostoNum = Number(editForm.costo) || 0;
          const editPrecioCalculado = editCostoNum / 0.50;
          return (
            <tr key={item.id} className={`transition-all ${rowStyle}`}>
              <td className="py-3 px-2 text-center">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => handleSelectOne(item.id)}
                  className="rounded accent-lavanda-500 cursor-pointer w-4 h-4 shadow-xs"
                />
              </td>
              <td className="py-3 px-3 font-mono text-[11px] text-lavanda-600 font-bold whitespace-nowrap" title={item.id}>
                <span className="bg-lavanda-50 px-2 py-1 rounded-xl border border-lavanda-100/60">
                  {item.codigo || "Sin código"}
                </span>
              </td>
              <td className="py-3 px-3 font-extrabold text-tinta-700 text-xs">
                {isEditing ? (
                  <input
                    type="text"
                    value={editForm.nombre}
                    onChange={(e) => setEditForm({...editForm, nombre: e.target.value})}
                    className="bg-white border border-lavanda-500 rounded-xl px-2.5 py-1.5 text-xs w-full font-bold text-tinta-700 focus:outline-none focus:ring-2 focus:ring-lavanda-300 shadow-inner"
                  />
                ) : (
                  itemName
                )}
              </td>
              <td className="py-3 px-3">
                {isEditing ? (
                  <select
                    value={editForm.categoria}
                    onChange={(e) => setEditForm({...editForm, categoria: e.target.value})}
                    className="bg-white border border-lavanda-500 rounded-xl px-2.5 py-1.5 text-xs font-bold text-tinta-700 shadow-inner focus:outline-none"
                  >
                    <option value="General">General</option>
                    {categorias.map(cat => (
                      <option key={cat.id} value={cat.nombre}>{cat.nombre}</option>
                    ))}
                  </select>
                ) : (
                  <span className="bg-lavanda-100/70 text-lavanda-600 px-2.5 py-1 rounded-xl font-extrabold text-xs border border-lavanda-200/50 shadow-2xs">
                    {item.categoria || "General"}
                  </span>
                )}
              </td>
              {esAdmin && <td className="py-3 px-3 font-extrabold text-tinta-700">
                {isEditing ? (
                  <input
                    type="number"
                    value={editForm.costo}
                    onChange={(e) => setEditForm({...editForm, costo: e.target.value})}
                    className="bg-white border border-lavanda-500 rounded-xl px-2.5 py-1.5 text-xs w-24 font-bold text-tinta-700 shadow-inner focus:outline-none"
                  />
                ) : (
                  `$${Number(item.costo || 0).toLocaleString()}`
                )}
              </td>}
              <td className="py-3 px-3 font-extrabold text-lavanda-500">
                {isEditing ? (
                  <span className="bg-lavanda-50 border border-lavanda-200 px-2.5 py-1.5 rounded-xl text-lavanda-600 text-xs font-extrabold inline-block shadow-inner" title="Calculado automáticamente: Costo / 0.50">
                    ${editPrecioCalculado.toLocaleString()}
                  </span>
                ) : (
                  <PrecioFinal item={item} />
                )}
              </td>
              <td className="py-3 px-3 font-extrabold text-tinta-700">
                {isEditing ? (
                  <input
                    type="number"
                    value={editForm.stockactual}
                    onChange={(e) => setEditForm({...editForm, stockactual: e.target.value})}
                    className="bg-white border border-lavanda-500 rounded-xl px-2.5 py-1.5 text-xs w-20 font-bold text-tinta-700 shadow-inner focus:outline-none"
                  />
                ) : (
                  <span className="flex flex-col items-start gap-1">
                    <span className="font-mono bg-tinta-100 text-tinta-700 px-2.5 py-1 rounded-xl text-xs font-extrabold">
                      {item.udisponibles ?? item.stockactual ?? 0}
                    </span>
                    <AvisoStock producto={item} />
                    <ColoresStock producto={item} className="max-w-[12rem]" />
                  </span>
                )}
              </td>
              <td className="py-3 px-3 font-bold text-tinta-500">
                <span className="font-mono text-xs">{item.uingresadas ?? "0"}</span>
              </td>
              <td className="py-3 px-3 font-bold text-tinta-500">
                <span className="font-mono text-xs">{item.uvendidas ?? "0"}</span>
              </td>
              <td className="py-3 px-3 text-center">
                <button
                  type="button"
                  onClick={() => handleToggleEstadoDirecto(item)}
                  title="Haz clic para cambiar estado"
                  className="transition-transform active:scale-95 focus:outline-none"
                >
                  {isActivo ? (
                    <span className="inline-flex items-center gap-1.5 bg-menta-100 hover:bg-menta-200 text-menta-600 px-3 py-1 rounded-full text-xs font-extrabold tracking-wide shadow-2xl cursor-pointer transition-colors border border-menta-200">
                      <span className="w-2 h-2 rounded-full bg-menta-500 animate-pulse"></span> Activo ✨
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 bg-rose-100 hover:bg-rose-200 text-rose-800 px-3 py-1 rounded-full text-xs font-extrabold tracking-wide shadow-2xl cursor-pointer transition-colors border border-rose-200">
                      <span className="w-2 h-2 rounded-full bg-rose-500"></span> Inactivo 🌙
                    </span>
                  )}
                </button>
              </td>
              <td className="py-3 px-3">
                <div className="flex items-center justify-center gap-1.5">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => saveEditing(item.id)}
                        className="bg-menta-500 hover:bg-menta-600 text-white font-extrabold px-3 py-1.5 rounded-xl text-xs shadow-md shadow-menta-500/20 transition-all"
                      >
                        OK ✓
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="bg-tinta-100 hover:bg-tinta-300 text-tinta-700 font-bold px-3 py-1.5 rounded-xl text-xs transition-all"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <MenuPuntos acciones={accionesProducto(item)} />
                  )}
                </div>
              </td>
            </tr>
          );
        })
      )}
    </tbody>
  </table>
  {filteredInventario.length > filasVisibles && (
    <div className="flex justify-center py-3">
      <button
        onClick={() => setFilasVisibles((n) => n + FILAS_POR_PAGINA)}
        className="bg-white hover:bg-lavanda-50 border border-lavanda-200 text-lavanda-600 font-bold text-[11px] px-3 py-1.5 rounded-lg shadow-2xs transition-all"
      >
        Mostrar más ({filteredInventario.length - filasVisibles} restantes)
      </button>
    </div>
  )}
</div>
  {productoDelPanel && (
    <PanelProducto
      key={productoDelPanel.id}
      producto={productoDelPanel}
      pestanaInicial={panelProducto.pestana}
      onClose={() => setPanelProducto(null)}
    />
  )}
      {isAddModalOpen && (
        <FormularioProducto categorias={categorias} inventario={inventario} onClose={() => setIsAddModalOpen(false)} />
      )}
      {isEditModalOpen && editingItemData && (
        <FormularioProducto producto={editingItemData} categorias={categorias} inventario={inventario} onClose={() => { setIsEditModalOpen(false); setEditingItemData(null); }} />
      )}
      {detailModal.isOpen && detailModal.item && (
       <CapaModal fondo="bg-black/60">
  <div className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl border border-tinta-100 space-y-3 animate-fadeIn my-auto">
    <div className="flex items-center justify-between border-b border-tinta-100 pb-2.5">
      <div className="flex items-center gap-2">
        <span className="p-1.5 bg-lavanda-50 text-lavanda-500 rounded-xl text-xs font-extrabold">📦</span>
        <div>
          <h3 className="text-xs font-extrabold text-tinta-700 uppercase tracking-wider">Detalles del Producto</h3>
          <p className="text-xs font-bold text-tinta-300 font-mono flex items-center gap-1.5">
            <span>ID: {detailModal.item.id}</span>
            {detailModal.item.proveedor && (
              <span className="bg-lavanda-500/10 text-lavanda-500 px-1.5 py-0.5 rounded-md font-semibold">
                • Proveedor &gt; {detailModal.item.proveedor}
              </span>
            )}
          </p>
        </div>
      </div>
      <button
        onClick={() => setDetailModal({ isOpen: false, item: null })}
        className="text-tinta-300 hover:text-tinta-700 font-bold text-xs p-1.5 rounded-xl bg-tinta-50 hover:bg-tinta-100 transition-all cursor-pointer"
      >
        ✕
      </button>
    </div>
    <div className="space-y-2.5 text-xs">
      {(() => {
        const images = [detailModal.item.img, detailModal.item.img1].filter(Boolean);
        if (images.length > 0) {
          return (
            <div className="bg-tinta-50 p-2 rounded-2xl border border-tinta-100 flex items-center gap-3">
              <div className="w-16 h-16 rounded-xl overflow-hidden border-2 border-white shadow-xs bg-white flex items-center justify-center shrink-0">
                <img
                  src={optimizarImg(images[detailImgIndex] || images[0], 300)}
                  alt="Vista previa"
                  className="w-full h-full object-contain"
                  loading="lazy"
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
              </div>
              <div className="flex flex-col justify-center gap-1 flex-1">
                <span className="text-xs font-extrabold uppercase tracking-wider text-tinta-300">Multimedia ({images.length})</span>
                {images.length > 1 ? (
                  <div className="flex gap-1.5">
                    {images.map((imgSrc, idx) => (
                      <button
                        key={idx}
                        onClick={() => setDetailImgIndex(idx)}
                        className={`w-8 h-8 rounded-lg overflow-hidden border transition-all cursor-pointer bg-white ${detailImgIndex === idx ? 'border-lavanda-500 ring-2 ring-lavanda-500/20 scale-105' : 'border-tinta-100 opacity-60'}`}
                      >
                        <img src={optimizarImg(imgSrc, 120)} alt={`Min ${idx}`} loading="lazy" className="w-full h-full object-contain" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-medium text-tinta-500">1 imagen disponible</p>
                )}
              </div>
            </div>
          );
        } else {
          return (
            <div className="bg-tinta-50/70 p-3 rounded-2xl border border-dashed border-tinta-100 flex items-center justify-center gap-2 text-tinta-300">
              <span className="text-base">🖼️</span>
              <span className="text-[11px] font-bold">Sin imágenes registradas</span>
            </div>
          );
        }
      })()}
      <div className="bg-tinta-50/80 px-3 py-2 rounded-xl border border-tinta-100 flex items-center justify-between">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-tinta-300 block">Producto</span>
          <p className="text-xs font-extrabold text-tinta-700">{detailModal.item.nombre || detailModal.item.productos}</p>
        </div>
        <span className="bg-lavanda-50 text-lavanda-500 px-2 py-0.5 rounded-md text-xs font-extrabold">
          {detailModal.item.categoria || "General"}
        </span>
      </div>
      <div className="bg-tinta-50/80 px-3 py-2 rounded-xl border border-tinta-100">
        <span className="text-xs font-extrabold uppercase tracking-wider text-tinta-300 block">Descripción</span>
        <p className="text-[11px] font-medium text-tinta-700 mt-0.5">
          {detailModal.item.descripcion || "bueno producto"}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {esAdmin && <div className="bg-menta-50/60 border border-menta-100 p-2 rounded-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-menta-600/80 block">Costo</span>
          <p className="font-extrabold text-menta-600 text-xs">${Number(detailModal.item.costo || 0).toLocaleString()}</p>
        </div>}
        <div className="bg-lavanda-50/60 border border-lavanda-100 p-2 rounded-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-lavanda-500/80 block">Precio Venta</span>
          <p className="font-extrabold text-lavanda-500 text-xs">${Number(detailModal.item.precio || 0).toLocaleString()}</p>
        </div>
        <div className="bg-sky-50/60 border border-sky-100 p-2 rounded-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-sky-600/80 block">Stock Disponible</span>
          <p className="font-extrabold text-sky-700 text-xs">{detailModal.item.udisponibles ?? detailModal.item.stockactual ?? 0} unids</p>
          <ColoresStock producto={detailModal.item} className="mt-1" />
        </div>
        <div className="bg-amber-50/60 border border-amber-100 p-2 rounded-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600/80 block">Vendidas</span>
          <p className="font-extrabold text-amber-700 text-xs">{detailModal.item.uvendidas ?? "0"} unids</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-tinta-50 p-2 rounded-xl border border-tinta-100 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-tinta-300 block">Estado</span>
            <span className={`inline-flex items-center gap-1 font-extrabold text-xs ${
              String(detailModal.item.estado) === "true" || detailModal.item.estado === true
                ? "text-menta-600"
                : "text-rose-600"
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${
                String(detailModal.item.estado) === "true" || detailModal.item.estado === true
                  ? "bg-menta-500 animate-pulse"
                  : "bg-rose-500"
              }`}></span>
              {String(detailModal.item.estado) === "true" || detailModal.item.estado === true ? "Activo" : "Inactivo"}
            </span>
          </div>
        </div>
        {esAdmin && <div className="bg-tinta-50 p-2 rounded-xl border border-tinta-100">
          <span className="text-[11px] font-bold uppercase tracking-wider text-tinta-300 block">% Ganancia</span>
          <strong className="text-tinta-700 text-xs">{detailModal.item.porcentajeGanancia ?? 50}%</strong>
        </div>}
      </div>
      <div className="bg-tinta-50 p-2 rounded-xl border border-tinta-100 grid grid-cols-3 text-center text-xs">
        <div>
          <span className="block text-[11px] font-bold uppercase tracking-wider text-tinta-300">Ingresadas</span>
          <strong className="text-tinta-700">{detailModal.item.uingresadas ?? "0"}</strong>
        </div>
        <div className="border-x border-tinta-100/60 px-1">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-tinta-300">F. Entrada</span>
          <strong className="text-tinta-700">{detailModal.item.fentrada ?? "--"}</strong>
        </div>
        <div>
          <span className="block text-[11px] font-bold uppercase tracking-wider text-tinta-300">Salida</span>
          <strong className="text-tinta-700">{detailModal.item.fsalida ?? "--"}</strong>
        </div>
      </div>
      <button
        onClick={() => setDetailModal({ isOpen: false, item: null })}
        className="w-full bg-tinta-100 hover:bg-tinta-100 text-tinta-700 font-bold py-2 rounded-xl text-xs transition-all cursor-pointer mt-1"
      >
        Cerrar Ventana
      </button>
    </div>
  </div>
</CapaModal>
      )}
      {deleteModal.isOpen && (() => {
        const ids = deleteModal.isMultiple ? deleteModal.id : [deleteModal.id];
        const productos = ids.map((id) => inventario.find((p) => p.id === id)).filter(Boolean);
        const conUnidades = productos.filter((p) => unidadesDe(p) > 0);
        const cerrar = () => setDeleteModal({ isOpen: false, id: null, name: "", isMultiple: false });
        const eliminar = async ({ autorizadoPor = "", motivo = "" } = {}) => {
          try {
            for (const p of productos) {
              // Queda constancia en el historial de movimientos
              await addDoc(collection(db, "historial_movimientos"), {
                productoId: p.id, productoNombre: p.nombre || p.productos || "Sin nombre", codigo: p.codigo || "",
                categoria: p.categoria || "General", imagen: p.img || "", tipo: "eliminacion",
                cantidad: unidadesDe(p), stockAnterior: unidadesDe(p), stockNuevo: 0,
                justificacion: `Producto eliminado del inventario${motivo ? ` · ${motivo}` : ""}${autorizadoPor ? ` (Autorizado por: ${autorizadoPor})` : ""}`,
                origen: "eliminacion", usuario: usuario?.email || "", fecha: serverTimestamp(),
              });
              await deleteDoc(doc(db, "inventario", p.id));
            }
            cerrar();
            setSelectedIds([]);
            triggerSuccessAlert(productos.length > 1 ? `${productos.length} productos eliminados` : "Producto eliminado");
          } catch (error) {
            console.error("Error al eliminar:", error);
            triggerErrorAlert("No se pudo eliminar el producto");
          }
        };
        // Con unidades en inventario se necesita la clave de autorización
        if (conUnidades.length > 0) {
          return (
            <ModalAutorizacion
              titulo={productos.length > 1 ? `Eliminar ${productos.length} productos` : "Eliminar producto con unidades"}
              mensaje={<>
                <p className="font-bold">{conUnidades.length === 1 ? "Este producto todavía tiene unidades:" : "Estos productos todavía tienen unidades:"}</p>
                <ul className="mt-1 list-disc pl-5 text-xs">{conUnidades.slice(0, 8).map((p) => <li key={p.id}>{p.nombre || p.productos} · <strong>{unidadesDe(p)} und.</strong></li>)}</ul>
                <p className="mt-1 text-xs text-tinta-500">Para eliminar sin descargarlas primero se necesita la clave de autorización.</p>
              </>}
              textoConfirmar="Eliminar"
              onConfirmar={eliminar}
              onClose={cerrar}
            />
          );
        }
        return (
          <CapaModal fondo="bg-black/45">
            <div className="bg-white rounded-3xl p-6 max-w-xs w-full shadow-2xl border border-tinta-100 space-y-4 text-center animate-fadeIn">
              <div className="text-3xl">⚠️</div>
              <div className="space-y-1">
                <h4 className="text-xs font-extrabold text-tinta uppercase tracking-wider">¿Estás seguro?</h4>
                <p className="text-[11px] text-tinta-500">
                  Vas a eliminar <strong className="text-tinta-700">{deleteModal.name}</strong> del inventario. Esta acción no se puede deshacer.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button onClick={cerrar} className="bg-tinta-100 text-tinta-700 font-bold px-4 py-2 rounded-xl text-xs flex-1">Cancelar</button>
                <button onClick={() => eliminar()} className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex-1 shadow-md shadow-rose-600/20">Eliminar</button>
              </div>
            </div>
          </CapaModal>
        );
      })()}
    </div>
  );
}

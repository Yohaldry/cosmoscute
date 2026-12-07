import React, { useState } from "react";
import { collection, addDoc, updateDoc, deleteDoc, doc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { asegurarUrlImagen, optimizarImg } from "../lib/cloudinary";
import { notificar } from "../components/ui/Notificaciones";
import CargoyDescargo from '../pages/cargoydescargo/CargoyDescargo';
import Movimientos from '../pages/movimientos/Movimientos';
const FILAS_POR_PAGINA = 60;

export default function InventarioGeneral({
  inventario,
  productosBingo,
  categorias,
  triggerSuccessAlert,
  triggerErrorAlert
}) {
  const [searchTerm, setSearchTerm] = useState("");
  // Renderizado progresivo de la tabla: se pintan pocas filas y se amplía bajo demanda
  const [filasVisibles, setFilasVisibles] = useState(FILAS_POR_PAGINA);
  const [isUploading, setIsUploading] = useState(false);
  const [proveedor, setProveedor] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
const [porcentajeDescuento, setPorcentajeDescuento] = useState(0);
  const [porcentajeGanancia, setPorcentajeGanancia] = useState(50);
const [descripcion, setDescripcion] = useState("");
const [estado, setEstado] = useState(true);
const [activeMenuId, setActiveMenuId] = useState(null);
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState(categorias[0]?.nombre || "General");
  const [costo, setCosto] = useState("");
  const [stock, setStock] = useState("");
  const [fileImg, setFileImg] = useState(null);
  const [fileImg1, setFileImg1] = useState(null);
  const [detailImgIndex, setDetailImgIndex] = useState(0);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItemData, setEditingItemData] = useState(null);
  const [editFileImg, setEditFileImg] = useState(null);
  const [editFileImg1, setEditFileImg1] = useState(null);
const [cargoyDescargoModal, setCargoyDescargoModal] = useState({ isOpen: false, item: null });
const [movimientosModal, setMovimientosModal] = useState({ isOpen: false, item: null });
  const [precioManual, setPrecioManual] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ nombre: "", categoria: "", costo: 0, stockactual: 0 });
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null, name: "", isMultiple: false });

  // Modal del "Ojito" para ver detalles completos
  const [detailModal, setDetailModal] = useState({ isOpen: false, item: null });

  // Cálculo automático del precio en tiempo real para el formulario modal
const costoNum = parseFloat(costo) || 0;
const porcentajeNum = Number(porcentajeGanancia) || 0;

// Fórmula comercial de margen sobre venta (del 10% hasta el 95%)
const calculatedNewPrecio = costoNum > 0 && porcentajeNum < 100 
  ? Math.round(costoNum / (1 - (porcentajeNum / 100))) 
  : 0;
  // Filtrado ultra seguro con React.memo para optimizar la búsqueda en tiempo real
  const filteredInventario = React.useMemo(() => {
    if (!Array.isArray(inventario)) return [];
    if (!searchTerm.trim()) return inventario;

    const term = searchTerm.toLowerCase().trim();

    return inventario.filter(item => {
      const nombreItem = (item.nombre || item.productos || "").toLowerCase();
      const categoriaItem = (item.categoria || "").toLowerCase();
      const id = (item.id || "").toLowerCase();

      return nombreItem.includes(term) || categoriaItem.includes(term) || id.includes(term);
    });
  }, [inventario, searchTerm]);

  // Al cambiar la búsqueda se vuelve a la primera "página"
  React.useEffect(() => { setFilasVisibles(FILAS_POR_PAGINA); }, [searchTerm]);

  // Manejar selección de todos los elementos filtrados
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(filteredInventario.map(item => item.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleEstadoDirecto = async (item) => {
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

  // Guardar nuevo producto en la colección "inventario" de Firebase con validación de campos llenos
const handleAddInventario = async (e) => {
    e.preventDefault();
    setIsUploading(true);

    try {
      // Convertimos el stock inicial a número para asegurarnos de que udisponibles y uingresadas sean números idénticos
      const stockInicialNum = Number(stock) || 0;

      // Calculamos el precio final según corresponda (automático o manual)
      const precioFinalCalculado = Number(costo) === 0 
        ? (Number(precioManual) || 0) 
        : (calculatedNewPrecio || 0);

      // Las fotos se suben a Cloudinary y en Firestore solo se guarda la URL
      const [urlImg, urlImg1] = await Promise.all([
        asegurarUrlImagen(fileImg),
        asegurarUrlImagen(fileImg1),
      ]);

      await addDoc(collection(db, "inventario"), {
        nombre: String(nombre).trim(),
        proveedor: String(proveedor).trim(),
        descripcion: String(descripcion || "").trim(),
        categoria: categoria || "General",
        
        // Aquí asignamos el mismo valor numérico a ambos campos:
        udisponibles: stockInicialNum,
        uingresadas: stockInicialNum,
        uvendidas: 0, // Siempre inicia en 0 al crear el producto

        costo: Number(costo) || 0,
        porcentajeGanancia: Number(porcentajeGanancia) || 0,
        precio: precioFinalCalculado,
        porcentajeDescuento: Number(porcentajeDescuento) || 0,
        estado: Boolean(estado),
        fechaIngreso: new Date().toLocaleDateString(),
        img: urlImg || "",
        img1: urlImg1 || "",
        createdAt: new Date()
      });

      triggerSuccessAlert("¡Producto registrado con éxito!");
      setIsAddModalOpen(false);
      // Limpiar estados del formulario aquí si lo requieres...
    } catch (error) {
      console.error("Error al guardar el producto:", error);
      triggerErrorAlert("No se pudo registrar el producto");
    } finally {
      setIsUploading(false);
    }
  };

  // Abrir Modal de Edición Completa
const startEditing = (item) => {
    // Determinamos de forma infalible si está activo (sea true, 1 o texto "activo")
    const isActivo = 
      item.estado === true || 
      String(item.estado || "").toLowerCase() === "activo" || 
      String(item.estado || "").toLowerCase() === "true" || 
      item.estado === 1;

    setEditingItemData({
      ...item,
      costo: item.costo || "",
      udisponibles: item.udisponibles ?? item.stockactual ?? "",
      // Guardamos directamente un booleano limpio (true o false)
      estado: isActivo 
    });
    setEditFileImg(null);
    setEditFileImg1(null);
    setIsEditModalOpen(true);
  };

  // Guardar cambios desde el Modal de Edición Completa con compresión de imágenes
const handleUpdateInventario = async (e) => {
  e.preventDefault();
  setIsUploading(true);

  try {
    const costoNum = Number(editingItemData.costo) || 0;
    let precioFinalParaGuardar = 0;

    // Si el costo es 0, respetamos el precio manual que ingresó el usuario
    if (costoNum === 0) {
      precioFinalParaGuardar = Number(editingItemData.precio) || 0;
    } else {
      // Si tiene costo, se calcula automáticamente con el margen de venta
      const porc = Number(editingItemData.porcentajeGanancia) || 50;
      const divisor = 1 - (porc / 100);
      precioFinalParaGuardar = divisor > 0 ? Math.round(costoNum / divisor) : costoNum;
    }

    // Convertimos el estado de texto ("Activo" / "Inactivo") a booleano (true / false) para Firestore
    const estadoBooleano = 
      editingItemData.estado === true || 
      String(editingItemData.estado).toLowerCase() === "activo" || 
      String(editingItemData.estado).toLowerCase() === "true" || 
      editingItemData.estado === 1;

    // Calculamos el precio con descuento para guardarlo directamente en el campo "descuento"
    const descPorcentaje = Number(editingItemData.porcentajeDescuento || 0);
    const precioConDescuentoCalculado = Math.round(precioFinalParaGuardar * (1 - descPorcentaje / 100));

    // Fotos nuevas (o antiguas aún en base64) se suben a Cloudinary; en Firestore solo va la URL
    const [urlImg, urlImg1] = await Promise.all([
      asegurarUrlImagen(editFileImg || editingItemData.img || ""),
      asegurarUrlImagen(editFileImg1 || editingItemData.img1 || ""),
    ]);

    // Objeto limpio con los datos que se enviarán a Firebase Firestore
    const datosActualizados = {
      nombre: editingItemData.nombre,
      proveedor: editingItemData.proveedor,
      categoria: editingItemData.categoria || "General",
      udisponibles: Number(editingItemData.udisponibles) || 0,
      descripcion: editingItemData.descripcion || "",
      costo: costoNum,
      
      // Guarda el valor monetario del precio con descuento en "descuento"
      descuento: precioConDescuentoCalculado, 

      porcentajeGanancia: costoNum === 0 ? 0 : Number(editingItemData.porcentajeGanancia),
      precio: precioFinalParaGuardar,
      estado: estadoBooleano, // Guardado limpiamente como true o false
      
      // Garantiza que se guarde como "true" o "false" para la categoría Promociones
      promocion: editingItemData.promocion === "true" || editingItemData.promocion === true ? "true" : "false",

      // Si seleccionaste una foto nueva la usa, de lo contrario mantiene la existente
      img: urlImg,
      img1: urlImg1
    };

    // Usamos setDoc con { merge: true } para que si el campo 'promocion' no existía, lo cree automáticamente
    const productoRef = doc(db, "inventario", editingItemData.id);
    await setDoc(productoRef, datosActualizados, { merge: true });

    setIsEditModalOpen(false);
    
    // Limpiamos los estados temporales de los inputs de edición de fotos
    if (typeof setEditFileImg === 'function') setEditFileImg(null);
    if (typeof setEditFileImg1 === 'function') setEditFileImg1(null);

    // Recargar tu lista de inventario si tienes la función disponible
    if (typeof fetchInventario === 'function') {
      fetchInventario();
    }

    notificar.exito("¡Producto actualizado con éxito! ✨");
  } catch (error) {
    console.error("Error al actualizar producto:", error);
    notificar.error("Hubo un error al actualizar el producto.");
  } finally {
    setIsUploading(false);
  }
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

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-white">
      <div className="p-3 sm:p-4 border-b border-tinta-100 bg-papel-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="btn-primario py-2.5 text-sm"
          >
            <span className="text-base font-extrabold">+</span> Nuevo producto
          </button>
          <div className="text-xs font-bold text-tinta-300">
            {(inventario || []).length} productos
          </div>
        </div>
        <div className="w-full sm:w-80">
          <input
            type="text"
            placeholder="🔍 Buscar por nombre, categoría o ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="campo rounded-full py-2.5 text-sm"
          />
        </div>
      </div>
     {selectedIds.length > 0 && (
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
    {filteredInventario.length > 0 && (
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
            <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => handleSelectOne(item.id)} className="mt-1 h-4 w-4 shrink-0 rounded accent-lavanda-500" aria-label={`Seleccionar ${itemName}`} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold leading-tight text-tinta">{itemName}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-lavanda-50 px-2 py-0.5 text-[11px] font-bold text-lavanda-600">{item.categoria || "General"}</span>
                <span className="font-mono text-[11px] text-tinta-300">{item.id ? item.id.substring(0, 8) : "N/A"}</span>
              </div>
            </div>
            <button type="button" onClick={() => handleToggleEstadoDirecto(item)} className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-extrabold transition active:scale-95 ${isActivo ? "border-menta-200 bg-menta-50 text-menta-600" : "border-rose-200 bg-rose-50 text-rose-600"}`}>
              {isActivo ? "● Activo" : "○ Inactivo"}
            </button>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
            {[["Costo", `$${Number(item.costo || 0).toLocaleString()}`], ["Precio", `$${Number(item.precio || 0).toLocaleString()}`], ["Stock", stock], ["Vendidas", item.uvendidas ?? 0]].map(([t, v]) => (
              <div key={t} className="rounded-2xl bg-papel-100 px-1 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-tinta-300">{t}</p>
                <p className={`text-sm font-extrabold ${t === "Precio" ? "text-chicle-600" : t === "Stock" && Number(stock) <= 0 ? "text-rose-500" : "text-tinta"}`}>{v}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setDetailModal({ isOpen: true, item })} className="btn-suave flex-1 py-2 text-sm">👁️ Ver</button>
            <button onClick={() => startEditing(item)} className="btn-suave flex-1 py-2 text-sm">✏️ Editar</button>
            <button onClick={() => confirmDelete(item.id, false)} className="btn flex-1 bg-rose-50 py-2 text-sm text-rose-600 hover:bg-rose-100">🗑️</button>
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
        <th className="py-3 px-3">ID Único</th>
        <th className="py-3 px-3">Producto</th>
        <th className="py-3 px-3">Categoría</th>
        <th className="py-3 px-3">Costo</th>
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
          const isMenuOpen = activeMenuId === item.id;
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
              <td className="py-3 px-3 font-mono text-[11px] text-tinta-300 font-semibold" title={item.id}>
                <span className="bg-lavanda-50 px-2 py-1 rounded-xl border border-lavanda-100/60">
                  {item.id ? `${item.id.substring(0, 6)}...` : 'N/A'}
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
              <td className="py-3 px-3 font-extrabold text-tinta-700">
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
              </td>
              <td className="py-3 px-3 font-extrabold text-lavanda-500">
                {isEditing ? (
                  <span className="bg-lavanda-50 border border-lavanda-200 px-2.5 py-1.5 rounded-xl text-lavanda-600 text-xs font-extrabold inline-block shadow-inner" title="Calculado automáticamente: Costo / 0.50">
                    ${editPrecioCalculado.toLocaleString()}
                  </span>
                ) : (
                  `$${Number(item.precio || 0).toLocaleString()}`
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
                  <span className="font-mono bg-tinta-100 text-tinta-700 px-2.5 py-1 rounded-xl text-xs font-extrabold">
                    {item.udisponibles ?? item.stockactual ?? 0}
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
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setDetailModal({ isOpen: true, item })}
                        className="w-8 h-8 rounded-xl bg-lavanda-50 hover:bg-sky-500 text-lavanda-600 hover:text-white transition-all flex items-center justify-center shadow-2xs hover:shadow-md"
                        title="Ver detalles completos"
                      >
                        👁️
                      </button>
                      <button
                        onClick={() => startEditing(item)}
                        className="w-8 h-8 rounded-xl bg-lavanda-50 hover:bg-amber-500 text-lavanda-600 hover:text-white transition-all flex items-center justify-center shadow-2xs hover:shadow-md"
                        title="Editar"
                      >
                        ✏️
                      </button>
                      <button
                        onClick={() => confirmDelete(item.id, false)}
                        className="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-500 text-rose-500 hover:text-white transition-all flex items-center justify-center shadow-2xs hover:shadow-md"
                        title="Eliminar"
                      >
                        🗑️
                      </button>
                    
                    </div>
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
  {cargoyDescargoModal.isOpen && cargoyDescargoModal.item && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta-900/60 backdrop-blur-md p-2 sm:p-6 animate-in fade-in">
      <div className="bg-white rounded-3xl shadow-2xl border border-lavanda-100 w-11/12 max-w-6xl h-[90vh] overflow-hidden flex flex-col relative">
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-lavanda-50 to-chicle-50 border-b border-lavanda-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-lavanda-500 text-white flex items-center justify-center font-extrabold shadow-md shadow-lavanda-500/20">
              📦
            </div>
            <div>
              <h3 className="font-extrabold text-lavanda-600 text-base sm:text-lg">Gestión de Stock: Cargo y Descargo</h3>
              <p className="text-xs text-tinta-500 font-bold">
                Producto seleccionado: <span className="text-lavanda-500 font-extrabold">{cargoyDescargoModal.item.nombre || cargoyDescargoModal.item.productos}</span>
              </p>
            </div>
          </div>
          <button
            onClick={() => setCargoyDescargoModal({ isOpen: false, item: null })}
            className="w-10 h-10 rounded-2xl bg-white hover:bg-rose-50 text-tinta-300 hover:text-rose-500 border border-lavanda-100 flex items-center justify-center font-extrabold transition-all shadow-xs"
          >
            ✕
          </button>
        </div>
        <div className="p-6 md:p-8 overflow-y-auto flex-1">
          <CargoyDescargo
            productoSeleccionadoProp={cargoyDescargoModal.item}
          />
        </div>
      </div>
    </div>
  )}
  {movimientosModal.isOpen && movimientosModal.item && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta-900/60 backdrop-blur-md p-2 sm:p-6 animate-in fade-in">
      <div className="bg-white rounded-3xl shadow-2xl border border-lavanda-100 w-11/12 max-w-6xl h-[90vh] overflow-hidden flex flex-col relative">
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-lavanda-50 to-chicle-50 border-b border-lavanda-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-lavanda-600 text-white flex items-center justify-center font-extrabold shadow-md shadow-lavanda-500/20">
              📋
            </div>
            <div>
              <h3 className="font-extrabold text-lavanda-600 text-base sm:text-lg">Historial de Movimientos</h3>
              <p className="text-xs text-tinta-500 font-bold">
                Producto seleccionado: <span className="text-lavanda-500 font-extrabold">{movimientosModal.item.nombre || movimientosModal.item.productos}</span>
              </p>
            </div>
          </div>
          <button
            onClick={() => setMovimientosModal({ isOpen: false, item: null })}
            className="w-10 h-10 rounded-2xl bg-white hover:bg-rose-50 text-tinta-300 hover:text-rose-500 border border-lavanda-100 flex items-center justify-center font-extrabold transition-all shadow-xs"
          >
            ✕
          </button>
        </div>
        <div className="p-6 md:p-8 overflow-y-auto flex-1">
          <Movimientos
            productoSeleccionado={movimientosModal.item}
          />
        </div>
      </div>
    </div>
  )}
 {isAddModalOpen && (
  <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto transition-all animate-fade-in">
  <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 md:p-7 max-w-lg w-full shadow-2xl shadow-lavanda-600/20 border border-lavanda-100 space-y-5 my-auto transition-all duration-300 ease-out transform scale-100 opacity-100">
    <div className="flex items-center justify-between border-b border-lavanda-100 pb-4">
      <h3 className="text-sm font-extrabold text-tinta-700 uppercase tracking-wider flex items-center gap-2.5">
        <span className="flex items-center justify-center w-8 h-8 rounded-2xl bg-lavanda-100 text-lavanda-600 shadow-inner text-base">📦</span>
        Registrar Nuevo Producto
      </h3>
      <button
        type="button"
        onClick={() => setIsAddModalOpen(false)}
        className="w-8 h-8 rounded-2xl bg-tinta-100 hover:bg-rose-100 text-tinta-300 hover:text-rose-600 font-bold text-xs flex items-center justify-center transition-all"
      >
        ✕
      </button>
    </div>
    <form onSubmit={handleAddInventario} className="space-y-4 text-xs">
      <div>
        <label className="block font-extrabold text-tinta-700 mb-1.5">Nombre del producto *</label>
        <input
          type="text"
          placeholder="Ej. Cartón de Bingo Premium"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
          required
        />
      </div>
      <div>
        <label className="block font-extrabold text-tinta-700 mb-1.5">Proveedor *</label>
        <input
          type="text"
          placeholder="Ej. Proveedor Principal S.A.S."
          value={proveedor}
          onChange={(e) => setProveedor(e.target.value)}
          className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
          required
        />
      </div>
      <div>
        <label className="block font-extrabold text-tinta-700 mb-1.5">Descripción</label>
        <input
          type="text"
          placeholder="Ej. buen producto"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block font-extrabold text-tinta-700 mb-1.5">Categoría</label>
          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
          >
            <option value="General">General</option>
            {categorias.map(cat => (
              <option key={cat.id} value={cat.nombre}>{cat.nombre}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-extrabold text-tinta-700 mb-1.5">Stock Inicial *</label>
          <input
            type="number"
            placeholder="Ej. 50"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
            required
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <div>
          <label className="block font-extrabold text-tinta-700 mb-1.5">Costo ($) *</label>
          <input
            type="number"
            placeholder="Ej. 10000"
            value={costo}
            onChange={(e) => setCosto(e.target.value)}
            className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
            required
          />
        </div>
        <div>
          <label className="block font-extrabold text-tinta-700 mb-1.5">% Margen</label>
          <select
            value={porcentajeGanancia}
            onChange={(e) => setPorcentajeGanancia(Number(e.target.value))}
            disabled={Number(costo) === 0}
            className={`w-full rounded-2xl px-2 py-2.5 text-xs font-bold focus:outline-none transition-all ${
              Number(costo) === 0
                ? "bg-tinta-100 border border-tinta-100 text-tinta-300 cursor-not-allowed"
                : "bg-lavanda-50/30 border border-lavanda-200/80 text-tinta-700 focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner"
            }`}
          >
            {Array.from({ length: 19 }, (_, i) => (i + 1) * 5).map((p) => (
              <option key={p} value={p}>{p}%</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-extrabold text-tinta-700 mb-1.5" title="Precio final del producto">Precio Final *</label>
          <input
            type={Number(costo) === 0 ? "number" : "text"}
            placeholder={Number(costo) === 0 ? "Ej. 15000" : undefined}
            value={
              Number(costo) === 0
                ? precioManual
                : (calculatedNewPrecio ? `$${calculatedNewPrecio.toLocaleString()}` : "$0")
            }
            disabled={Number(costo) !== 0}
            onChange={(e) => {
              if (Number(costo) === 0) {
                setPrecioManual(e.target.value);
              }
            }}
            className={`w-full rounded-2xl px-3 py-2.5 text-xs font-bold ${
              Number(costo) === 0
                ? "bg-lavanda-50/30 border border-lavanda-200/80 text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner"
                : "bg-lavanda-100/40 border border-lavanda-200 text-lavanda-600 cursor-not-allowed shadow-inner"
            }`}
            required={Number(costo) === 0}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 bg-gradient-to-r from-lavanda-50/80 to-chicle-50/50 p-3.5 rounded-2xl border border-lavanda-100 items-center shadow-xs">
        <div>
          <label className="block font-extrabold text-lavanda-600 mb-1.5">% Descuento aplicable</label>
          <select
            value={porcentajeDescuento}
            onChange={(e) => setPorcentajeDescuento(Number(e.target.value))}
            className="w-full bg-white border border-lavanda-200 rounded-xl px-3 py-2 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 shadow-2xs"
          >
            {Array.from({ length: 21 }, (_, i) => i * 5).map((p) => (
              <option key={p} value={p}>{p}% {p === 0 ? "(Sin desc.)" : ""}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-extrabold text-lavanda-600 mb-1.5">Precio con Descuento</label>
          <div className="w-full bg-white border border-lavanda-200/80 rounded-xl px-3 py-2 text-xs font-extrabold text-lavanda-500 flex items-center shadow-2xs">
            {(() => {
              const precioBase = Number(costo) === 0 ? (Number(precioManual) || 0) : (calculatedNewPrecio || 0);
              const desc = Number(porcentajeDescuento) || 0;
              const precioConDesc = precioBase * (1 - desc / 100);
              return `$${Math.round(precioConDesc).toLocaleString()}`;
            })()}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 items-center bg-lavanda-50/20 p-3.5 rounded-2xl border border-lavanda-100">
        <div>
          <label className="block font-extrabold text-tinta-700 text-[11px] mb-1.5">Estado del Producto</label>
          <button
            type="button"
            onClick={() => setEstado(!estado)}
            className={`px-3.5 py-2 rounded-xl font-extrabold text-xs transition-all flex items-center gap-2 shadow-sm ${
              estado
                ? "bg-menta-500 hover:bg-menta-600 text-white shadow-menta-500/20"
                : "bg-rose-500 hover:bg-rose-600 text-white shadow-rose-500/20"
            }`}
          >
            <span className={`w-2.5 h-2.5 rounded-full ${estado ? "bg-white animate-pulse" : "bg-white/70"}`}></span>
            {estado ? "🟢 Activo (Encendido)" : "🔴 Inactivo (Apagado)"}
          </button>
        </div>
        <div>
          <label className="block font-extrabold text-tinta-700 text-[11px] mb-1.5">Fecha de Entrada</label>
          <input
            type="text"
            disabled
            value={new Date().toLocaleDateString()}
            className="w-full bg-lavanda-100/50 border border-lavanda-200/60 rounded-xl px-3 py-2 text-[11px] font-bold text-tinta-500 cursor-not-allowed shadow-inner"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="bg-lavanda-50/30 p-3 rounded-2xl border border-lavanda-100 space-y-1.5">
          <label className="block font-extrabold text-tinta-700 text-[11px]">Foto Principal (img) *</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = (event) => {
                const img = new Image();
                img.src = event.target.result;
                img.onload = () => {
                  const canvas = document.createElement('canvas');
                  const MAX = 500;
                  let w = img.width, h = img.height;
                  if (w > h) { if (w > MAX) { h *= MAX / w; w = MAX; } }
                  else { if (h > MAX) { w *= MAX / h; h = MAX; } }
                  canvas.width = w; canvas.height = h;
                  const ctx = canvas.getContext('2d');
                  ctx.drawImage(img, 0, 0, w, h);
                  setFileImg(canvas.toDataURL('image/jpeg', 0.5));
                };
              };
              reader.readAsDataURL(file);
            }}
            className="w-full text-xs text-tinta-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-lavanda-100 file:text-lavanda-600 hover:file:bg-lavanda-200 transition-all cursor-pointer"
            required
          />
        </div>
        <div className="bg-lavanda-50/30 p-3 rounded-2xl border border-lavanda-100 space-y-1.5">
          <label className="block font-extrabold text-tinta-700 text-[11px]">Segunda Foto (img1)</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = (event) => {
                const img = new Image();
                img.src = event.target.result;
                img.onload = () => {
                  const canvas = document.createElement('canvas');
                  const MAX = 500;
                  let w = img.width, h = img.height;
                  if (w > h) { if (w > MAX) { h *= MAX / w; w = MAX; } }
                  else { if (h > MAX) { w *= MAX / h; h = MAX; } }
                  canvas.width = w; canvas.height = h;
                  const ctx = canvas.getContext('2d');
                  ctx.drawImage(img, 0, 0, w, h);
                  setFileImg1(canvas.toDataURL('image/jpeg', 0.5));
                };
              };
              reader.readAsDataURL(file);
            }}
            className="w-full text-xs text-tinta-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-lavanda-100 file:text-lavanda-600 hover:file:bg-lavanda-200 transition-all cursor-pointer"
          />
        </div>
      </div>
      <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-lavanda-100">
        <button
          type="button"
          onClick={() => setIsAddModalOpen(false)}
          className="bg-tinta-100 hover:bg-tinta-100 text-tinta-700 font-extrabold px-4 py-2.5 rounded-2xl text-xs transition-all shadow-2xs"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isUploading}
          className="bg-lavanda-500 hover:bg-lavanda-600 text-white font-extrabold px-6 py-2.5 rounded-2xl text-xs shadow-lg shadow-lavanda-500/30 transition-all disabled:opacity-50 active:scale-95"
        >
          {isUploading ? "Subiendo fotos y guardando..." : "Guardar Producto ✨"}
        </button>
      </div>
    </form>
  </div>
</div>
)}
    {isEditModalOpen && editingItemData && (
<div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 transition-all animate-fade-in">
    <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 md:p-7 max-w-lg w-full shadow-2xl shadow-lavanda-600/20 border border-lavanda-100 space-y-5 my-auto max-h-[90vh] overflow-y-auto transition-all duration-300 ease-out transform scale-100 opacity-100">
      <div className="flex items-center justify-between border-b border-lavanda-100 pb-4">
        <h3 className="text-sm font-extrabold text-tinta-700 uppercase tracking-wider flex items-center gap-2.5">
          <span className="flex items-center justify-center w-8 h-8 rounded-2xl bg-lavanda-100 text-lavanda-600 shadow-inner text-base">✏️</span>
          Editar Producto en Inventario
        </h3>
        <button
          type="button"
          onClick={() => setIsEditModalOpen(false)}
          className="w-8 h-8 rounded-2xl bg-tinta-100 hover:bg-rose-100 text-tinta-300 hover:text-rose-600 font-bold text-xs flex items-center justify-center transition-all"
        >
          ✕
        </button>
      </div>
      <form onSubmit={handleUpdateInventario} className="space-y-4 text-xs">
        <div>
          <label className="block font-extrabold text-tinta-700 mb-1.5">Nombre del producto *</label>
          <input
            type="text"
            value={editingItemData.nombre || ""}
            onChange={(e) => setEditingItemData({...editingItemData, nombre: e.target.value})}
            className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
            required
          />
        </div>
        <div>
          <label className="block font-extrabold text-tinta-700 mb-1.5">Proveedor *</label>
          <input
            type="text"
            value={editingItemData.proveedor || ""}
            onChange={(e) => setEditingItemData({...editingItemData, proveedor: e.target.value})}
            className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
            required
          />
        </div>
        <div>
          <label className="block font-extrabold text-tinta-700 mb-1.5">Descripción</label>
          <textarea
            value={editingItemData.descripcion || ""}
            onChange={(e) => setEditingItemData({...editingItemData, descripcion: e.target.value})}
            className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all resize-none"
            rows="2"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-extrabold text-tinta-700 mb-1.5">Categoría</label>
            <select
              value={editingItemData.categoria || "General"}
              onChange={(e) => setEditingItemData({...editingItemData, categoria: e.target.value})}
              className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
            >
              <option value="General">General</option>
              {categorias.map(cat => (
                <option key={cat.id} value={cat.nombre}>{cat.nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-extrabold text-tinta-300 mb-1.5">Stock Disponible (No editable)</label>
            <input
              type="number"
              value={editingItemData.udisponibles ?? ""}
              disabled
              className="w-full bg-tinta-100 border border-tinta-100 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-300 cursor-not-allowed shadow-inner"
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block font-extrabold text-tinta-700 mb-1.5">Costo ($) *</label>
            <input
              type="number"
              value={editingItemData.costo ?? ""}
              onChange={(e) => {
                const nuevoCosto = e.target.value;
                setEditingItemData({
                  ...editingItemData,
                  costo: nuevoCosto,
                  precio: Number(nuevoCosto) === 0 ? (editingItemData.precio || "") : editingItemData.precio
                });
              }}
              className="w-full bg-lavanda-50/30 border border-lavanda-200/80 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner transition-all"
              required
            />
          </div>
          <div>
            <label className="block font-extrabold text-tinta-700 mb-1.5">% Margen</label>
            <select
              value={editingItemData.porcentajeGanancia || 50}
              onChange={(e) => setEditingItemData({...editingItemData, porcentajeGanancia: Number(e.target.value)})}
              disabled={Number(editingItemData.costo) === 0}
              className={`w-full rounded-2xl px-2 py-2.5 text-xs font-bold focus:outline-none transition-all ${
                Number(editingItemData.costo) === 0
                  ? "bg-tinta-100 border border-tinta-100 text-tinta-300 cursor-not-allowed"
                  : "bg-lavanda-50/30 border border-lavanda-200/80 text-tinta-700 focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner"
              }`}
            >
              {Array.from({ length: 19 }, (_, i) => (i + 1) * 5).map((p) => (
                <option key={p} value={p}>{p}%</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-extrabold text-tinta-700 mb-1.5">Precio Final *</label>
            <input
              type={Number(editingItemData.costo) === 0 ? "number" : "text"}
              value={
                Number(editingItemData.costo) === 0
                  ? (editingItemData.precio ?? "")
                  : (() => {
                      const costoNum = Number(editingItemData.costo) || 0;
                      const porc = Number(editingItemData.porcentajeGanancia) || 50;
                      const divisor = 1 - (porc / 100);
                      const precioFinal = divisor > 0 ? costoNum / divisor : costoNum;
                      return precioFinal ? Math.round(precioFinal) : 0;
                    })()
              }
              disabled={Number(editingItemData.costo) !== 0}
              onChange={(e) => {
                if (Number(editingItemData.costo) === 0) {
                  setEditingItemData({ ...editingItemData, precio: e.target.value });
                }
              }}
              className={`w-full rounded-2xl px-3.5 py-2.5 text-xs font-bold ${
                Number(editingItemData.costo) === 0
                  ? "bg-lavanda-50/30 border border-lavanda-200/80 text-tinta-700 focus:outline-none focus:border-lavanda-500 focus:ring-2 focus:ring-lavanda-200 shadow-inner"
                  : "bg-lavanda-100/40 border border-lavanda-200 text-lavanda-600 cursor-not-allowed shadow-inner"
              }`}
              required={Number(editingItemData.costo) === 0}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 bg-gradient-to-r from-lavanda-50/80 to-chicle-50/50 p-3.5 rounded-2xl border border-lavanda-100 items-center shadow-xs">
          <div>
            <label className="block font-extrabold text-lavanda-600 mb-1.5">% Descuento aplicable</label>
            <select
              value={editingItemData.porcentajeDescuento || 0}
              onChange={(e) => setEditingItemData({...editingItemData, porcentajeDescuento: Number(e.target.value)})}
              className="w-full bg-white border border-lavanda-200 rounded-xl px-3 py-2 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 shadow-2xs"
            >
              {Array.from({ length: 21 }, (_, i) => i * 5).map((p) => (
                <option key={p} value={p}>{p}% {p === 0 ? "(Sin desc.)" : ""}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-extrabold text-lavanda-600 mb-1.5">Precio con Descuento</label>
            <div className="w-full bg-white border border-lavanda-200/80 rounded-xl px-3 py-2 text-xs font-extrabold text-lavanda-500 flex items-center shadow-2xs">
              {(() => {
                const precioBase = Number(editingItemData.costo) === 0
                  ? (Number(editingItemData.precio) || 0)
                  : (() => {
                      const costoNum = Number(editingItemData.costo) || 0;
                      const porc = Number(editingItemData.porcentajeGanancia) || 50;
                      const divisor = 1 - (porc / 100);
                      return divisor > 0 ? costoNum / divisor : costoNum;
                    })();
                const desc = Number(editingItemData.porcentajeDescuento) || 0;
                const precioConDesc = precioBase * (1 - desc / 100);
                return `$${Math.round(precioConDesc).toLocaleString()}`;
              })()}
            </div>
          </div>
        </div>

        {/* 🌟 NUEVO: Botón de Encender / Apagar Promoción */}
        <div className="bg-chicle-50/20 p-3.5 rounded-2xl border border-chicle-100 space-y-1.5">
          <label className="block font-extrabold text-tinta-700 text-[11px]">Estado de Promoción ✨</label>
          <button
            type="button"
            onClick={() => {
              const estadoActual = editingItemData.promocion === "true" || editingItemData.promocion === true;
              setEditingItemData({ ...editingItemData, promocion: !estadoActual ? "true" : "false" });
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-extrabold transition-all shadow-sm ${
              editingItemData.promocion === "true" || editingItemData.promocion === true
                ? "bg-chicle-600 hover:bg-chicle-700 border-chicle-700 text-white shadow-chicle-500/20"
                : "bg-tinta-100 hover:bg-tinta-300 border-tinta-300 text-tinta-500 shadow-tinta-100/20"
            }`}
          >
            <span className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${
                editingItemData.promocion === "true" || editingItemData.promocion === true ? "bg-white animate-pulse" : "bg-tinta-300"
              }`}></span>
              {editingItemData.promocion === "true" || editingItemData.promocion === true ? "🔥 En Promoción (Encendido)" : "💤 Sin Promoción (Apagado)"}
            </span>
            <span className="bg-black/10 hover:bg-black/20 px-2.5 py-1 rounded-lg text-xs text-white transition-all">
              Click para cambiar 🔄
            </span>
          </button>
        </div>

        <div className="bg-lavanda-50/20 p-3.5 rounded-2xl border border-lavanda-100 space-y-1.5">
          <label className="block font-extrabold text-tinta-700 text-[11px]">Estado del Producto</label>
          <button
            type="button"
            onClick={() => {
              setEditingItemData({ ...editingItemData, estado: !editingItemData.estado });
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-extrabold transition-all shadow-sm ${
              editingItemData.estado
                ? "bg-menta-500 hover:bg-menta-600 border-menta-600 text-white shadow-menta-500/20"
                : "bg-rose-500 hover:bg-rose-600 border-rose-600 text-white shadow-rose-500/20"
            }`}
          >
            <span className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${
                editingItemData.estado ? "bg-white animate-pulse" : "bg-white/70"
              }`}></span>
              {editingItemData.estado ? "🟢 Activo (Encendido)" : "🔴 Inactivo (Apagado)"}
            </span>
            <span className="bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-lg text-xs text-white transition-all">
              Click para cambiar 🔄
            </span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="bg-lavanda-50/30 p-3 rounded-2xl border border-lavanda-100 space-y-1.5">
            <label className="block font-extrabold text-tinta-700 text-[11px]">Foto Principal (img)</label>
            {editingItemData.img && <img src={editingItemData.img} alt="Actual" className="w-12 h-12 object-cover rounded-xl mb-1.5 border border-lavanda-200 shadow-xs" />}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (event) => {
                  const img = new Image();
                  img.src = event.target.result;
                  img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const MAX = 500;
                    let w = img.width, h = img.height;
                    if (w > h) { if (w > MAX) { h *= MAX / w; w = MAX; } }
                    else { if (h > MAX) { w *= MAX / h; h = MAX; } }
                    canvas.width = w; canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    setEditFileImg(canvas.toDataURL('image/jpeg', 0.5));
                  };
                };
                reader.readAsDataURL(file);
              }}
              className="w-full text-xs text-tinta-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-lavanda-100 file:text-lavanda-600 hover:file:bg-lavanda-200 transition-all cursor-pointer"
            />
          </div>
          <div className="bg-lavanda-50/30 p-3 rounded-2xl border border-lavanda-100 space-y-1.5">
            <label className="block font-extrabold text-tinta-700 text-[11px]">Segunda Foto (img1)</label>
            {editingItemData.img1 && <img src={editingItemData.img1} alt="Actual 1" className="w-12 h-12 object-cover rounded-xl mb-1.5 border border-lavanda-200 shadow-xs" />}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (event) => {
                  const img = new Image();
                  img.src = event.target.result;
                  img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const MAX = 500;
                    let w = img.width, h = img.height;
                    if (w > h) { if (w > MAX) { h *= MAX / w; w = MAX; } }
                    else { if (h > MAX) { w *= MAX / h; h = MAX; } }
                    canvas.width = w; canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    setEditFileImg1(canvas.toDataURL('image/jpeg', 0.5));
                  };
                };
                reader.readAsDataURL(file);
              }}
              className="w-full text-xs text-tinta-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-lavanda-100 file:text-lavanda-600 hover:file:bg-lavanda-200 transition-all cursor-pointer"
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-lavanda-100">
          <button
            type="button"
            onClick={() => setIsEditModalOpen(false)}
            className="bg-tinta-100 hover:bg-tinta-100 text-tinta-700 font-extrabold px-4 py-2.5 rounded-2xl text-xs transition-all shadow-2xs"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isUploading}
            className="bg-lavanda-500 hover:bg-lavanda-600 text-white font-extrabold px-6 py-2.5 rounded-2xl text-xs shadow-lg shadow-lavanda-500/30 transition-all disabled:opacity-50 active:scale-95"
          >
            {isUploading ? "Actualizando..." : "Guardar Cambios ✨"}
          </button>
        </div>
      </form>
    </div>
  </div>
)}
      {detailModal.isOpen && detailModal.item && (
       <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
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
        <div className="bg-menta-50/60 border border-menta-100 p-2 rounded-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-menta-600/80 block">Costo</span>
          <p className="font-extrabold text-menta-600 text-xs">${Number(detailModal.item.costo || 0).toLocaleString()}</p>
        </div>
        <div className="bg-lavanda-50/60 border border-lavanda-100 p-2 rounded-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-lavanda-500/80 block">Precio Venta</span>
          <p className="font-extrabold text-lavanda-500 text-xs">${Number(detailModal.item.precio || 0).toLocaleString()}</p>
        </div>
        <div className="bg-sky-50/60 border border-sky-100 p-2 rounded-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-sky-600/80 block">Stock Disponible</span>
          <p className="font-extrabold text-sky-700 text-xs">{detailModal.item.udisponibles ?? detailModal.item.stockactual ?? 0} unids</p>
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
        <div className="bg-tinta-50 p-2 rounded-xl border border-tinta-100">
          <span className="text-[11px] font-bold uppercase tracking-wider text-tinta-300 block">% Ganancia</span>
          <strong className="text-tinta-700 text-xs">{detailModal.item.porcentajeGanancia ?? 50}%</strong>
        </div>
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
</div>
      )}
      {deleteModal.isOpen && (
       <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-xs w-full shadow-2xl border border-tinta-100 space-y-4 text-center animate-fadeIn">
            <div className="text-3xl">⚠️</div>
            <div className="space-y-1">
              <h4 className="text-xs font-extrabold text-tinta uppercase tracking-wider">¿Estás seguro?</h4>
              <p className="text-[11px] text-tinta-500">
                Estás a punto de eliminar a <strong className="text-tinta-700">{deleteModal.name}</strong> del inventario. Esta acción no se puede deshacer.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setDeleteModal({ isOpen: false, id: null, name: "", isMultiple: false })}
                className="bg-tinta-100 hover:bg-tinta-100 text-tinta-700 font-bold px-4 py-2 rounded-xl text-xs flex-1"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  try {
                    if (deleteModal.isMultiple) {
                      for (const id of deleteModal.id) {
                        await deleteDoc(doc(db, "inventario", id));
                      }
                    } else {
                      await deleteDoc(doc(db, "inventario", deleteModal.id));
                    }
                    setDeleteModal({ isOpen: false, id: null, name: "", isMultiple: false });
                    triggerSuccessAlert("Producto eliminado");
                  } catch (error) {
                    console.error("Error al eliminar:", error);
                    triggerErrorAlert("No se pudo eliminar el producto");
                  }
                }}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex-1 shadow-md shadow-rose-600/20"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

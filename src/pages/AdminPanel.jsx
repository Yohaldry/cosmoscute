import {useState, useEffect, useMemo, Suspense} from 'react';
import { lazyConReintento } from '../lib/actualizacion';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { subirImagen, optimizarImg, IMAGEN_POR_DEFECTO } from "../lib/cloudinary";
import { notificar, confirmar } from "../components/ui/Notificaciones";
import Logo from "../components/ui/Logo";
import { CieloEstrellado } from "../components/ui/Cosmos";
import {
  Package, ClipboardList, ArrowLeftRight, BarChart3, Image as ImageIcon, ShoppingBag,
  LogOut, ChevronsLeft, ChevronsRight, Tags, X, Search, Pencil, Trash2, Camera, Store, Plus, AlertTriangle, Gift, ClipboardCheck, Calculator, CreditCard, Wallet, ShieldCheck, Crown, Handshake, Star,
} from "lucide-react";
import { useSesionPanel, SesionContext, seccionPermitida, puedeRol } from "../lib/auth";
import PantallaAcceso from "./acceso/PantallaAcceso";

// Cada pestaña del panel se descarga solo cuando se abre por primera vez.
const ProductosBingo = lazyConReintento(() => import("./bingoinfo/ProductosBingo"));
const InventarioGeneral = lazyConReintento(() => import("../pages/InventarioGeneral"));
const Visitas = lazyConReintento(() => import("./estadisticas_web/View"));
const CalendarioEfectos = lazyConReintento(() => import('./efectos/CalendarioEfectos'));
const PanelDePedidos = lazyConReintento(() => import('./Pedidos/PanelDePedidos').then(m => ({ default: m.PanelDePedidos })));
const Movimientos = lazyConReintento(() => import('./movimientos/Movimientos'));
const PedidosInternos = lazyConReintento(() => import('./pedidosinternos/PedidosInternos'));
const Caja = lazyConReintento(() => import('./caja/Caja'));
const InventarioDelMes = lazyConReintento(() => import('./inventario/ConteoInventario'));
const MigrarImagenes = lazyConReintento(() => import("./MigrarImagenes"));
const Equipo = lazyConReintento(() => import('./equipo/Equipo'));
const Socios = lazyConReintento(() => import('./socios/Socios'));
const SimuladorCombos = lazyConReintento(() => import('./inventario/SimuladorCombos'));
const MediosPago = lazyConReintento(() => import('./mediospago/MediosPago'));
const ResenasAdmin = lazyConReintento(() => import('./resenas/ResenasAdmin'));

const CargandoPestana = () => (
  <div className="flex flex-1 flex-col gap-3 p-4">
    <div className="esqueleto h-10 w-1/3" />
    <div className="esqueleto h-24" />
    <div className="esqueleto h-24" />
    <div className="esqueleto h-24" />
  </div>
);

// Pestañas del panel: título, etiqueta corta (móvil), icono y color
const PESTANAS = [
  { id: "bingo-productos", titulo: "Bingo productos", corto: "Bingo", icono: Package, tono: "bg-chicle-100 text-chicle-700" },
  { id: "inventario-general", titulo: "Inventario general", corto: "Inventario", icono: ClipboardList, tono: "bg-lavanda-100 text-lavanda-600" },
  { id: "movimientos", titulo: "Historial de movimientos", corto: "Historial", icono: ArrowLeftRight, tono: "bg-menta-100 text-menta-600" },
  { id: "pedidos", titulo: "Pedidos", corto: "Pedidos", icono: ShoppingBag, tono: "bg-durazno-100 text-durazno-500" },
  { id: "socios", titulo: "Mayoristas y dropshipping", corto: "Socios", icono: Handshake, tono: "bg-durazno-100 text-durazno-500" },
  { id: "caja", titulo: "Caja y finanzas", corto: "Caja", icono: Wallet, tono: "bg-menta-100 text-menta-600" },
  { id: "medios-pago", titulo: "Medios de pago", corto: "Pagos", icono: CreditCard, tono: "bg-chicle-100 text-chicle-700" },
  { id: "resenas", titulo: "Reseñas de clientes", corto: "Reseñas", icono: Star, tono: "bg-limon-200 text-tinta" },
  { id: "banners-promociones", titulo: "Efectos de temporada", corto: "Efectos", icono: ImageIcon, tono: "bg-limon-200 text-tinta" },
  { id: "estadisticas", titulo: "Estadísticas y visitas", corto: "Stats", icono: BarChart3, tono: "bg-cielo-100 text-cielo-400" },
  { id: "equipo", titulo: "Equipo y seguridad", corto: "Equipo", icono: ShieldCheck, tono: "bg-durazno-100 text-durazno-500" },
];

const TAB_STORAGE_KEY = "cosmos_admin_active_tab_v1";
const DRAFT_STORAGE_KEY = "cosmos_admin_draft_v1";

const getSavedDraft = () => {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

/** Puerta de entrada: inicio de sesión y, una vez dentro, el panel según el rol. */
export default function AdminPanel() {
  const sesion = useSesionPanel();
  const valor = useMemo(() => {
    const rol = sesion.perfil?.rol || null;
    return {
      usuario: sesion.usuario, perfil: sesion.perfil, rol, esAdmin: rol === "admin",
      puede: (permiso) => puedeRol(rol, permiso), sesionId: sesion.sesionId, cerrarSesion: sesion.cerrarSesion,
    };
  }, [sesion.usuario, sesion.perfil, sesion.sesionId, sesion.cerrarSesion]);

  if (sesion.estado === "cargando") return <PantallaCarga texto="Verificando tu sesión…" />;
  if (sesion.estado !== "dentro") return <PantallaAcceso aviso={sesion.aviso} />;
  return (
    <SesionContext.Provider value={valor}>
      <PanelAdmin sesion={valor} />
    </SesionContext.Provider>
  );
}

function PantallaCarga({ texto }) {
  return (
    <div className="bg-galaxia relative flex min-h-dvh flex-col items-center justify-center gap-5 overflow-hidden px-4">
      <CieloEstrellado />
      <div className="animate-float"><Logo tamano="lg" conTexto={false} /></div>
      <div className="relative w-56 text-center">
        <p className="font-display text-lg font-semibold text-white">{texto}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-lavanda-300 via-chicle-300 to-lavanda-400 animate-[shimmer_1.4s_ease-in-out_infinite]" style={{ backgroundSize: "200% 100%" }} />
        </div>
      </div>
    </div>
  );
}

function PanelAdmin({ sesion }) {
  const savedDraft = useMemo(() => getSavedDraft(), []);
  const pestanas = useMemo(() => PESTANAS.filter((p) => seccionPermitida(sesion.rol, p.id)), [sesion.rol]);

  const [isLoading, setIsLoading] = useState(true);
  // Pedido que se abre al llegar a Pedidos desde otra sección (p. ej. Caja › Por cobrar)
  const [pedidoParaAbrir, setPedidoParaAbrir] = useState(null);
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const guardada = localStorage.getItem(TAB_STORAGE_KEY);
      return PESTANAS.some((p) => p.id === guardada && seccionPermitida(sesion.rol, p.id)) ? guardada : "bingo-productos";
    } catch {
      return "bingo-productos";
    }
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [creandoPedido, setCreandoPedido] = useState(false);
  const [vistaInventario, setVistaInventario] = useState("productos");
  const [abrirNuevoCombo, setAbrirNuevoCombo] = useState(false);
  const [productos, setProductos] = useState([]);
  const [inventario, setInventario] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [catCustomId, setCatCustomId] = useState(savedDraft.catCustomId || '');
  const [isProductModalOpen, setIsProductModalOpen] = useState(Boolean(savedDraft.isProductModalOpen));
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(Boolean(savedDraft.isCategoryModalOpen));
  
  const [prodNombre, setProdNombre] = useState(savedDraft.prodNombre || "");
  const [prodCodigo, setProdCodigo] = useState(savedDraft.prodCodigo || "");
  const [prodCategoria, setProdCategoria] = useState(savedDraft.prodCategoria || "General");
  const [prodPrecio, setProdPrecio] = useState(savedDraft.prodPrecio || "");
  const [prodStockActual, setProdStockActual] = useState(savedDraft.prodStockActual || "");
  const [prodPortada, setProdPortada] = useState(savedDraft.prodPortada || "");

  // Estados para Categorías (Crear / Editar / Buscar)
  const [catNombre, setCatNombre] = useState(savedDraft.catNombre || "");
  const [catSearch, setCatSearch] = useState(savedDraft.catSearch || "");
  const [editingCategory, setEditingCategory] = useState(savedDraft.editingCategory || null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  // Agrega estos estados al inicio de tu función AdminPanel
  const [catImageFile, setCatImageFile] = useState(null);
  const [catImagePreview, setCatImagePreview] = useState(savedDraft.catImagePreview || '');
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, type: null, id: null, name: "", isMultiple: false });

  useEffect(() => {
    try {
      localStorage.setItem(TAB_STORAGE_KEY, activeTab);
    } catch {}
  }, [activeTab]);

  useEffect(() => {
    try {
      const draftToSave = {
        isProductModalOpen,
        isCategoryModalOpen,
        prodNombre,
        prodCodigo,
        prodCategoria,
        prodPrecio,
        prodStockActual,
        prodPortada,
        catNombre,
        catCustomId,
        catSearch,
        editingCategory,
        catImagePreview: catImageFile ? "" : catImagePreview
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftToSave));
    } catch {}
  }, [
    isProductModalOpen,
    isCategoryModalOpen,
    prodNombre,
    prodCodigo,
    prodCategoria,
    prodPrecio,
    prodStockActual,
    prodPortada,
    catNombre,
    catCustomId,
    catSearch,
    editingCategory,
    catImageFile,
    catImagePreview
  ]);

  // Las alertas de todo el panel usan el sistema global de notificaciones
  const triggerSuccessAlert = (message) => notificar.exito(message);
  const triggerErrorAlert = (message) => notificar.error(message);

  const fetchCategorias = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, 'categorias'));
      const lista = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setCategorias(lista);
    } catch (error) {
      console.error("Error al cargar categorías:", error);
    }
  };

  const handleLogout = async () => {
    const ok = await confirmar({ titulo: "¿Cerrar sesión?", mensaje: "Tendrás que volver a iniciar sesión en este dispositivo.", textoConfirmar: "Cerrar sesión" });
    if (ok) sesion.cerrarSesion();
  };

  useEffect(() => {
    // La pantalla de carga se oculta en cuanto llegan los primeros datos (sin espera fija).
    const finCarga = () => setIsLoading(false);
    const unsubProd = onSnapshot(collection(db, "productos"), (snapshot) => {
      setProductos(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      finCarga();
    }, finCarga);
    const unsubInv = onSnapshot(collection(db, "inventario"), (snapshot) => {
      setInventario(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      finCarga();
    }, finCarga);
    const unsubCat = onSnapshot(collection(db, "categorias"), (snapshot) => {
      setCategorias(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => {
      unsubProd();
      unsubInv();
      unsubCat();
    };
  }, []);

  const availableMissingCodes = useMemo(() => {
    const existingCodes = new Set(productos.map(p => String(p.codigo).padStart(2, '0')));
    const missing = [];
    for (let i = 0; i < 100; i++) {
      const codeStr = String(i).padStart(2, '0');
      if (!existingCodes.has(codeStr)) {
        missing.push(codeStr);
      }
    }
    return missing;
  }, [productos]);

  const filteredCategorias = useMemo(() => {
    if (!catSearch.trim()) return categorias;
    return categorias.filter(cat => 
      cat.nombre.toLowerCase().includes(catSearch.toLowerCase())
    );
  }, [categorias, catSearch]);

  const handleUpdateProduct = async (id, updatedFields) => {
    try {
      const docRef = doc(db, "productos", id);
      await updateDoc(docRef, updatedFields);
      triggerSuccessAlert("Producto actualizado");
    } catch (error) {
      console.error("Error actualizando producto:", error);
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, "productos"), {
        codigo: String(prodCodigo).padStart(2, '0'),
        nombre: prodNombre,
        categoria: prodCategoria,
        precio: Number(prodPrecio) || 0,
        stockactual: Number(prodStockActual) || 0,
        portada: prodPortada || ""
      });
      setIsProductModalOpen(false);
      setProdNombre("");
      setProdCodigo("");
      setProdPrecio("");
      setProdStockActual("");
      setProdPortada("");
      triggerSuccessAlert("Producto creado con éxito");
    } catch (error) {
      console.error("Error al crear producto:", error);
    }
  };

  const handleDeleteProductRequest = (target, isMultiple = false) => {
    if (isMultiple) {
      setDeleteModal({
        isOpen: true,
        type: "productos-multi",
        id: target,
        name: `${target.length} productos seleccionados`,
        isMultiple: true
      });
    } else {
      const prod = productos.find(p => p.id === target);
      setDeleteModal({
        isOpen: true,
        type: "producto",
        id: target,
        name: prod?.nombre || "este producto",
        isMultiple: false
      });
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    try {
      let imageUrl = editingCategory?.image || IMAGEN_POR_DEFECTO;

      if (catImageFile) {
        try {
          imageUrl = await subirImagen(catImageFile);
        } catch (uploadError) {
          notificar.error(`No se pudo subir la imagen: ${uploadError.message || 'Bad Request'}`);
          return;
        }
      }

      const categoryData = {
        nombre: catNombre.trim().toUpperCase(),
        image: imageUrl,
        subtitle: 'Colección Exclusiva',
        idpersonalizado: catCustomId.trim().toUpperCase()
      };

      if (editingCategory) {
        const categoryRef = doc(db, 'categorias', editingCategory.id);
        await updateDoc(categoryRef, categoryData);
      } else {
        await addDoc(collection(db, 'categorias'), categoryData);
      }

      // Limpiar y recargar
      setCatNombre('');
      setCatCustomId('');
      setCatImageFile(null);
      setCatImagePreview('');
      setEditingCategory(null);
      setIsCategoryModalOpen(false);
      fetchCategorias();
      notificar.exito(editingCategory ? "Categoría actualizada" : "Categoría creada");

    } catch (error) {
      console.error("Error al guardar la categoría:", error);
      notificar.error("Hubo un error al guardar la categoría.");
    }
  };

  const handleEditCategoryClick = (cat) => {
    setEditingCategory(cat);
    setCatNombre(cat.nombre || '');
    setCatImagePreview(cat.image || '');
    setCatCustomId(cat.idpersonalizado || '');
    setCatImageFile(null);
  };

  const handleCancelCategoryEdit = () => {
    setEditingCategory(false);
    setCatNombre('');
    setCatCustomId('');
    setCatImagePreview('');
    setCatImageFile(null);
  };

  const handleDeleteCategoryRequest = (id) => {
    const cat = categorias.find(c => c.id === id);
    setDeleteModal({
      isOpen: true,
      type: "categoria",
      id: id,
      name: cat?.nombre || "esta categoría",
      isMultiple: false
    });
  };

  const executeDelete = async () => {
    try {
      if (deleteModal.type === "producto") {
        await deleteDoc(doc(db, "productos", deleteModal.id));
        triggerSuccessAlert("Producto eliminado");
      } else if (deleteModal.type === "productos-multi") {
        for (const id of deleteModal.id) {
          await deleteDoc(doc(db, "productos", id));
        }
        triggerSuccessAlert("Productos seleccionados eliminados");
      } else if (deleteModal.type === "categoria") {
        await deleteDoc(doc(db, "categorias", deleteModal.id));
        triggerSuccessAlert("Categoría eliminada");
      }
    } catch (error) {
      console.error("Error al eliminar:", error);
      triggerErrorAlert("Error al eliminar el elemento");
    } finally {
      setDeleteModal({ isOpen: false, type: null, id: null, name: "", isMultiple: false });
    }
  };

  const cerrarEliminar = () => setDeleteModal({ isOpen: false, type: null, id: null, name: "", isMultiple: false });
  const abrirCategorias = () => { setEditingCategory(null); setCatNombre(""); setCatSearch(""); setIsCategoryModalOpen(true); };
  const pestanaActual = pestanas.find((p) => p.id === activeTab) || pestanas[0];
  const esAdmin = sesion.esAdmin;

  /* ───────────── Carga inicial ───────────── */
  if (isLoading) return <PantallaCarga texto="Preparando tu panel…" />;

  /* ───────────── Panel ───────────── */
  return (
    <div className="flex h-dvh overflow-hidden bg-papel text-tinta">
      {/* Barra lateral (escritorio) */}
      <aside className={`bg-estrellas-lila hidden shrink-0 flex-col border-r-2 border-lavanda-100 bg-gradient-to-b from-lavanda-100 via-lavanda-50 to-papel transition-[width] duration-300 md:flex ${isSidebarCollapsed ? "w-[84px]" : "w-64"}`}>
        <div className={`flex h-20 items-center border-b border-tinta-50 ${isSidebarCollapsed ? "justify-center px-2" : "px-5"}`}>
          <Logo tamano="sm" conTexto={!isSidebarCollapsed} subtitulo="admin" />
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Secciones del panel">
          {!isSidebarCollapsed && <p className="px-3 pb-2 pt-1 text-[11px] font-bold uppercase tracking-widest text-tinta-300">Gestión</p>}
          {pestanas.map((p) => {
            const activa = p.id === activeTab;
            const Icono = p.icono;
            return (
              <button
                key={p.id}
                onClick={() => setActiveTab(p.id)}
                title={isSidebarCollapsed ? p.titulo : undefined}
                className={`group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold transition-all ${isSidebarCollapsed ? "justify-center" : ""} ${activa ? `${p.tono} border-2 border-tinta shadow-sticker-sm` : "border-2 border-transparent text-tinta-500 hover:bg-tinta-50 hover:text-tinta"}`}
              >
                <Icono className={`h-5 w-5 shrink-0 transition-transform ${activa ? "" : "group-hover:scale-110"}`} />
                {!isSidebarCollapsed && <span className="truncate">{p.titulo}</span>}
              </button>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-tinta-50 p-3">
          <a href="/" target="_blank" rel="noopener noreferrer" className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold text-tinta-500 transition hover:bg-menta-50 hover:text-menta-600 ${isSidebarCollapsed ? "justify-center" : ""}`} title="Ver tienda">
            <Store className="h-5 w-5 shrink-0" />{!isSidebarCollapsed && "Ver tienda"}
          </a>
          <TarjetaUsuario sesion={sesion} compacta={isSidebarCollapsed} />
          <button onClick={handleLogout} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold text-tinta-500 transition hover:bg-red-50 hover:text-red-500 ${isSidebarCollapsed ? "justify-center" : ""}`} title="Cerrar sesión">
            <LogOut className="h-5 w-5 shrink-0" />{!isSidebarCollapsed && "Cerrar sesión"}
          </button>
          <button onClick={() => setIsSidebarCollapsed((v) => !v)} className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl bg-tinta-50 py-2 text-xs font-bold text-tinta-500 transition hover:bg-tinta-100" aria-label={isSidebarCollapsed ? "Expandir menú" : "Contraer menú"}>
            {isSidebarCollapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Contraer</>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Encabezado */}
        <header className="relative z-20 flex shrink-0 items-center gap-3 border-b border-tinta-50 bg-white/90 px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur sm:px-5 md:h-20 md:pt-2.5">
          <div className="md:hidden"><Logo tamano="sm" conTexto={false} /></div>
          <span className={`hidden h-11 w-11 shrink-0 place-items-center rounded-2xl border-2 border-tinta md:grid ${pestanaActual.tono}`}>
            <pestanaActual.icono className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="hidden text-xs font-bold uppercase tracking-widest text-tinta-300 sm:block">Panel Cosmos Cute</p>
            <h1 className="truncate text-lg font-bold leading-tight text-tinta sm:text-2xl">{pestanaActual.titulo}</h1>
          </div>
          {activeTab === "inventario-general" && esAdmin && (
            <button onClick={abrirCategorias} className="btn-secundario px-3 py-2 text-sm sm:px-4">
              <Tags className="h-4 w-4 text-lavanda-500" /><span className="hidden sm:inline">Categorías</span>
            </button>
          )}
          {/* Acciones de sesión en móvil */}
          <div className="relative md:hidden">
            <button onClick={() => setIsMobileMenuOpen((v) => !v)} className="grid h-10 w-10 place-items-center rounded-2xl border-2 border-tinta-100 bg-white text-tinta-500" aria-label="Opciones de sesión" aria-expanded={isMobileMenuOpen}>
              {isMobileMenuOpen ? <X className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}
            </button>
            {isMobileMenuOpen && (
              <>
                <button className="fixed inset-0 z-10 cursor-default" onClick={() => setIsMobileMenuOpen(false)} aria-label="Cerrar menú" />
                <div className="absolute right-0 top-12 z-20 w-60 overflow-hidden rounded-3xl border-2 border-tinta bg-white p-1.5 shadow-sticker animate-zoom-in">
                  <a href="/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold text-tinta-700 hover:bg-menta-50"><Store className="h-4 w-4 text-menta-600" /> Ver tienda</a>
                  <div className="border-b border-tinta-50 px-1.5 pb-1.5"><TarjetaUsuario sesion={sesion} /></div>
                  <button onClick={() => { setIsMobileMenuOpen(false); handleLogout(); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold text-red-500 hover:bg-red-50"><LogOut className="h-4 w-4" /> Cerrar sesión</button>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Aviso para migrar a Cloudinary las fotos antiguas guardadas en base64 */}
        <Suspense fallback={null}>
          <MigrarImagenes inventario={inventario} />
        </Suspense>

        {/* Contenido de la pestaña */}
        <main className="flex flex-1 flex-col overflow-hidden p-2 pb-[calc(76px+env(safe-area-inset-bottom))] sm:p-4 md:pb-4">
          <div key={activeTab} className="flex flex-1 flex-col overflow-hidden rounded-3xl border-2 border-tinta/10 bg-white shadow-papel animate-fade-in">
            <Suspense fallback={<CargandoPestana />}>
              {activeTab === "bingo-productos" && (
                <div className="flex flex-1 flex-col overflow-hidden p-2">
                  <ProductosBingo
                    productos={productos}
                    categorias={categorias}
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    onOpenProductModal={() => setIsProductModalOpen(true)}
                    onUpdateProduct={handleUpdateProduct}
                    onDeleteProduct={handleDeleteProductRequest}
                    triggerSuccessAlert={triggerSuccessAlert}
                  />
                </div>
              )}
              {activeTab === "inventario-general" && (
                <div className="scroll-suave flex shrink-0 gap-1 overflow-x-auto border-b border-tinta-50 bg-papel px-3 pt-2">
                  {[["productos", "Productos", Package], ["combos", "Combos", Gift], ["simulador", "Simulador", Calculator], ["conteo", "Historial de inventario", ClipboardCheck]].map(([id, texto, Icono]) => (
                    <button key={id} onClick={() => { setVistaInventario(id); setAbrirNuevoCombo(false); }}
                      className={`flex shrink-0 items-center gap-1.5 rounded-t-2xl border-2 border-b-0 px-4 py-2 text-sm font-bold transition ${vistaInventario === id ? "border-tinta/10 bg-white text-lavanda-600" : "border-transparent text-tinta-300 hover:text-tinta-500"}`}>
                      <Icono className="h-4 w-4" /> {texto}
                    </button>
                  ))}
                </div>
              )}
              {activeTab === "inventario-general" && vistaInventario === "conteo" && <InventarioDelMes inventario={inventario} />}
              {activeTab === "inventario-general" && vistaInventario === "simulador" && (
                <SimuladorCombos inventario={inventario} esAdmin={esAdmin} onGuardarCombo={esAdmin ? (combo) => { setAbrirNuevoCombo(combo); setVistaInventario("combos"); } : undefined} />
              )}
              {activeTab === "inventario-general" && vistaInventario === "combos" && (
                <PedidosInternos key={abrirNuevoCombo ? "nuevo" : "lista"} inventario={inventario} modo="combos" abrirNuevoCombo={abrirNuevoCombo} />
              )}
              {activeTab === "inventario-general" && vistaInventario === "productos" && (
                <InventarioGeneral
                  onNuevoCombo={esAdmin ? () => { setVistaInventario("combos"); setAbrirNuevoCombo(true); } : undefined}
                  inventario={inventario}
                  productosBingo={productos}
                  categorias={categorias}
                  availableMissingCodes={availableMissingCodes}
                  onOpenCategoryModal={abrirCategorias}
                  onDeleteCategory={handleDeleteCategoryRequest}
                  triggerSuccessAlert={triggerSuccessAlert}
                  triggerErrorAlert={triggerErrorAlert}
                />
              )}
              {activeTab === "movimientos" && <Movimientos />}
              {activeTab === "caja" && esAdmin && <Caja inventario={inventario} categorias={categorias} onIrAPedido={(p) => { setPedidoParaAbrir(p.firebaseId); setActiveTab("pedidos"); }} />}
              {activeTab === "socios" && esAdmin && <Socios inventario={inventario} />}
              {activeTab === "medios-pago" && esAdmin && <MediosPago />}
              {activeTab === "resenas" && esAdmin && <ResenasAdmin />}
              {activeTab === "banners-promociones" && esAdmin && <div className="scroll-suave flex-1 overflow-y-auto p-3 sm:p-5"><CalendarioEfectos /></div>}
              {activeTab === "pedidos" && (creandoPedido ? (
                <PedidosInternos inventario={inventario} modo="pedido" onVolver={() => setCreandoPedido(false)} onCreado={() => setCreandoPedido(false)} />
              ) : (
                <PanelDePedidos triggerSuccessAlert={triggerSuccessAlert} triggerErrorAlert={triggerErrorAlert} onCrearPedido={() => setCreandoPedido(true)} abrirPedidoId={pedidoParaAbrir} onPedidoAbierto={() => setPedidoParaAbrir(null)} />
              ))}
              {activeTab === "equipo" && esAdmin && <Equipo />}
              {activeTab === "estadisticas" && esAdmin && (
                <div className="flex flex-1 flex-col overflow-hidden p-2">
                  <Visitas />
                </div>
              )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Navegación inferior (móvil) */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t-2 border-tinta/10 bg-white/95 backdrop-blur md:hidden" aria-label="Secciones del panel">
        <div className="no-scrollbar flex overflow-x-auto px-0.5 pt-1.5">
          {pestanas.map((p) => {
            const activa = p.id === activeTab;
            const Icono = p.icono;
            return (
              <button key={p.id} onClick={() => setActiveTab(p.id)} className="flex min-w-[56px] flex-1 flex-col items-center gap-0.5 pb-1.5" aria-current={activa ? "page" : undefined}>
                <span className={`grid h-9 w-10 place-items-center rounded-2xl transition-all duration-300 ${activa ? `${p.tono} -translate-y-0.5 border-2 border-tinta shadow-sticker-sm` : "text-tinta-300"}`}>
                  <Icono className="h-[18px] w-[18px]" />
                </span>
                <span className={`text-[10px] font-bold leading-none ${activa ? "text-tinta" : "text-tinta-300"}`}>{p.corto}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal: nuevo producto del bingo */}
      {isProductModalOpen && (
        <Modal titulo="Nuevo producto" icono={Package} tono="bg-chicle-100 text-chicle-600" onClose={() => setIsProductModalOpen(false)}>
          <form onSubmit={handleAddProduct} className="space-y-4">
            <div>
              <label className="etiqueta">Código</label>
              <select value={prodCodigo} onChange={(e) => setProdCodigo(e.target.value)} className="campo" required>
                <option value="">Selecciona un código…</option>
                {availableMissingCodes.map((code) => <option key={code} value={code}>Código {code}</option>)}
              </select>
            </div>
            <div>
              <label className="etiqueta">Nombre</label>
              <input type="text" value={prodNombre} onChange={(e) => setProdNombre(e.target.value)} placeholder="Ej. Silla…" className="campo" required />
            </div>
            <div>
              <label className="etiqueta">Categoría</label>
              <select value={prodCategoria} onChange={(e) => setProdCategoria(e.target.value)} className="campo">
                <option value="General">General</option>
                {categorias.map((cat) => <option key={cat.id} value={cat.nombre}>{cat.nombre}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="etiqueta">Precio ($)</label>
                <input type="number" inputMode="numeric" value={prodPrecio} onChange={(e) => setProdPrecio(e.target.value)} placeholder="0" className="campo" />
              </div>
              <div>
                <label className="etiqueta">Stock</label>
                <input type="number" inputMode="numeric" value={prodStockActual} onChange={(e) => setProdStockActual(e.target.value)} placeholder="0" className="campo" />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setIsProductModalOpen(false)} className="btn-suave flex-1">Cancelar</button>
              <button type="submit" className="btn-primario flex-1"><Plus className="h-4 w-4" /> Crear producto</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal: categorías */}
      {isCategoryModalOpen && (
        <Modal titulo="Categorías" icono={Tags} tono="bg-lavanda-100 text-lavanda-600" onClose={() => setIsCategoryModalOpen(false)} ancho="sm:max-w-lg">
          <form onSubmit={handleSaveCategory} className="bg-cuadricula space-y-3 rounded-3xl border-2 border-dashed border-lavanda-200 bg-lavanda-50/40 p-4">
            <div className="flex items-center justify-between">
              <p className="font-display text-base font-semibold text-tinta">{editingCategory ? "✏️ Editando categoría" : "✨ Nueva categoría"}</p>
              {editingCategory && <button type="button" onClick={handleCancelCategoryEdit} className="text-sm font-bold text-red-500 hover:underline">Cancelar edición</button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="etiqueta">ID único</label>
                <input type="text" value={catCustomId} onChange={(e) => setCatCustomId(e.target.value)} placeholder="Ej. LIB" className="campo uppercase" required />
              </div>
              <div>
                <label className="etiqueta">Nombre</label>
                <input type="text" value={catNombre} onChange={(e) => setCatNombre(e.target.value)} placeholder="Ej. Libretas" className="campo uppercase" required />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-tinta-100 bg-white p-2.5 transition hover:border-lavanda-300">
              <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-lavanda-50 text-lavanda-500">
                {catImagePreview ? <img src={catImagePreview} alt="Vista previa" className="h-full w-full object-cover" /> : <Camera className="h-5 w-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-tinta">{catImageFile ? catImageFile.name : "Elegir foto"}</span>
                <span className="block text-xs text-tinta-300">Toca para subir desde tu dispositivo</span>
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) {
                    setCatImageFile(file);
                    setCatImagePreview(URL.createObjectURL(file));
                  }
                }}
              />
            </label>
            <button type="submit" className="btn-primario w-full">{editingCategory ? "Actualizar categoría" : "Guardar categoría"}</button>
          </form>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
            <input type="search" value={catSearch} onChange={(e) => setCatSearch(e.target.value)} placeholder="Buscar categoría…" className="campo rounded-full pl-11" />
          </div>
          <p className="mt-3 px-1 text-xs font-bold uppercase tracking-widest text-tinta-300">{filteredCategorias.length} de {categorias.length} categorías</p>
          <div className="mt-2 space-y-2">
            {filteredCategorias.length === 0 ? (
              <div className="rounded-2xl bg-tinta-50/60 p-6 text-center text-sm text-tinta-300">
                {catSearch ? "No hay categorías con ese nombre." : "Aún no hay categorías."}
              </div>
            ) : (
              filteredCategorias.map((cat) => (
                <div key={cat.id} className={`flex items-center gap-3 rounded-2xl border-2 bg-white p-2 transition ${editingCategory?.id === cat.id ? "border-lavanda-400" : "border-tinta-50 hover:border-tinta-100"}`}>
                  <img src={optimizarImg(cat.image || IMAGEN_POR_DEFECTO, 160)} loading="lazy" alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-tinta">{cat.nombre}</p>
                    <p className="truncate font-mono text-[11px] text-tinta-300">{cat.idpersonalizado || cat.id}</p>
                  </div>
                  <button onClick={() => handleEditCategoryClick(cat)} className="grid h-9 w-9 place-items-center rounded-xl bg-lavanda-50 text-lavanda-600 transition hover:bg-lavanda-100" aria-label={`Editar ${cat.nombre}`}><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => handleDeleteCategoryRequest(cat.id)} className="grid h-9 w-9 place-items-center rounded-xl bg-red-50 text-red-500 transition hover:bg-red-100" aria-label={`Eliminar ${cat.nombre}`}><Trash2 className="h-4 w-4" /></button>
                </div>
              ))
            )}
          </div>
        </Modal>
      )}

      {/* Modal: confirmar eliminación */}
      {deleteModal.isOpen && (
        <Modal onClose={cerrarEliminar} ancho="sm:max-w-sm" zIndex="z-[60]">
          <div className="text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-500 animate-wiggle"><AlertTriangle className="h-6 w-6" /></span>
            <h3 className="mt-4 text-xl font-bold text-tinta">¿Eliminar definitivamente?</h3>
            <p className="mt-1 text-sm text-tinta-500">Vas a eliminar <strong className="text-tinta">{deleteModal.name}</strong>. Esta acción no se puede deshacer.</p>
            <div className="mt-6 flex gap-2">
              <button type="button" onClick={cerrarEliminar} className="btn-suave flex-1">Cancelar</button>
              <button type="button" onClick={executeDelete} className="btn flex-1 bg-red-500 text-white hover:bg-red-600"><Trash2 className="h-4 w-4" /> Eliminar</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Nombre y rol de la persona con la sesión abierta. */
function TarjetaUsuario({ sesion, compacta = false }) {
  const nombre = sesion.perfil?.nombre || sesion.usuario?.email || "";
  const Icono = sesion.esAdmin ? Crown : ShieldCheck;
  return (
    <div className={`flex items-center gap-2.5 rounded-2xl px-2 py-2 ${compacta ? "justify-center" : ""}`} title={`${nombre} · ${sesion.esAdmin ? "Administrador" : "Empleado"}`}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${sesion.esAdmin ? "bg-lavanda-100 text-lavanda-600" : "bg-durazno-100 text-durazno-500"}`}><Icono className="h-4 w-4" /></span>
      {!compacta && (
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-tinta">{nombre}</p>
          <p className="truncate text-[11px] font-semibold text-tinta-300">{sesion.esAdmin ? "Administrador · acceso total" : "Empleado"}</p>
        </div>
      )}
    </div>
  );
}

/** Hoja inferior en móvil, ventana centrada en escritorio. */
function Modal({ titulo, icono: Icono, tono, onClose, children, ancho = "sm:max-w-md", zIndex = "z-50" }) {
  useEffect(() => {
    const alTeclear = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onClose]);

  return (
    <div className={`fixed inset-0 ${zIndex} flex items-end justify-center sm:items-center sm:p-4`} role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-tinta/40 backdrop-blur-sm animate-fade-in" onClick={onClose} aria-label="Cerrar" />
      <div className={`relative flex max-h-[92dvh] w-full flex-col rounded-t-4xl border-2 border-tinta bg-white shadow-flotante animate-slide-up sm:rounded-4xl sm:animate-zoom-in ${ancho}`}>
        <span className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-tinta-100 sm:hidden" aria-hidden="true" />
        {titulo && (
          <div className="flex shrink-0 items-center gap-3 border-b border-tinta-50 px-5 py-4">
            {Icono && <span className={`grid h-10 w-10 place-items-center rounded-2xl ${tono}`}><Icono className="h-5 w-5" /></span>}
            <h3 className="flex-1 text-xl font-bold text-tinta">{titulo}</h3>
            <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl bg-tinta-50 text-tinta-500 transition hover:bg-tinta-100" aria-label="Cerrar"><X className="h-4 w-4" /></button>
          </div>
        )}
        <div className="scroll-suave overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

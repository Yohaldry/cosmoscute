import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { asegurarUrlImagen, optimizarImg } from '../../lib/cloudinary';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { Sparkles, Plus, Trash2, Edit3, Image as ImageIcon, Tag, Layers, X, Check, Upload, AlertCircle, Percent } from 'lucide-react';

export default function BannersPromociones({ triggerSuccessAlert, triggerErrorAlert }) {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentBanner, setCurrentBanner] = useState(null);

  // Estado para la alerta de confirmación con diseño "cosmos cute"
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null });

  // Campos del formulario (incluyendo producto8, producto9, producto10 y ahorro)
  const [formData, setFormData] = useState({
    titulo: '',
    precio: '',
    ahorro: '',
    imagen: '',
    estado: true,
    producto1: '',
    producto2: '',
    producto3: '',
    producto4: '',
    producto5: '',
    producto6: '',
    producto7: '',
    producto8: '',
    producto9: '',
    producto10: ''
  });

  const [guardando, setGuardando] = useState(false);

  // Cargar datos de Firestore
  const fetchBanners = async () => {
    try {
      setLoading(true);
      const querySnapshot = await getDocs(collection(db, 'bannerspromociones'));
      const list = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setBanners(list);
    } catch (error) {
      console.error("Error al cargar banners:", error);
      if (triggerErrorAlert) triggerErrorAlert("Error al cargar los banners.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
  }, []);

  // Manejar la carga de imagen desde la galería (convirtiendo a Base64)
// Manejar la carga de imagen comprimiéndola para evitar el límite de 1MB de Firebase
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          // Definir un ancho o alto máximo seguro (ej. 800 pixeles)
          const MAX_DIMENSION = 800;
          if (width > height) {
            if (width > MAX_DIMENSION) {
              height *= MAX_DIMENSION / width;
              width = MAX_DIMENSION;
            }
          } else {
            if (height > MAX_DIMENSION) {
              width *= MAX_DIMENSION / height;
              height = MAX_DIMENSION;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          // Convertir a JPEG con calidad del 70% para reducir el peso por debajo de 1MB
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
          setFormData(prev => ({ ...prev, imagen: compressedDataUrl }));
        };
      };
      reader.readAsDataURL(file);
    }
  };

  // Abrir modal para crear o editar
  const handleOpenModal = (banner = null) => {
    if (banner) {
      setCurrentBanner(banner.id);
      setFormData({
        titulo: banner.titulo || '',
        precio: banner.precio || '',
        ahorro: banner.ahorro || '',
        imagen: banner.imagen || '',
        estado: banner.estado !== undefined ? banner.estado : true,
        producto1: banner.producto1 || '',
        producto2: banner.producto2 || '',
        producto3: banner.producto3 || '',
        producto4: banner.producto4 || '',
        producto5: banner.producto5 || '',
        producto6: banner.producto6 || '',
        producto7: banner.producto7 || '',
        producto8: banner.producto8 || '',
        producto9: banner.producto9 || '',
        producto10: banner.producto10 || ''
      });
    } else {
      setCurrentBanner(null);
      setFormData({
        titulo: '',
        precio: '',
        ahorro: '',
        imagen: '',
        estado: true,
        producto1: '',
        producto2: '',
        producto3: '',
        producto4: '',
        producto5: '',
        producto6: '',
        producto7: '',
        producto8: '',
        producto9: '',
        producto10: ''
      });
    }
    setIsModalOpen(true);
  };

  // Guardar (Crear o Actualizar) en Firebase
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);
    try {
      // La imagen se sube a Cloudinary y en Firestore solo se guarda la URL
      const datos = { ...formData, imagen: await asegurarUrlImagen(formData.imagen) };
      if (currentBanner) {
        const docRef = doc(db, 'bannerspromociones', currentBanner);
        await updateDoc(docRef, datos);
        if (triggerSuccessAlert) triggerSuccessAlert("Banner actualizado exitosamente");
      } else {
        await addDoc(collection(db, 'bannerspromociones'), datos);
        if (triggerSuccessAlert) triggerSuccessAlert("Banner creado exitosamente");
      }
      setIsModalOpen(false);
      fetchBanners();
    } catch (error) {
      console.error("Error al guardar el banner:", error);
      if (triggerErrorAlert) triggerErrorAlert("Hubo un error al guardar el banner.");
    } finally {
      setGuardando(false);
    }
  };

  // Cambiar estado rápido desde la tabla
  const handleToggleStatus = async (item) => {
    try {
      const nuevoEstado = !item.estado;
      const docRef = doc(db, 'bannerspromociones', item.id);
      await updateDoc(docRef, { estado: nuevoEstado });
      setBanners(banners.map(b => b.id === item.id ? { ...b, estado: nuevoEstado } : b));
      if (triggerSuccessAlert) triggerSuccessAlert(`Banner ${nuevoEstado ? 'activado' : 'desactivado'} exitosamente`);
    } catch (error) {
      console.error("Error al cambiar estado:", error);
      if (triggerErrorAlert) triggerErrorAlert("Error al actualizar el estado.");
    }
  };

  // Confirmar eliminación
  const confirmDelete = async () => {
    if (!deleteModal.id) return;
    try {
      await deleteDoc(doc(db, 'bannerspromociones', deleteModal.id));
      if (triggerSuccessAlert) triggerSuccessAlert("Banner eliminado correctamente");
      fetchBanners();
    } catch (error) {
      console.error("Error al eliminar:", error);
      if (triggerErrorAlert) triggerErrorAlert("Error al eliminar el banner.");
    } finally {
      setDeleteModal({ isOpen: false, id: null });
    }
  };

  return (
    <div className="scroll-suave w-full flex-1 overflow-y-auto p-3 sm:p-5">
      
      {/* Header de la Sección */}
      <div className="bg-cuadricula flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 bg-lavanda-50 p-5 sm:p-6 rounded-3xl border-2 border-tinta/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="bg-chicle-100 text-chicle-700 text-xs font-extrabold px-2.5 py-0.5 rounded-full">
              ADMINISTRACIÓN
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-tinta flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-lavanda-600" />
            Gestión de Banners y Combos
          </h1>
          <p className="text-xs text-tinta-500 mt-0.5">
            Crea, edita y administra los combos promocionales que se muestran en el carrusel de la web.
          </p>
        </div>

        <button
          onClick={() => handleOpenModal()}
          className="btn-primario w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Combo / Banner</span>
        </button>
      </div>

      {/* Tabla de Registros */}
   {loading ? (
        <div className="text-center py-12 text-tinta-300 font-medium text-sm">Cargando banners...</div>
      ) : banners.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-dashed border-tinta-100">
          <Layers className="w-12 h-12 text-tinta-300 mx-auto mb-3" />
          <p className="text-tinta-500 font-bold text-sm">No hay banners registrados</p>
          <p className="text-xs text-tinta-300 mt-1">Empieza agregando tu primer combo promocional.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {banners.map((item, i) => {
            const productsList = [
              item.producto1, item.producto2, item.producto3, item.producto4,
              item.producto5, item.producto6, item.producto7, item.producto8,
              item.producto9, item.producto10
            ].filter(Boolean);
            const isActivo = item.estado !== false;
            return (
              <article key={item.id} className={`flex flex-col overflow-hidden rounded-3xl border-2 bg-white shadow-papel transition hover:-translate-y-0.5 animate-fade-up ${isActivo ? "border-tinta/10" : "border-dashed border-tinta-100 opacity-80"}`} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <div className="relative aspect-[16/9] bg-lavanda-50">
                  {item.imagen ? (
                    <img src={optimizarImg(item.imagen, 600)} alt={item.titulo} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-lavanda-300"><ImageIcon className="h-8 w-8" /></div>
                  )}
                  <span className="absolute left-3 top-3 rounded-full border-2 border-tinta bg-limon-300 px-2.5 py-0.5 text-xs font-extrabold text-tinta shadow-sticker-sm">
                    Ahorra {item.ahorro ? `${item.ahorro}%` : "0%"}
                  </span>
                  <button
                    onClick={() => handleToggleStatus(item)}
                    className={`absolute right-3 top-3 flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold backdrop-blur transition active:scale-95 ${isActivo ? "border-menta-200 bg-white/90 text-menta-600" : "border-tinta-100 bg-white/90 text-tinta-300"}`}
                    title="Clic para cambiar estado"
                  >
                    <span className={`h-2 w-2 rounded-full ${isActivo ? "bg-menta-500 animate-pulse" : "bg-tinta-300"}`} />
                    {isActivo ? "Activo" : "Inactivo"}
                  </button>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold leading-tight text-tinta">{item.titulo || "Sin título"}</h3>
                    <span className="shrink-0 font-display text-lg font-bold text-chicle-600">{item.precio ? `$${item.precio}` : "Sin precio"}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {productsList.length > 0 ? productsList.map((prod, idx) => (
                      <span key={idx} className="rounded-full border border-chicle-100 bg-chicle-50 px-2.5 py-0.5 text-xs font-semibold text-chicle-700">{prod}</span>
                    )) : <span className="text-xs italic text-tinta-300">Sin productos</span>}
                  </div>
                  <div className="mt-auto flex gap-2 pt-4">
                    <button onClick={() => handleOpenModal(item)} className="btn-suave flex-1 py-2 text-sm"><Edit3 className="h-4 w-4" /> Editar</button>
                    <button onClick={() => setDeleteModal({ isOpen: true, id: item.id })} className="btn bg-rose-50 px-3 py-2 text-rose-600 hover:bg-rose-100" title="Eliminar" aria-label="Eliminar"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* --- MODAL PARA CREAR / EDITAR --- */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden border border-lavanda-100 animate-fadeIn">
            
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-lavanda-600 to-chicle-500 p-5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight">
                  {currentBanner ? "Editar Banner / Combo" : "Nuevo Banner / Combo"}
                </h3>
                <p className="text-xs text-white/80">Completa los campos de información para el banner.</p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="bg-black/20 hover:bg-black/40 p-2 rounded-full transition-colors text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-6 max-h-[75vh] overflow-y-auto space-y-4">
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-extrabold text-tinta-700 uppercase tracking-wider mb-1">
                    Título del Combo
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Combo Espectacular"
                    value={formData.titulo}
                    onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-tinta-100 text-xs font-medium focus:outline-none focus:border-lavanda-500"
                  />
                </div>

                {/* Botón de encendido y apagado (Toggle Switch) para el Estado */}
                <div>
                  <label className="block text-xs font-extrabold text-tinta-700 uppercase tracking-wider mb-1">
                    Estado
                  </label>
                  <div className="flex items-center justify-between px-3 py-2 bg-tinta-50 border border-tinta-100 rounded-xl">
                    <span className={`text-xs font-bold ${formData.estado ? 'text-menta-600' : 'text-tinta-300'}`}>
                      {formData.estado ? 'Encendido' : 'Apagado'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, estado: !formData.estado })}
                      className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors duration-300 focus:outline-none cursor-pointer ${
                        formData.estado ? 'bg-menta-500' : 'bg-tinta-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                          formData.estado ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Campos Precio y Ahorro */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-tinta-700 uppercase tracking-wider mb-1">
                    Precio
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. 49.990"
                    value={formData.precio}
                    onChange={(e) => setFormData({ ...formData, precio: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-tinta-100 text-xs font-medium focus:outline-none focus:border-lavanda-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-tinta-700 uppercase tracking-wider mb-1">
                    Porcentaje de Ahorro
                  </label>
                  <div className="relative">
                    <select
                      value={formData.ahorro}
                      onChange={(e) => setFormData({ ...formData, ahorro: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-tinta-100 text-xs font-medium focus:outline-none focus:border-lavanda-500 bg-white appearance-none cursor-pointer"
                    >
                      <option value="">Selecciona porcentaje</option>
                      {Array.from({ length: 20 }, (_, i) => (i + 1) * 5).map((percent) => (
                        <option key={percent} value={percent}>
                          {percent}% de Ahorro
                        </option>
                      ))}
                    </select>
                    <Percent className="absolute right-3 top-3 w-4 h-4 text-tinta-300 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Subir imagen desde la galería */}
              <div>
                <label className="block text-xs font-extrabold text-tinta-700 uppercase tracking-wider mb-1">
                  Imagen del Banner
                </label>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-tinta-100 border border-tinta-100 overflow-hidden flex items-center justify-center shrink-0">
                    {formData.imagen ? (
                      <img src={formData.imagen} alt="Vista previa" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-tinta-300" />
                    )}
                  </div>
                  <label className="flex-1 cursor-pointer bg-lavanda-50 hover:bg-lavanda-100 text-lavanda-600 border border-lavanda-200 border-dashed rounded-2xl p-3 flex items-center justify-center gap-2 transition-all text-xs font-bold">
                    <Upload className="w-4 h-4 text-lavanda-600" />
                    <span>Seleccionar imagen de la galería</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleImageChange} 
                      className="hidden" 
                    />
                  </label>
                </div>
              </div>

              {/* Grid de Productos (1 al 10) */}
              <div className="pt-2">
                <h4 className="text-xs font-extrabold text-lavanda-600 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-chicle-500" />
                  Productos Asociados (hasta 10)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                    const fieldName = `producto${num}`;
                    return (
                      <div key={num}>
                        <label className="block text-xs font-bold text-tinta-500 uppercase mb-1">
                          Producto {num}
                        </label>
                        <input
                          type="text"
                          placeholder={`Ej. Nombre del producto ${num}`}
                          value={formData[fieldName]}
                          onChange={(e) => setFormData({ ...formData, [fieldName]: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-tinta-100 text-xs font-medium focus:outline-none focus:border-lavanda-500"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Botones de acción */}
              <div className="flex items-center justify-end gap-3 pt-6 border-t border-tinta-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-tinta-100 text-tinta-500 font-bold text-xs hover:bg-tinta-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="bg-gradient-to-r from-chicle-500 to-lavanda-600 hover:from-chicle-600 hover:to-lavanda-600 text-white font-extrabold text-xs px-6 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  <span>{guardando ? 'Guardando...' : 'Guardar Banner'}</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* --- MODAL DE CONFIRMACIÓN DE ELIMINACIÓN (COSMOS CUTE) --- */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-chicle-100 p-6 text-center">
            <div className="w-14 h-14 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-inner">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h3 className="text-base font-extrabold text-tinta-700 mb-1">¿Estás segur@?</h3>
            <p className="text-xs text-tinta-500 mb-6">
              Esta acción eliminará el banner o combo permanentemente. No podrás recuperarlo.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteModal({ isOpen: false, id: null })}
                className="flex-1 py-2.5 rounded-xl border border-tinta-100 text-tinta-500 font-bold text-xs hover:bg-tinta-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-chicle-500 hover:from-rose-600 hover:to-chicle-600 text-white font-extrabold text-xs shadow-md shadow-rose-500/25 transition-all"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

  </div>
  );
}
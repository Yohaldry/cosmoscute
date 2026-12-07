import { useEffect, useMemo, useState } from "react";
import { collection, doc, getDocs, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { esBase64, subirImagen } from "../lib/cloudinary";

const FLAG_BANNERS_OK = "cosmos_banners_sin_base64_v1";

// Campos que pueden contener una foto, por colección
const CAMPOS = {
  inventario: ["img", "img1"],
  bannerspromociones: ["imagen"],
};

const pendientesDe = (coleccion, docs) =>
  docs.filter((d) => CAMPOS[coleccion].some((campo) => esBase64(d[campo])));

/**
 * Aviso + herramienta de una sola vez: sube a Cloudinary las fotos antiguas guardadas
 * en base64 dentro de Firestore y deja en cada documento solo la URL.
 * Mientras existan fotos en base64 cada consulta descarga varios MB, así que este paso
 * es el que más acelera la tienda y el panel.
 */
export default function MigrarImagenes({ inventario = [] }) {
  const [banners, setBanners] = useState([]);
  const [estado, setEstado] = useState("inactivo"); // inactivo | migrando | terminado
  const [progreso, setProgreso] = useState({ hechos: 0, total: 0, errores: 0 });

  useEffect(() => {
    if (localStorage.getItem(FLAG_BANNERS_OK)) return;
    getDocs(collection(db, "bannerspromociones"))
      .then((snap) => {
        const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (pendientesDe("bannerspromociones", lista).length === 0) {
          localStorage.setItem(FLAG_BANNERS_OK, "true");
        }
        setBanners(lista);
      })
      .catch(() => {});
  }, []);

  const pendientes = useMemo(
    () => [
      ...pendientesDe("inventario", inventario).map((d) => ({ coleccion: "inventario", d })),
      ...pendientesDe("bannerspromociones", banners).map((d) => ({ coleccion: "bannerspromociones", d })),
    ],
    [inventario, banners]
  );

  if (pendientes.length === 0 && estado !== "terminado") return null;

  const migrar = async () => {
    setEstado("migrando");
    const tareas = [...pendientes];
    const total = tareas.length;
    let hechos = 0;
    let errores = 0;
    setProgreso({ hechos, total, errores });

    // 3 subidas en paralelo para no saturar la conexión
    const trabajador = async () => {
      while (tareas.length > 0) {
        const { coleccion, d } = tareas.shift();
        try {
          const cambios = {};
          for (const campo of CAMPOS[coleccion]) {
            if (esBase64(d[campo])) cambios[campo] = await subirImagen(d[campo]);
          }
          await updateDoc(doc(db, coleccion, d.id), cambios);
          if (coleccion === "bannerspromociones") {
            setBanners((prev) => prev.map((b) => (b.id === d.id ? { ...b, ...cambios } : b)));
          }
        } catch (error) {
          console.error(`No se pudo migrar ${coleccion}/${d.id}:`, error);
          errores += 1;
        }
        hechos += 1;
        setProgreso({ hechos, total, errores });
      }
    };
    await Promise.all([trabajador(), trabajador(), trabajador()]);
    if (errores === 0) localStorage.setItem(FLAG_BANNERS_OK, "true");
    setEstado("terminado");
  };

  if (estado === "terminado" && pendientes.length === 0) {
    return (
      <div className="mx-1.5 md:mx-3 mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10px] font-bold text-emerald-700">
        ✅ Fotos migradas a Cloudinary ({progreso.hechos - progreso.errores} documentos). La tienda y el panel ya cargan sin fotos incrustadas.
      </div>
    );
  }

  return (
    <div className="mx-1.5 md:mx-3 mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <p className="text-[10px] font-bold text-amber-800 leading-snug">
        ⚡ Hay <b>{pendientes.length}</b> {pendientes.length === 1 ? "documento" : "documentos"} con fotos guardadas dentro
        de la base de datos. Esto hace lenta la tienda y el panel. Súbelas a Cloudinary con un clic (solo se hace una vez).
        {estado === "migrando" && (
          <span className="block text-amber-700 mt-0.5">
            Migrando… {progreso.hechos}/{progreso.total}
            {progreso.errores > 0 && ` · ${progreso.errores} con error`}. No cierres esta pestaña.
          </span>
        )}
        {estado === "terminado" && progreso.errores > 0 && (
          <span className="block text-rose-600 mt-0.5">
            {progreso.errores} no se pudieron migrar (revisa la consola). Puedes volver a intentarlo.
          </span>
        )}
      </p>
      <button
        onClick={migrar}
        disabled={estado === "migrando"}
        className="shrink-0 bg-gradient-to-r from-[#7C69EF] to-[#FF59B3] text-white font-extrabold px-3 py-1.5 rounded-lg text-[10px] shadow-sm disabled:opacity-60"
      >
        {estado === "migrando" ? "Migrando…" : "Migrar fotos a Cloudinary"}
      </button>
    </div>
  );
}

import { useEffect } from "react";
import { doc, setDoc, addDoc, collection, increment, serverTimestamp } from "firebase/firestore/lite";
import { db } from "../../firebaseTienda";

// Fecha local YYYY-MM-DD (la misma clave que lee la vista de Estadísticas).
export const fechaLocalKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// Detecta de dónde viene la visita (?utm_source=... o el sitio de referencia).
export const detectarFuente = () => {
  try {
    const params = new URLSearchParams(window.location.search);
    // Un referer del propio sitio (recargas, navegación interna) cuenta como directo
    const referer = document.referrer && !document.referrer.includes(window.location.host) ? document.referrer : "";
    const texto = `${params.get("utm_source") || ""} ${referer}`.toLowerCase();
    if (texto.includes("instagram")) return "instagram";
    if (texto.includes("tiktok")) return "tiktok";
    if (texto.includes("whatsapp") || texto.includes("wa.me")) return "whatsapp";
    if (texto.includes("facebook") || texto.includes("fb.")) return "facebook";
    if (!texto.trim()) return "directo";
    return "otros";
  } catch {
    return "otros";
  }
};

/**
 * Registra una visita por sesión del navegador.
 * @param {boolean} activo - si es false no registra nada (p. ej. en /admin).
 */
export default function useContadorVisitas(activo = true) {
  useEffect(() => {
    if (!activo) return;
    // Evita contar varias visitas mientras el usuario navega en la misma sesión
    if (sessionStorage.getItem("cosmos_visita_registrada")) return;
    sessionStorage.setItem("cosmos_visita_registrada", "true");

    const hoy = fechaLocalKey();
    const fuente = detectarFuente();

    // setDoc con merge + increment crea el documento si no existe: sin lecturas previas.
    Promise.all([
      setDoc(
        doc(db, "estadisticas_web", "general"),
        { totalVisitas: increment(1), fuentes: { [fuente]: increment(1) } },
        { merge: true }
      ),
      setDoc(
        doc(db, "estadisticas_web", hoy),
        { visitas: increment(1), fecha: hoy },
        { merge: true }
      ),
      // Registro individual con fecha y hora para el historial diario de visitas
      addDoc(collection(db, "visitas"), {
        fecha: serverTimestamp(),
        dia: hoy,
        fuente,
        dispositivo: /iPad|Tablet/.test(navigator.userAgent) ? "tablet" : /Mobi|iPhone|Android/.test(navigator.userAgent) ? "movil" : "computador",
        entrada: window.location.pathname,
      }),
    ]).catch((error) => {
      console.error("Error al registrar visita:", error);
      sessionStorage.removeItem("cosmos_visita_registrada");
    });
  }, [activo]);
}

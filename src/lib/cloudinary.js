// Utilidades de imágenes: subida a Cloudinary y URLs optimizadas.

const CLOUDINARY_UPLOAD_URL = "https://api.cloudinary.com/v1_1/DTKIRMTFQ/image/upload";
const CLOUDINARY_PRESET = "cosmos_preset";

export const IMAGEN_POR_DEFECTO =
  "https://res.cloudinary.com/dtkirmtfq/image/upload/v1788650769/CosmosCute/bek3cv3wam7jcdo6itnj.jpg";

export const esBase64 = (valor) =>
  typeof valor === "string" && valor.trim().startsWith("data:image");

/**
 * Sube un File, Blob o data URL (base64) a Cloudinary y devuelve la URL segura.
 */
export async function subirImagen(archivo) {
  const formData = new FormData();
  formData.append("file", archivo);
  formData.append("upload_preset", CLOUDINARY_PRESET);

  // Un segundo intento por si la red falló un momento
  let ultimoError;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const res = await fetch(CLOUDINARY_UPLOAD_URL, { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.secure_url) return data.secure_url;
      ultimoError = new Error(data?.error?.message || `Cloudinary respondió ${res.status}`);
      if (res.status >= 400 && res.status < 500) break; // error del archivo o de la cuenta: no sirve repetir
    } catch (e) {
      ultimoError = e;
    }
  }
  throw ultimoError;
}

/**
 * Si el valor es una imagen base64 la sube y devuelve su URL;
 * si ya es una URL (o está vacío) la devuelve tal cual.
 */
export async function asegurarUrlImagen(valor) {
  if (!valor) return "";
  return esBase64(valor) ? subirImagen(valor) : valor;
}

/**
 * Devuelve la URL de Cloudinary con formato y calidad automáticos y el ancho indicado.
 * Las URLs que no son de Cloudinary (o base64) se devuelven sin cambios.
 */
export function optimizarImg(url, ancho = 600) {
  if (typeof url !== "string" || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  const [base, resto] = url.split("/upload/");
  // Si ya trae transformaciones (p. ej. q_auto,f_auto,...) no se duplican.
  if (/^(?:[a-z]{1,3}_[^/]+,?)+\//.test(resto) && !/^v\d+\//.test(resto)) return url;
  return `${base}/upload/f_auto,q_auto,c_limit,w_${ancho}/${resto}`;
}

// Reduce la foto antes de subirla (máx. 900 px) para que cargue rápido en la tienda
export function comprimirImagen(archivo, MAXIMO = 900) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = reject;
    lector.onload = (e) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const MAX = MAXIMO;
        let { width: w, height: h } = img;
        if (w > MAX || h > MAX) { const f = MAX / Math.max(w, h); w = Math.round(w * f); h = Math.round(h * f); }
        const lienzo = document.createElement('canvas');
        lienzo.width = w; lienzo.height = h;
        lienzo.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(lienzo.toDataURL('image/jpeg', 0.8));
      };
      img.src = e.target.result;
    };
    lector.readAsDataURL(archivo);
  });
}


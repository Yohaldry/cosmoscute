// Borra de Firebase Authentication la cuenta de un mayorista, dropshipper o cliente.
// Desde el navegador no se puede borrar la cuenta de otra persona: hace falta la cuenta de servicio
// (variable FIREBASE_SERVICE_ACCOUNT en Vercel). Los datos de Firestore los borra el panel
// (src/lib/eliminarSocio.js) con los permisos del administrador.
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

/**
 * Lee usuarios/{uid} con la sesión de quien llama (aplican las reglas de Firestore). null si no existe.
 * Se usa la API web porque el SDK de Firestore se queda colgado en Vercel.
 */
async function leerUsuario(proyecto, uid, token) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${proyecto}/databases/(default)/documents/usuarios/${encodeURIComponent(uid)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (r.status === 404) return null;
  if (r.status === 403) return { sinPermiso: true };
  if (!r.ok) throw new Error(`firestore ${r.status}`);
  const f = (await r.json()).fields || {};
  return { rol: f.rol?.stringValue, activo: f.activo?.booleanValue };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' });
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    return res.status(503).json({ error: 'Falta configurar FIREBASE_SERVICE_ACCOUNT en Vercel. No se borró nada.' });
  }

  let auth;
  let proyecto;
  try {
    const cuenta = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    proyecto = cuenta.project_id;
    auth = getAuth(getApps()[0] || initializeApp({ credential: cert(cuenta) }));
  } catch {
    return res.status(503).json({ error: 'FIREBASE_SERVICE_ACCOUNT no es válida en Vercel. No se borró nada.' });
  }

  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  let quien;
  try {
    quien = await auth.verifyIdToken(token);
  } catch {
    return res.status(401).json({ error: 'Tu sesión venció. Vuelve a entrar al panel.' });
  }

  try {
    const perfil = await leerUsuario(proyecto, quien.uid, token);
    if (perfil?.rol !== 'admin' || perfil.activo !== true) return res.status(403).json({ error: 'Solo el administrador puede eliminar cuentas.' });

    const uid = req.body?.uid;
    if (typeof uid !== 'string' || !uid || uid.length > 128 || uid.includes('/')) return res.status(400).json({ error: 'Falta la cuenta a eliminar.' });
    // Una cuenta del equipo nunca se borra desde aquí: perdería el acceso al panel
    if (uid === quien.uid || (await leerUsuario(proyecto, uid, token))) {
      return res.status(409).json({ error: 'Esa cuenta también es del equipo del panel. No se borró nada.' });
    }

    try {
      await auth.deleteUser(uid);
    } catch (e) {
      if (e?.code !== 'auth/user-not-found') throw e; // ya estaba borrada: se puede seguir con los datos
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('eliminar-cuenta:', e?.code || e?.message);
    return res.status(500).json({ error: 'No se pudo eliminar la cuenta. Intenta de nuevo.' });
  }
}

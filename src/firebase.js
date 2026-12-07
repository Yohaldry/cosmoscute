// Firestore COMPLETO (tiempo real + caché persistente). Lo usa el panel de administración.
// La tienda pública usa ./firebaseTienda.js (versión ligera) para cargar más rápido.
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
} from "firebase/firestore";
import { app } from "./firebaseApp";

// Caché local persistente (IndexedDB): al volver a abrir una vista se muestran
// los datos guardados al instante y solo se descargan los cambios.
let firestore;
try {
  firestore = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
} catch (error) {
  console.warn("Caché persistente no disponible, se usa la caché en memoria:", error);
  firestore = getFirestore(app);
}

export const db = firestore;

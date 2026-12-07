import { initializeApp } from "firebase/app";

const firebaseConfig = {
  apiKey: "AIzaSyBQ9Ei9AK-rmllHRqoE-qPLLxTiAeOZyno",
  authDomain: "usuarios-barberos.firebaseapp.com",
  databaseURL: "https://usuarios-barberos.firebaseio.com",
  projectId: "usuarios-barberos",
  storageBucket: "usuarios-barberos.firebasestorage.app",
  messagingSenderId: "524028905050",
  appId: "1:524028905050:web:b90e371ba1f044c7283a63",
  measurementId: "G-8Z06GET19Q"
};

export const app = initializeApp(firebaseConfig);

// Google Analytics se carga cuando el navegador está libre, sin bloquear la primera pintura.
const cargarAnalytics = () => {
  import("firebase/analytics")
    .then(({ getAnalytics, isSupported }) => isSupported().then((ok) => ok && getAnalytics(app)))
    .catch(() => {});
};
if (typeof window !== "undefined") {
  if ("requestIdleCallback" in window) window.requestIdleCallback(cargarAnalytics, { timeout: 4000 });
  else setTimeout(cargarAnalytics, 3000);
}

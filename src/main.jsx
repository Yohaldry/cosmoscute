import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Celular: la página nunca se agranda (ni al tocar un campo de texto, ni pellizcando, ni con doble toque).
// Solo las fotos de producto (FotoZoom) se pueden acercar, y lo hacen dentro de su marco.
// iOS ignora user-scalable=no del viewport, por eso se bloquean también sus gestos aquí.
const esFotoZoom = (e) => e.target instanceof Element && e.target.closest('[data-foto-zoom]')
document.addEventListener('gesturestart', (e) => e.preventDefault())
document.addEventListener('gesturechange', (e) => e.preventDefault())
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && !esFotoZoom(e)) e.preventDefault() }, { passive: false })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Pantalla de bienvenida (definida en index.html): se muestra al menos lo que dura la
// animación del logo y luego se desvanece. Solo ocurre al cargar o recargar la página.
const DURACION_MINIMA_MS = 2300
const bienvenida = document.getElementById('bienvenida')
if (bienvenida) {
  const transcurrido = performance.now()
  const espera = Math.max(0, DURACION_MINIMA_MS - transcurrido)
  setTimeout(() => {
    bienvenida.classList.add('saliendo')
    bienvenida.addEventListener('transitionend', () => bienvenida.remove(), { once: true })
    // Por si la transición no se dispara (pestaña en segundo plano)
    setTimeout(() => bienvenida.remove(), 900)
  }, espera)
}

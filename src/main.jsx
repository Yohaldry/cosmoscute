import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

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

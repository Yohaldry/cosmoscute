import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // React en su propio archivo: cambia poco, así el navegador lo mantiene en caché
            // entre despliegues. Firebase se deja al reparto automático para que la tienda
            // (Firestore lite) y el panel (Firestore completo) no se carguen juntos.
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
})

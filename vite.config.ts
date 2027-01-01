import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Las librerías van en su propio archivo: al publicar un cambio, el navegador no las vuelve a bajar.
        codeSplitting: { groups: [{ name: 'librerias', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|axios)[\\/]/ }] },
      },
    },
  },
})

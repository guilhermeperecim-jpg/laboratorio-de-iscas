import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// O corte 3D só é pedido dentro do worker: sem o include, o `npm run dev` recarrega a página no primeiro uso.
// Caminho relativo: funciona em qualquer endereço, inclusive no GitHub Pages.
export default defineConfig({ base: './', plugins: [react()], optimizeDeps: { include: ['manifold-3d'] }, server: { port: 5188, strictPort: true }, preview: { port: 5189, strictPort: true } })

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Caminho relativo: funciona em qualquer endereço, inclusive no GitHub Pages.
export default defineConfig({ base: './', plugins: [react()], server: { port: 5188, strictPort: true }, preview: { port: 5189, strictPort: true } })

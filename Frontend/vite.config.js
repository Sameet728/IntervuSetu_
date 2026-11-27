import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
      '/ws': { target: 'ws://localhost:5000', ws: true },
      '/local-ai': { target: 'http://127.0.0.1:5001', changeOrigin: true, rewrite: (path) => path.replace(/^\/local-ai/, '') },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('jspdf') || id.includes('jspdf-autotable')) {
              return 'vendor-pdf'
            }
            if (id.includes('recharts')) {
              return 'vendor-charts'
            }
            if (id.includes('@monaco-editor')) {
              return 'vendor-monaco'
            }
            if (id.includes('gsap') || id.includes('framer-motion')) {
              return 'vendor-animation'
            }
          }
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
})

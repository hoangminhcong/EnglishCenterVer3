import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
  const client = mode === 'client'
  const app = client ? 'client-web' : 'staff-web'
  const root = fileURLToPath(new URL('./apps/' + app + '/', import.meta.url))
  const server = { host: '127.0.0.1', port: client ? 5173 : 5174, strictPort: true,
    proxy: { '/api/v1': { target: 'http://127.0.0.1:8080' } },
  }
  return {
    root, plugins: [react(), tailwindcss()],
    optimizeDeps: client ? { include: ['tesseract.js'] } : undefined,
    resolve: { alias: { '@': fileURLToPath(new URL('./apps/' + app + '/src', import.meta.url)) } },
    server, preview: server,
    build: {
      outDir: fileURLToPath(new URL('./dist/' + app, import.meta.url)),
      emptyOutDir: true,
      rolldownOptions: client ? {
        output: { codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] } },
      } : undefined,
    },
  }
})

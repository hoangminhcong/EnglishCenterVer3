import { fileURLToPath } from 'node:url'
import { cpSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const client = mode === 'client'
  const app = client ? 'client-web' : 'staff-web'
  const root = fileURLToPath(new URL('./apps/' + app + '/', import.meta.url))
  const outDir = fileURLToPath(new URL('./dist/' + app, import.meta.url))
  const { DEV_API_PORT = '8080' } = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'DEV_API_PORT')
  const server = { host: '127.0.0.1', port: client ? 5173 : 5174, strictPort: true,
    proxy: { '/api/v1': { target: `http://127.0.0.1:${Number(DEV_API_PORT)}` } },
  }
  return {
    root, plugins: [react(), tailwindcss(), {
      name: 'copy-runtime-assets',
      apply: 'build',
      writeBundle() {
        // Course and test content is served by the media API. Only ship browser runtime assets.
        const files = client ? ['favicon.svg', 'vocabulary/ocr'] : ['favicon.svg']
        for (const file of files) {
          cpSync(join(root, 'public', file), join(outDir, file), { recursive: true })
        }
      },
    }],
    optimizeDeps: client ? { include: ['tesseract.js'] } : undefined,
    resolve: {
      alias: { '@': fileURLToPath(new URL('./apps/' + app + '/src', import.meta.url)) },
      dedupe: ['react', 'react-dom'],
    },
    server, preview: server,
    build: {
      outDir,
      copyPublicDir: false,
      emptyOutDir: true,
      rolldownOptions: client ? {
        output: { codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] } },
      } : undefined,
    },
  }
})

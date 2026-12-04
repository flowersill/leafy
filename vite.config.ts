import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiPort = process.env.LEAFY_PORT || '45119'
const apiOrigin = `http://127.0.0.1:${apiPort}`

export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist/public' },
  server: {
    host: '0.0.0.0',
    port: 45117,
    strictPort: true,
    // Extra Host headers to accept in dev (comma-separated). Set this when
    // reaching the dev server through a tunnel or private network name.
    allowedHosts: process.env.LEAFY_ALLOWED_HOSTS?.split(',').filter(Boolean) ?? [],
    proxy: {
      '/api': apiOrigin,
      '/ws': { target: apiOrigin.replace(/^http/, 'ws'), ws: true },
    },
  },
})

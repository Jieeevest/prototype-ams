import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { storeApi } from './server/storeApi.js'

// AMS IT is its own page under /it, as on the live site: its client routes must load it/index.html, not the ICoFR entry.
function itPages(): Plugin {
  const rewrite = (req: { url?: string; headers: { accept?: string } }, _res: unknown, next: () => void) => {
    if (/^\/it(\/|\?|$)/.test(req.url ?? '') && req.headers.accept?.includes('text/html')) req.url = '/it/index.html'
    next()
  }
  return {
    name: 'ams-it-pages',
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), itPages(), storeApi()],
  build: {
    rolldownOptions: {
      input: { main: 'index.html', it: 'it/index.html' },
    },
  },
})

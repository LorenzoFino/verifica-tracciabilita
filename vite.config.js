// Sito statico separato dal gestionale. "npm run build" produce la cartella
// dist/, che si pubblica così com'è (per esempio su Cloudflare Pages).
import { defineConfig } from 'vite'

export default defineConfig({
  server: { port: 5174 },
  build: { target: 'es2022' },
})

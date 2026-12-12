import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { LOCALE_PART_PREFIX, splitLocale } from './src/i18n/localeParts.js'

// 2026-12-12: each language's texts in two parts, `core` and `extra` (the
// administration and the professional spaces, ~45 % of the texts). A visitor
// of the public site downloads only the core: `import 'locale-part:fr/core'`.
function localeParts() {
  return {
    name: 'fincludia-locale-parts',
    resolveId: (id) => (id.startsWith(LOCALE_PART_PREFIX) ? `\0${id}` : null),
    load(id) {
      if (!id.startsWith(`\0${LOCALE_PART_PREFIX}`)) return null;
      const [lang, part] = id.slice(LOCALE_PART_PREFIX.length + 1).split('/')
      const file = new URL(`./src/i18n/locales/${lang}.json`, import.meta.url)
      this.addWatchFile(fileURLToPath(file))
      const texts = splitLocale(JSON.parse(readFileSync(file, 'utf8')))[part]
      // JSON.parse of a string is read faster by browsers than a large object literal.
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(texts))})`
    },
  }
}

export default defineConfig({
  plugins: [react(), localeParts()],
  server: {
    // 1. Correction de l'extension ngrok (.app au lieu de .dev)
    allowedHosts: ['.loca.lt', '.ngrok-free.app', '.ngrok-free.dev'], 
    
    // 2. HMR derrière un tunnel (ngrok, localtunnel) : le navigateur arrive par
    //    le port 443 du tunnel, pas par le port local de Vite, donc le client HMR
    //    doit viser 443. Uniquement quand la variable est posée : en local le
    //    port 443 n'écoute pas, le WebSocket ne se connecte jamais et la console
    //    se remplit d'erreurs (ce qui faisait échouer les 12 parcours navigateur).
    //    Avec un tunnel : VITE_HMR_CLIENT_PORT=443 npm run dev
    ...(process.env.VITE_HMR_CLIENT_PORT ? { hmr: { clientPort: Number(process.env.VITE_HMR_CLIENT_PORT) } } : {}),


    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY || 'http://localhost:4000',
        changeOrigin: true, // Requis pour que le serveur Express accepte la requête venant du tunnel
        secure: false
      }
    },
  },
})

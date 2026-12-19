import { existsSync, readFileSync } from 'node:fs'
import { join, normalize } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Serves the learner's personal deck packs (personal/out/, git-ignored) at
// /my-decks/ while developing, so the phone on the same Wi-Fi can add them.
// Dev server only: they never go into a build (content.md, kind 3).
const myDecks = (): Plugin => ({
  name: 'my-decks',
  apply: 'serve',
  configureServer(server) {
    const dir = join(server.config.root, 'personal', 'out')
    server.middlewares.use('/my-decks/', (req, res, next) => {
      const name = normalize(decodeURIComponent((req.url ?? '').split('?')[0]!)).replace(/^[/\\]+/, '')
      const file = join(dir, name)
      if (!/^[\w.-]+\.json$/.test(name) || !existsSync(file)) return next()
      res.setHeader('Content-Type', 'application/json')
      res.end(readFileSync(file))
    })
  },
})

export default defineConfig({
  plugins: [react(), myDecks()],
  // lindera-wasm finds its .wasm file next to its own script; pre-bundling
  // would move the script and break that (Lindera's README says the same).
  optimizeDeps: { exclude: ['lindera-wasm'] },
})

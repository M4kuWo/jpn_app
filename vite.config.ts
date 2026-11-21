import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // lindera-wasm finds its .wasm file next to its own script; pre-bundling
  // would move the script and break that (Lindera's README says the same).
  optimizeDeps: { exclude: ['lindera-wasm'] },
})

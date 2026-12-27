import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { labelerApi } from './tools/labeler-api.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), labelerApi()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  // the signal and image tests do real work, and CI machines are slow
  test: { testTimeout: 60_000 },
})

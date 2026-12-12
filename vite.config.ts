import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { labelerApi } from './tools/labeler-api.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), labelerApi()],
})

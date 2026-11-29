import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // During development the React app runs on :5173 and FastAPI on :8000. The browser only
    // talks to :5173, and Vite forwards anything under /api to FastAPI (which serves its routes
    // under /api too, see app/main.py). Same origin = no CORS setup. In production FastAPI
    // serves the built app itself, so the same /api/... URLs work there unchanged.
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})

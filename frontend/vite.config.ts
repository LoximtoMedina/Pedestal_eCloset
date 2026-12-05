import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Proxy de desarrollo: el navegador llama a /api en el mismo origen (localhost:5173)
// y Vite reenvía la petición al API real. Así no hay CORS (mismo origen) y el
// certificado autofirmado del API no importa, porque el salto lo hace Node, no el
// navegador (secure: false evita validar ese certificado de desarrollo).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.API_PROXY_TARGET || 'https://localhost:7139'

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  }
})

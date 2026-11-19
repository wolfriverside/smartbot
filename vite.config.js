import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Load .env so we can forward API_SECRET to the proxy without exposing it to the browser bundle.
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), basicSsl()],
    server: {
      // Remove `host: true` — we do NOT want Vite exposed to the LAN directly.
      // The only external entry point is the Cloudflare Tunnel, which points here.
      host: 'localhost',
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:3001',
          changeOrigin: true,
          // Inject the API secret on every proxied request so the Express
          // auth middleware accepts it. The secret never leaves the server side.
          headers: {
            Authorization: `Bearer ${env.API_SECRET || ''}`,
          },
        },
      },
    },
  };
});

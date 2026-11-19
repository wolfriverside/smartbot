import express from 'express';
import cors from 'cors';
import { initDB } from './db.js';
import { config } from './config/env.js';
import { authenticate } from './middleware/auth.js';
import weatherRoutes from './routes/weatherRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import hardwareRoutes from './routes/hardwareRoutes.js';
import { startWeatherScheduler, warmupCacheFromDB } from './services/weatherService.js';

const app = express();

// Only allow requests from the same machine (Cloudflare Tunnel or Vite proxy).
// Browsers connecting via the Tunnel will have their CORS handled by Vite's
// built-in proxy, so we don't need a permissive origin list here.
app.use(cors({ origin: false }));
app.use(express.json());

// All API routes require a valid Bearer token (set API_SECRET in .env).
app.use('/api', authenticate);

app.use('/api/weather', weatherRoutes);
app.use('/api', chatRoutes);
app.use('/api', hardwareRoutes);

// Health-check (no auth) so cloudflared / monitoring can ping the server.
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Bind to 127.0.0.1 — the port is NOT exposed to external network interfaces.
// The Cloudflare Tunnel connects to the Vite dev server (5173), which proxies
// /api requests to this Express server on localhost:3001.
app.listen(config.apiPort, '127.0.0.1', async () => {
  console.log(`Server running on http://127.0.0.1:${config.apiPort} (localhost-only)`);

  await initDB();
  await warmupCacheFromDB();  // Pre-fill weather cache from DB on restart
  startWeatherScheduler();
});

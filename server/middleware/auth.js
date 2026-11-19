import { config } from '../config/env.js';

/**
 * Simple Bearer-token auth middleware.
 * All /api routes are protected by this middleware when running in production
 * (i.e. when API_SECRET is set in .env).
 *
 * The Vite dev server itself calls these routes via its internal proxy, so the
 * frontend never needs to send the token — the proxy injects it automatically
 * (see vite.config.js proxyHeaders).
 *
 * External callers (Postman, curl, etc.) must include:
 *   Authorization: Bearer <API_SECRET>
 */
export const authenticate = (req, res, next) => {
  // If no secret is configured, skip auth entirely (dev convenience).
  if (!config.apiSecret) return next();

  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (token === config.apiSecret) return next();

  return res.status(401).json({ error: 'Unauthorized' });
};

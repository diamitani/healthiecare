// Vercel serverless entry: official Healthie API v1 + MCP.
// Reuses the same Express router as local server.ts; data served from
// bundled CSV exports (data/parts + data/directories) via vercel.json
// functions.includeFiles, so no env vars are required. Supabase master
// remains system of record; HEALTHIE_API_KEYS optionally raises tiers.
import express from 'express';
import { healthieApiRouter } from '../../src/server/apiRoutes.ts';

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(healthieApiRouter());
app.get('/api/health', (_req, res) =>
  res.json({ ok: true, service: 'healthie-directory-api' }));

export default app;

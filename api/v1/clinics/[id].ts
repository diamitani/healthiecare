// Vercel nested route: GET /api/v1/clinics/:id (catch-all does not match nested).
import express from 'express';
import { healthieApiRouter } from '../../../src/server/apiRoutes.ts';
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(healthieApiRouter());
export default app;

import type { Express, Request, Response } from 'express';
import { palIntake } from './pal.ts';
import { logAgentRun, runGuide } from './guide.ts';
import { hybridSearch, loadListings } from './retrieval.ts';
import { loadCorpus, ragSearch } from './rag.ts';

// Preview/internal only until clinician review sign-off (POP Phase 0 gate).
export function registerAgentRoutes(app: Express): void {
  const hits = new Map<string, { count: number; resetAt: number }>();
  const limited = (req: Request, res: Response): boolean => {
    const ip = req.ip || 'local'; const now = Date.now();
    const cap = Number(process.env.HEALTHIE_AGENT_RATE_LIMIT_PER_MIN || 20);
    const hit = hits.get(ip);
    if (hit && hit.resetAt > now && hit.count >= cap) {
      res.status(429).json({ error: 'Rate limit reached. Please wait a minute.' });
      return true;
    }
    hits.set(ip, { count: hit && hit.resetAt > now ? hit.count + 1 : 1, resetAt: hit && hit.resetAt > now ? hit.resetAt : now + 60_000 });
    return false;
  };
  app.get('/api/agent/health', (_req, res) => {
    res.json({ ok: true, service: 'healthie-v2-agent', preview: true,
      clinicianReview: 'pending', listings: loadListings().length,
      guideDocuments: loadCorpus().length,
      modelPolish: process.env.HEALTHIE_AGENT_MODEL_POLISH === '1' && Boolean(process.env.AI_GATEWAY_API_KEY),
      exaConfigured: Boolean(process.env.EXA_API_KEY || process.env.EXA_AI_API_KEY),
      platformKey: 'healthie' });
  });
  app.post('/api/agent/intake', (req, res) => {
    if (limited(req, res)) return;
    res.json({ intake: palIntake(String(req.body?.message || '').slice(0, 2000), req.body?.known || {}) });
  });
  app.post('/api/agent/guide', async (req, res) => {
    if (limited(req, res)) return;
    try {
      const result = await runGuide({ message: String(req.body?.message || ''),
        known: req.body?.known || {}, research: Boolean(req.body?.research) });
      void logAgentRun(result.intake, result.clinics?.length || 0);
      res.json(result);
    } catch (err) {
      console.error('Agent guide failed:', err);
      res.status(500).json({ error: 'Guide unavailable right now. Call 911 for emergencies, 988 for crisis help.' });
    }
  });
  app.get('/api/agent/search', (req, res) => {
    if (limited(req, res)) return;
    res.json({ results: hybridSearch(String(req.query.q || ''), {
      zip: req.query.zip ? String(req.query.zip) : undefined,
      service: req.query.service ? String(req.query.service) : undefined,
      income: req.query.income ? Number(req.query.income) : undefined,
      household: req.query.household ? Number(req.query.household) : undefined,
      verifiedOnly: req.query.verified === '1', limit: 10 }) });
  });
  app.get('/api/agent/rag', (req, res) => {
    if (limited(req, res)) return;
    res.json({ results: ragSearch(String(req.query.q || ''), 5) });
  });
}

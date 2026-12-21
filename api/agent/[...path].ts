// Vercel serverless entry for the Healthie v2 guide agent.
// Mirrors src/server/agent/index.ts routes for production (static frontend
// + functions). Preview/internal until clinician review sign-off.
import { palIntake } from '../../src/server/agent/pal.ts';
import { logAgentRun, runGuide } from '../../src/server/agent/guide.ts';
import { hybridSearch, loadListings } from '../../src/server/agent/retrieval.ts';
import { loadCorpus, ragSearch } from '../../src/server/agent/rag.ts';

export default async function handler(req: any, res: any) {
  const fromQuery = Array.isArray(req.query?.path) ? req.query.path.join('/') : String(req.query?.path || '');
  const fromUrl = String(req.url || '').split('?')[0].replace(/^\/api\/agent\/?/, '');
  const path = fromQuery || fromUrl;
  try {
    if (path === 'health') {
      return res.status(200).json({ ok: true, service: 'healthie-v2-agent', preview: true,
        clinicianReview: 'pending', listings: loadListings().length,
        guideDocuments: loadCorpus().length, platformKey: 'healthie',
        exaConfigured: Boolean(process.env.EXA_API_KEY || process.env.EXA_AI_API_KEY) });
    }
    if (path === 'intake' && req.method === 'POST') {
      return res.status(200).json({ intake: palIntake(String(req.body?.message || '').slice(0, 2000), req.body?.known || {}) });
    }
    if (path === 'guide' && req.method === 'POST') {
      const result = await runGuide({ message: String(req.body?.message || ''),
        known: req.body?.known || {}, research: Boolean(req.body?.research) });
      void logAgentRun(result.intake, result.clinics?.length || 0);
      return res.status(200).json(result);
    }
    if (path === 'search') {
      return res.status(200).json({ results: hybridSearch(String(req.query.q || ''), {
        zip: req.query.zip, service: req.query.service,
        income: req.query.income ? Number(req.query.income) : undefined,
        household: req.query.household ? Number(req.query.household) : undefined,
        verifiedOnly: req.query.verified === '1', limit: 10 }) });
    }
    if (path === 'rag') {
      return res.status(200).json({ results: ragSearch(String(req.query.q || ''), 5) });
    }
    return res.status(404).json({ error: 'Unknown agent route' });
  } catch (err) {
    console.error('Agent function failed:', err);
    return res.status(500).json({ error: 'Guide unavailable right now. Call 911 for emergencies, 988 for crisis help.' });
  }
}

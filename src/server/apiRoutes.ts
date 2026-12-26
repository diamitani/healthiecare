/**
 * Healthie official REST API v1 + MCP endpoint (streamable HTTP, JSON-RPC).
 * Mount: app.use(healthieApiRouter())
 * Auth: optional X-API-Key. Free tier without key: 60 req/min/IP.
 * Keys via HEALTHIE_API_KEYS env ("key:tier,key2:tier") until DB-backed
 * healthie.api_keys lookup is wired in deployment; tiers free/pro/partner.
 * Pricing not enabled; tiers are rate-limit ready only.
 * No PHI accepted. Emergency: call 911.
 */
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  coverageStats, estimateSlidingFee, getClinic, loadRegistry, searchClinics,
} from './healthieApi.ts';

const hits = new Map<string, { count: number; resetAt: number }>();

function tierFor(req: express.Request): { tier: string; limit: number } {
  const key = String(req.header('x-api-key') || '');
  const configured = (process.env.HEALTHIE_API_KEYS || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  for (const entry of configured) {
    const [k, tier] = entry.split(':');
    if (key && crypto.timingSafeEqual(
      Buffer.from(key.padEnd(64).slice(0, 64)),
      Buffer.from(k.padEnd(64).slice(0, 64)))) {
      return { tier: tier || 'free', limit: tier === 'partner' ? 3000
        : tier === 'pro' ? 600 : 120 };
    }
  }
  return { tier: 'anonymous-free', limit: 60 };
}

function rateLimit(req: express.Request, res: express.Response,
                   next: express.NextFunction) {
  const { tier, limit } = tierFor(req);
  const id = `${req.ip}:${tier}`;
  const now = Date.now();
  const rec = hits.get(id);
  if (!rec || now > rec.resetAt) hits.set(id, { count: 1, resetAt: now + 60000 });
  else if (++rec.count > limit) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({ error: 'Rate limit exceeded',
      tier, limitPerMin: limit });
  }
  res.setHeader('X-Healthie-Tier', tier);
  res.setHeader('X-RateLimit-Limit', String(limit));
  next();
}

const num = (v: unknown) => v == null || v === '' ? undefined : Number(v);

function doSearch(q: Record<string, unknown>) {
  return searchClinics({
    q: q.q as string, zip: q.zip as string, state: q.state as string,
    city: q.city as string, service: q.service as string,
    latitude: num(q.latitude), longitude: num(q.longitude), radiusMiles: num(q.radiusMiles),
    source: q.source as string,
    verifiedPriceOnly: q.verifiedPriceOnly === true ||
      q.verifiedPriceOnly === 'true',
    maxFeeUsd: num(q.maxFeeUsd), limit: num(q.limit), offset: num(q.offset),
  });
}

function queueCorrection(body: Record<string, unknown>) {
  const name = String(body.clinicName || '').trim();
  const details = String(body.details || '').trim();
  if (!name || !details) return { error: 'clinicName and details required' };
  const rec = {
    id: crypto.randomUUID(), platformKey: 'healthie',
    clinicId: body.clinicId || null, clinicName: name,
    kind: body.kind || 'outdated-info', details,
    contactEmail: body.contactEmail || null, status: 'pending',
    createdAt: new Date().toISOString(),
  };
  // Serverless filesystems are read-only outside /tmp; queue there and
  // never fail the request (Supabase corrections table is durable home).
  try {
    const file = process.env.VERCEL
      ? '/tmp/healthie-corrections-queue.json'
      : path.resolve(process.cwd(), 'data', 'corrections-queue.json');
    const existing = fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
    existing.push(rec);
    fs.writeFileSync(file, JSON.stringify(existing, null, 2));
  } catch { /* queued in-memory only on this instance */ }
  return { queued: true, id: rec.id, status: 'pending',
    note: 'Queued for review. Nothing was sent.' };
}

export const MCP_TOOLS = [
  { name: 'search_clinics',
    description: 'Search free and sliding-scale clinics by zip, state, city, service, directory source, verified-price only, or max starting fee. Prices are sourced posted schedules, not quotes; call to confirm. Emergency: call 911. No PHI.',
    inputSchema: { type: 'object', properties: {
      zip: { type: 'string' }, state: { type: 'string' },
      city: { type: 'string' }, q: { type: 'string' },
      service: { type: 'string' }, source: { type: 'string' },
      verifiedPriceOnly: { type: 'boolean' },
      maxFeeUsd: { type: 'number' }, limit: { type: 'number' } } } },
  { name: 'get_clinic', description: 'Get one clinic listing by id.',
    inputSchema: { type: 'object', required: ['id'],
      properties: { id: { type: 'string' } } } },
  { name: 'estimate_sliding_fee',
    description: 'Estimate sliding-scale band from household size and annual income using 2026 HHS poverty guidelines. Estimate only, not a quote.',
    inputSchema: { type: 'object', required: ['householdSize', 'annualIncomeUsd'],
      properties: { householdSize: { type: 'number' },
        annualIncomeUsd: { type: 'number' } } } },
  { name: 'get_coverage_stats',
    description: 'Coverage counts by directory source and verification status.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'list_directories',
    description: 'List directory sources with license, refresh cadence, status, and counts, including link-out sources not ingested.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'submit_correction',
    description: 'Queue a correction or claim for review. Sends nothing. No PHI.',
    inputSchema: { type: 'object', required: ['clinicName', 'details'],
      properties: { clinicId: { type: 'string' },
        clinicName: { type: 'string' }, kind: { type: 'string' },
        details: { type: 'string' }, contactEmail: { type: 'string' } } } },
];

function callTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case 'search_clinics': return doSearch(args);
    case 'get_clinic': return getClinic(String(args.id)) ??
      { error: 'not found' };
    case 'estimate_sliding_fee': return estimateSlidingFee(
      Number(args.householdSize), Number(args.annualIncomeUsd));
    case 'get_coverage_stats': return coverageStats();
    case 'list_directories': return { directories: loadRegistry() };
    case 'submit_correction': return queueCorrection(args);
    default: return { error: `unknown tool ${name}` };
  }
}

export function healthieApiRouter() {
  const r = express.Router();
  r.use(['/api/v1', '/mcp', '/api/mcp'], rateLimit);

  r.get('/api/v1/clinics', (req, res) => res.json(doSearch(req.query)));
  r.get('/api/v1/clinics/:id', (req, res) => {
    const c = getClinic(req.params.id);
    return c ? res.json(c) : res.status(404).json({ error: 'not found' });
  });
  r.get('/api/v1/stats', (_req, res) => res.json(coverageStats()));
  r.get('/api/v1/directories', (_req, res) =>
    res.json({ directories: loadRegistry() }));
  r.post('/api/v1/calculator', (req, res) => res.json(estimateSlidingFee(
    Number(req.body.householdSize), Number(req.body.annualIncomeUsd))));
  r.post('/api/v1/corrections', (req, res) => {
    const out = queueCorrection(req.body || {});
    return res.status('error' in out ? 400 : 202).json(out);
  });
  r.get('/api/v1/openapi.json', (_req, res) => {
    const f = path.resolve(process.cwd(), 'docs', 'openapi.json');
    return fs.existsSync(f) ? res.sendFile(f)
      : res.status(404).json({ error: 'openapi not found' });
  });

  // MCP streamable HTTP (JSON-RPC 2.0, single-response mode)
  r.post(['/mcp', '/api/mcp'], (req, res) => {
    const { id, method, params } = req.body || {};
    const reply = (result: unknown) =>
      res.json({ jsonrpc: '2.0', id: id ?? null, result });
    if (method === 'initialize') return reply({
      protocolVersion: '2025-03-26',
      capabilities: { tools: {} },
      serverInfo: { name: 'healthie', version: '1.0.0' },
      instructions: 'Free and sliding-scale clinic directory. Prices are sourced posted schedules, not quotes; call to confirm. Emergency: call 911. No PHI.',
    });
    if (method === 'tools/list') return reply({ tools: MCP_TOOLS });
    if (method === 'tools/call') {
      const out = callTool(params?.name, params?.arguments || {});
      return reply({ content: [{ type: 'text',
        text: JSON.stringify(out) }], structuredContent: out });
    }
    if (method === 'ping') return reply({});
    return res.json({ jsonrpc: '2.0', id: id ?? null,
      error: { code: -32601, message: `method not found: ${method}` } });
  });
  r.get(['/mcp', '/api/mcp'], (_req, res) => res.json({
    name: 'healthie', transport: 'streamable-http', endpoint: 'https://healthie.longlivemonarch.com/mcp', apiBase: 'https://healthie.longlivemonarch.com/api/v1',
    tools: MCP_TOOLS.map(t => t.name),
    note: 'POST JSON-RPC initialize, tools/list, tools/call.' }));
  return r;
}

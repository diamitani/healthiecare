import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  calculateFplPercent,
  isMedicaidExpansionState,
  matchInsurance,
  rankClinics,
  redactPII,
} from './src/lib/eligibility.ts';
import {
  buildMasterCsv,
  buildMasterWorkbookBuffer,
  buildSupabaseUpsertSql,
} from './src/lib/spreadsheet.ts';
import {
  analyzeDocumentWithGemini,
  discoverClinicsForStateWithGemini,
} from './src/server/gemini.ts';
import { HRSA_PORTAL_URL, importOfficialHrsaClinics } from './src/server/hrsa.ts';
import {
  addReport,
  getInsurancePrograms,
  readClinics,
  readReports,
  readSeedRuns,
  saveSeedRun,
  upsertClinics,
} from './src/server/store.ts';
import { STATE_BY_CODE } from './src/data/usStates.ts';
import { healthieApiRouter } from './src/server/apiRoutes.ts';
import { registerAgentRoutes } from './src/server/agent/index.ts';
import type { ClinicReport, MatchRequestPayload, MatchResponse } from './src/types/healthie.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));
  // Official API v1 + MCP endpoint (/api/v1/*, /mcp)
  app.use(healthieApiRouter());

  // Simple in-memory rate limiter for public report endpoint (30 req/min/IP)
  const reportHits = new Map<string, { count: number; resetAt: number }>();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'healthie-directory-api' });
  });

  // Master directory + state A-Z index + reports bootstrap
  app.get('/api/directory', async (_req, res) => {
    try {
      const clinics = await readClinics();
      const seedRuns = await readSeedRuns(clinics);
      const reports = await readReports();
      const insurancePrograms = getInsurancePrograms();

      res.json({
        clinics,
        insurancePrograms,
        seedRuns,
        reports,
        supabaseConnected: Boolean(
          process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
        ),
      });
    } catch (err) {
      console.error('Failed to load directory:', err);
      res.status(500).json({ error: 'Unable to load clinic directory.' });
    }
  });

  // Community "Report Outdated Info" / "Claim Clinic" / "Submit Clinic" endpoint
  app.post('/api/clinics/report', async (req, res) => {
    try {
      const ip = req.ip || 'local';
      const now = Date.now();
      const hit = reportHits.get(ip);
      if (hit && hit.resetAt > now && hit.count >= 30) {
        res.status(429).json({ error: 'Too many submissions. Please wait a minute and try again.' });
        return;
      }
      reportHits.set(ip, {
        count: hit && hit.resetAt > now ? hit.count + 1 : 1,
        resetAt: hit && hit.resetAt > now ? hit.resetAt : now + 60_000,
      });

      const body = req.body as Record<string, unknown>;
      // Honeypot anti-spam field
      if (typeof body.companyWebsiteTrap === 'string' && body.companyWebsiteTrap.trim().length > 0) {
        res.json({ ok: true, ignored: true });
        return;
      }

      const clinicName = String(body.clinicName || '').trim();
      const details = String(body.details || '').trim();
      if (!clinicName || !details) {
        res.status(400).json({ error: 'Clinic name and update details are required.' });
        return;
      }

      const report: ClinicReport = {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        clinicId: body.clinicId ? String(body.clinicId).slice(0, 80) : undefined,
        clinicName: clinicName.slice(0, 140),
        reportKind:
          body.reportKind === 'claim_clinic' || body.reportKind === 'new_submission'
            ? body.reportKind
            : 'outdated_info',
        issueType: String(body.issueType || 'Hours or eligibility changed').slice(0, 80),
        details: details.slice(0, 1500),
        city: body.city ? String(body.city).trim().slice(0, 80) : undefined,
        state: body.state ? String(body.state).trim().toUpperCase().slice(0, 2) : undefined,
        zip: body.zip ? String(body.zip).trim().slice(0, 10) : undefined,
        phone: body.phone ? String(body.phone).trim().slice(0, 32) : undefined,
        website: body.website ? String(body.website).trim().slice(0, 200) : undefined,
        submitterEmail: body.submitterEmail ? String(body.submitterEmail).trim().slice(0, 120) : undefined,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      const saved = await addReport(report);
      res.status(201).json({ ok: true, report: saved });
    } catch (err) {
      console.error('Report submission failed:', err);
      res.status(500).json({ error: 'Unable to save community update.' });
    }
  });

  // Privacy-First AI Document Matcher (PII Redaction -> Gemini Extraction -> Deterministic FPL Scoring)
  app.post('/api/match', async (req, res) => {
    try {
      const payload = req.body as MatchRequestPayload;
      const rawText = String(payload.documentText || '').trim();
      const { redactedText, redactionsCount } = redactPII(rawText);

      const safePayload: MatchRequestPayload = {
        documentText: redactedText,
        fileDataBase64: payload.fileDataBase64,
        fileMimeType: payload.fileMimeType,
        fileName: payload.fileName,
        annualIncomeUsd: Math.max(0, Number(payload.annualIncomeUsd) || 0),
        householdSize: Math.max(1, Math.min(12, Math.round(Number(payload.householdSize) || 1))),
        state: String(payload.state || 'IL').trim().toUpperCase().slice(0, 2),
        zip: String(payload.zip || '60607').trim().slice(0, 10),
        hasMedicalBill: Boolean(payload.hasMedicalBill),
        hasChildren: Boolean(payload.hasChildren),
      };

      const aiResult = await analyzeDocumentWithGemini(redactedText, safePayload);

      // Deterministic Federal Poverty Level & Coverage Matching (never hallucinated)
      const fplPercent = calculateFplPercent(aiResult.annualIncomeUsd, aiResult.householdSize);
      const expansionState = isMedicaidExpansionState(aiResult.state);

      const allClinics = await readClinics();
      const matchedClinics = rankClinics(
        allClinics,
        fplPercent,
        aiResult.state,
        aiResult.zip,
        aiResult.hasMedicalBill
      ).slice(0, 8);

      const matchedInsurance = matchInsurance(
        getInsurancePrograms(),
        fplPercent,
        aiResult.state,
        aiResult.hasChildren
      );

      const warnings: string[] = [];
      if (!expansionState && fplPercent < 100) {
        warnings.push(
          `${aiResult.state} has not expanded adult Medicaid. Below 100% FPL you may fall in the ACA subsidy gap—prioritize $0 free clinics, FQHC sliding-scale visits ($0–$25), and 501(r) hospital charity care.`
        );
      }
      if (allClinics.filter((c) => c.state === aiResult.state).length === 0) {
        warnings.push(
          `No clinics are indexed yet for ${aiResult.state}. Open the Master Index A–Z Seeder to populate verified ${aiResult.state} clinics in seconds.`
        );
      }

      const response: MatchResponse = {
        privacy: {
          redactionsApplied: redactionsCount,
          redactedPreview: redactedText ? redactedText.slice(0, 280) : '',
          documentStored: false,
        },
        profile: {
          documentType: aiResult.documentType,
          annualIncomeUsd: aiResult.annualIncomeUsd,
          householdSize: aiResult.householdSize,
          fplPercent,
          state: aiResult.state,
          zip: aiResult.zip,
          hasMedicalBill: aiResult.hasMedicalBill,
          hasChildren: aiResult.hasChildren,
          medicaidExpansionState: expansionState,
          extractedHighlights: aiResult.extractedHighlights,
        },
        warnings,
        clinics: matchedClinics,
        insurancePrograms: matchedInsurance,
        actionPlan: {
          agentSummary: aiResult.agentSummary,
          actionSteps: aiResult.actionSteps,
          checklist: aiResult.checklist,
          billReliefScript: aiResult.billReliefScript,
        },
      };

      res.json(response);
    } catch (err) {
      console.error('AI document matcher error:', err);
      const message =
        err instanceof Error ? err.message : 'Unable to complete document analysis right now.';
      res.status(500).json({ error: message });
    }
  });

  // Rate limiter for live Exa / Gemini discovery endpoint (15 req/min/IP)
  const discoverHits = new Map<string, { count: number; resetAt: number }>();

  const ALLOWED_FOCUS = new Set(['all', 'free_clinics', 'fqhc', 'dental_mental', 'charity_care']);

  async function handleClinicDiscovery(req: express.Request, res: express.Response) {
    try {
      const ip = req.ip || 'local';
      const now = Date.now();
      const hit = discoverHits.get(ip);
      if (hit && hit.resetAt > now && hit.count >= 15) {
        res.status(429).json({ error: 'Too many live searches. Please wait a minute and try again.' });
        return;
      }
      discoverHits.set(ip, {
        count: hit && hit.resetAt > now ? hit.count + 1 : 1,
        resetAt: hit && hit.resetAt > now ? hit.resetAt : now + 60_000,
      });

      const body = (req.body || {}) as Record<string, unknown>;
      const stateCode = String(body.stateCode || '').trim().toUpperCase();
      const meta = STATE_BY_CODE.get(stateCode);
      if (!meta) {
        res.status(400).json({ error: 'Please provide a valid 2-letter US state code.' });
        return;
      }

      const cityQuery = String(body.cityQuery || '')
        .replace(/[^\w\s.,'-]/g, '')
        .trim()
        .slice(0, 60);

      const rawFocus = String(body.focus || 'all').trim();
      const focus = (ALLOWED_FOCUS.has(rawFocus) ? rawFocus : 'all') as
        | 'all'
        | 'free_clinics'
        | 'fqhc'
        | 'dental_mental'
        | 'charity_care';

      const currentClinics = await readClinics();
      const existingNames = currentClinics
        .filter((c) => c.state.toUpperCase() === stateCode)
        .map((c) => c.name);

      const { clinics: discovered, citations, sourceEngine } =
        await discoverClinicsForStateWithGemini(stateCode, {
          cityQuery,
          focus,
          existingNames,
        });

      if (discovered.length === 0) {
        res.status(502).json({
          error: `Live search did not return structured clinics for ${cityQuery || meta.name}. Please try again.`,
        });
        return;
      }

      const { all, addedCount } = await upsertClinics(discovered);
      const stateTotal = all.filter((c) => c.state.toUpperCase() === stateCode).length;

      const updatedRuns = await saveSeedRun({
        code: stateCode,
        name: meta.name,
        status: 'seeded',
        clinicsCount: stateTotal,
        sourceEngine,
        citations,
        lastSeededAt: new Date().toISOString(),
      });

      res.json({
        ok: true,
        stateCode,
        stateName: meta.name,
        cityQuery: cityQuery || undefined,
        addedCount,
        discoveredCount: discovered.length,
        sourceEngine,
        citations,
        newClinics: discovered,
        clinics: all,
        seedRuns: updatedRuns,
      });
    } catch (err) {
      console.error('Clinic discovery error:', err);
      const message = err instanceof Error ? err.message : 'Failed to discover clinics right now.';
      res.status(500).json({ error: message });
    }
  }

  // Live Multi-Query Exa AI (+ automatic Gemini Google Search fallback) clinic discovery
  app.post('/api/clinics/discover', handleClinicDiscovery);
  app.post('/api/seed/state', handleClinicDiscovery);

  // Official Federal HRSA Health Center Data Portal Importer (data.hrsa.gov)
  app.post('/api/clinics/import-hrsa', async (req, res) => {
    try {
      const ip = req.ip || 'local';
      const now = Date.now();
      const hit = discoverHits.get(ip);
      if (hit && hit.resetAt > now && hit.count >= 15) {
        res.status(429).json({ error: 'Too many import requests. Please wait a minute and try again.' });
        return;
      }
      discoverHits.set(ip, {
        count: hit && hit.resetAt > now ? hit.count + 1 : 1,
        resetAt: hit && hit.resetAt > now ? hit.resetAt : now + 60_000,
      });

      const body = (req.body || {}) as Record<string, unknown>;
      const rawState = String(body.stateCode || 'ALL').trim().toUpperCase();
      if (rawState !== 'ALL' && !STATE_BY_CODE.has(rawState)) {
        res.status(400).json({ error: 'Please provide a valid 2-letter US state code or ALL.' });
        return;
      }

      const cityQuery = String(body.cityQuery || '')
        .replace(/[^\w\s.,'-]/g, '')
        .trim()
        .slice(0, 60);

      const requestedLimit = Number(body.limit);
      const limit = Number.isFinite(requestedLimit)
        ? Math.min(Math.max(Math.round(requestedLimit), 5), 1000)
        : rawState === 'ALL'
          ? 765
          : 50;

      const currentClinics = await readClinics();
      const existingNames = currentClinics
        .filter((c) => rawState === 'ALL' || c.state.toUpperCase() === rawState)
        .map((c) => c.name);

      const { clinics: imported, totalMatchingInHrsa, sourceDate } =
        await importOfficialHrsaClinics({
          stateCode: rawState,
          cityQuery,
          limit,
          existingNames,
        });

      const { all, addedCount } = await upsertClinics(imported);
      const stateName = rawState === 'ALL' ? 'All 50 States & DC' : STATE_BY_CODE.get(rawState)!.name;

      let seedRuns;
      if (rawState !== 'ALL') {
        const stateTotal = all.filter((c) => c.state.toUpperCase() === rawState).length;
        seedRuns = await saveSeedRun({
          code: rawState,
          name: stateName,
          status: 'seeded',
          clinicsCount: stateTotal,
          sourceEngine: 'HRSA Official Data Portal (data.hrsa.gov)',
          citations: [{ title: 'HRSA Health Center Service Delivery Sites', url: HRSA_PORTAL_URL }],
          lastSeededAt: new Date().toISOString(),
        });
      }

      res.json({
        ok: true,
        stateCode: rawState,
        stateName,
        cityQuery: cityQuery || undefined,
        addedCount,
        discoveredCount: imported.length,
        totalMatchingInHrsa,
        sourceDate,
        sourceEngine: 'HRSA Official Data Portal (data.hrsa.gov)',
        citations: [
          {
            title: 'HRSA Health Center Service Delivery & Look-Alike Sites',
            url: HRSA_PORTAL_URL,
          },
        ],
        clinics: all,
        seedRuns,
      });
    } catch (err) {
      console.error('HRSA import error:', err);
      const message =
        err instanceof Error ? err.message : 'Unable to import from HRSA data portal right now.';
      res.status(502).json({ error: message });
    }
  });

  // Master Indexed Clinics Spreadsheet & Supabase SQL Export
  app.get('/api/export', async (req, res) => {
    try {
      const format = String(req.query.format || 'xlsx').toLowerCase();
      const clinics = await readClinics();
      const seedRuns = await readSeedRuns(clinics);
      const insurance = getInsurancePrograms();
      const dateTag = new Date().toISOString().slice(0, 10);

      if (format === 'csv') {
        const csv = buildMasterCsv(clinics);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="healthie-master-clinics-${dateTag}.csv"`
        );
        res.send(csv);
        return;
      }

      if (format === 'sql') {
        const sql = buildSupabaseUpsertSql(clinics, insurance);
        res.setHeader('Content-Type', 'application/sql; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="healthie-supabase-master-${dateTag}.sql"`
        );
        res.send(sql);
        return;
      }

      const buffer = buildMasterWorkbookBuffer(clinics, seedRuns, insurance);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="healthie-master-clinics-${dateTag}.xlsx"`
      );
      res.send(Buffer.from(buffer));
    } catch (err) {
      console.error('Export failed:', err);
      res.status(500).json({ error: 'Unable to export master clinic spreadsheet.' });
    }
  });

  registerAgentRoutes(app);

  // Serve Vite dev middleware in development, or static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Healthie server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

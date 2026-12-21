import fs from 'fs';
import path from 'path';
import { INITIAL_CLINICS, INSURANCE_PROGRAMS } from '../data/seedClinics.ts';
import { US_STATES_AZ } from '../data/usStates.ts';
import type { Clinic, ClinicReport, InsuranceProgram, StateSeedStatus } from '../types/healthie.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CLINICS_FILE = path.join(DATA_DIR, 'master-clinics.json');
const REPORTS_FILE = path.join(DATA_DIR, 'clinic-reports.json');
const SEED_RUNS_FILE = path.join(DATA_DIR, 'seeding-runs.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return url && key ? { url, key } : null;
}

function normalizeDedupeKey(name: string, zip: string): string {
  const cleanName = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const cleanZip = (zip || '').replace(/[^0-9]/g, '').slice(0, 5);
  return `${cleanName}::${cleanZip}`;
}

function buildInitialSeedRuns(clinics: Clinic[]): StateSeedStatus[] {
  const counts = new Map<string, number>();
  for (const c of clinics) {
    const code = c.state.toUpperCase();
    counts.set(code, (counts.get(code) || 0) + 1);
  }
  return US_STATES_AZ.map((st) => {
    const count = counts.get(st.code) || 0;
    return {
      code: st.code,
      name: st.name,
      status: count > 0 ? 'seeded' : 'pending',
      clinicsCount: count,
      sourceEngine: count > 0 ? 'HRSA + IL Free Clinic Seed' : 'Queued A–Z',
      citations:
        st.code === 'IL'
          ? [
              { title: 'HRSA Health Center Program', url: 'https://findahealthcenter.hrsa.gov/' },
              {
                title: 'Illinois Association of Free & Charitable Clinics',
                url: 'https://www.illinoisfreeclinics.org/',
              },
            ]
          : [],
      lastSeededAt: count > 0 ? '2026-12-16T00:00:00.000Z' : undefined,
    };
  });
}

function mapSupabaseRowToClinic(row: Record<string, unknown>): Clinic {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    clinicType: (row.clinic_type as Clinic['clinicType']) || 'fqhc',
    costType: (row.cost_type as Clinic['costType']) || 'sliding_scale',
    address: String(row.address || ''),
    neighborhood: String(row.neighborhood || '') || undefined,
    city: String(row.city || ''),
    state: String(row.state || ''),
    zip: String(row.zip || ''),
    lat: Number(row.lat) || 41.8781,
    lng: Number(row.lng) || -87.6298,
    phone: String(row.phone || ''),
    website: String(row.website || ''),
    slidingScaleMaxFpl: Number(row.sliding_scale_max_fpl) || 200,
    feeSummary: String(row.fee_summary || ''),
    acceptsUninsured: Boolean(row.accepts_uninsured ?? true),
    walkIn: Boolean(row.walk_in ?? false),
    services: Array.isArray(row.services) ? (row.services as string[]) : ['Primary Care'],
    languages: Array.isArray(row.languages) ? (row.languages as string[]) : ['English'],
    docsRequired: String(row.docs_required || 'Photo ID and income verification'),
    hours: (row.hours_json as Clinic['hours']) || INITIAL_CLINICS[0].hours,
    sourceName: String(row.source_name || 'Verified Directory'),
    sourceUrl: String(row.source_url || '') || undefined,
    lastVerifiedAt: String(row.last_verified_at || new Date().toISOString().slice(0, 10)),
  };
}

function mapClinicToSupabaseRow(c: Clinic) {
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    clinic_type: c.clinicType,
    cost_type: c.costType,
    address: c.address,
    neighborhood: c.neighborhood || '',
    city: c.city,
    state: c.state,
    zip: c.zip,
    lat: c.lat,
    lng: c.lng,
    phone: c.phone,
    website: c.website,
    sliding_scale_max_fpl: c.slidingScaleMaxFpl,
    fee_summary: c.feeSummary,
    accepts_uninsured: c.acceptsUninsured,
    walk_in: c.walkIn,
    services: c.services,
    languages: c.languages,
    docs_required: c.docsRequired,
    hours_json: c.hours,
    source_name: c.sourceName,
    source_url: c.sourceUrl || '',
    last_verified_at: c.lastVerifiedAt,
  };
}

export async function readClinics(): Promise<Clinic[]> {
  ensureDataDir();

  // Attempt Supabase read if configured via Vercel / Secrets
  const sb = getSupabaseConfig();
  if (sb) {
    try {
      const res = await fetch(`${sb.url}/rest/v1/clinics?select=*&order=state.asc,city.asc`, {
        headers: {
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
        },
      });
      if (res.ok) {
        const rows = (await res.json()) as Record<string, unknown>[];
        if (rows.length > 0) {
          return rows.map(mapSupabaseRowToClinic);
        }
        // Seed initial Chicago & Illinois dataset into empty Supabase table once
        await upsertClinics(INITIAL_CLINICS);
        return INITIAL_CLINICS;
      }
    } catch (err) {
      console.error('Supabase clinics read error (falling back to local store):', err);
    }
  }

  if (fs.existsSync(CLINICS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(CLINICS_FILE, 'utf-8')) as Clinic[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Ensure newly added nationwide pre-seed clinics & verified fee schedules are merged cleanly
        const seedBySlug = new Map(INITIAL_CLINICS.map((c) => [c.slug, c]));
        let changed = false;

        const enriched = parsed.map((c) => {
          const seed = seedBySlug.get(c.slug);
          if (seed && seed.feeSchedule && !c.feeSchedule) {
            changed = true;
            return {
              ...c,
              feeSchedule: seed.feeSchedule,
              feeSummary: seed.feeSummary,
              sourceUrl: seed.sourceUrl || c.sourceUrl,
              lastVerifiedAt: seed.lastVerifiedAt,
            };
          }
          return c;
        });

        const seenKeys = new Set(enriched.map((c) => normalizeDedupeKey(c.name, c.zip)));
        const seenSlugs = new Set(enriched.map((c) => c.slug));
        const missing = INITIAL_CLINICS.filter(
          (c) => !seenKeys.has(normalizeDedupeKey(c.name, c.zip)) && !seenSlugs.has(c.slug)
        );
        if (missing.length > 0 || changed) {
          const combined = [...enriched, ...missing];
          fs.writeFileSync(CLINICS_FILE, JSON.stringify(combined, null, 2));
          return combined;
        }
        return enriched;
      }
    } catch {
      // fall through to seed
    }
  }

  fs.writeFileSync(CLINICS_FILE, JSON.stringify(INITIAL_CLINICS, null, 2));
  return INITIAL_CLINICS;
}

export async function upsertClinics(incoming: Clinic[]): Promise<{ all: Clinic[]; addedCount: number }> {
  ensureDataDir();
  const existing = await readClinics();
  const seenKeys = new Set(existing.map((c) => normalizeDedupeKey(c.name, c.zip)));
  const seenSlugs = new Set(existing.map((c) => c.slug));

  const toAdd: Clinic[] = [];
  for (const c of incoming) {
    const key = normalizeDedupeKey(c.name, c.zip);
    if (!seenKeys.has(key) && !seenSlugs.has(c.slug)) {
      seenKeys.add(key);
      seenSlugs.add(c.slug);
      toAdd.push(c);
    }
  }

  const merged = [...existing, ...toAdd];
  fs.writeFileSync(CLINICS_FILE, JSON.stringify(merged, null, 2));

  // Sync to Supabase PostgreSQL if configured
  const sb = getSupabaseConfig();
  if (sb && toAdd.length > 0) {
    try {
      await fetch(`${sb.url}/rest/v1/clinics?on_conflict=slug`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(toAdd.map(mapClinicToSupabaseRow)),
      });
    } catch (err) {
      console.error('Supabase clinic upsert failed (local store preserved):', err);
    }
  }

  return { all: merged, addedCount: toAdd.length };
}

export async function readReports(): Promise<ClinicReport[]> {
  ensureDataDir();

  const sb = getSupabaseConfig();
  if (sb) {
    try {
      const res = await fetch(`${sb.url}/rest/v1/clinic_reports?select=*&order=created_at.desc&limit=100`, {
        headers: {
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
        },
      });
      if (res.ok) {
        const rows = (await res.json()) as Record<string, unknown>[];
        return rows.map((r) => ({
          id: String(r.id),
          clinicId: String(r.clinic_id || '') || undefined,
          clinicName: String(r.clinic_name || ''),
          reportKind: (r.report_kind as ClinicReport['reportKind']) || 'outdated_info',
          issueType: String(r.issue_type || ''),
          details: String(r.details || ''),
          city: String(r.city || '') || undefined,
          state: String(r.state || '') || undefined,
          zip: String(r.zip || '') || undefined,
          phone: String(r.phone || '') || undefined,
          website: String(r.website || '') || undefined,
          submitterEmail: String(r.submitter_email || '') || undefined,
          status: (r.status as ClinicReport['status']) || 'pending',
          createdAt: String(r.created_at || new Date().toISOString()),
        }));
      }
    } catch (err) {
      console.error('Supabase reports read error:', err);
    }
  }

  if (fs.existsSync(REPORTS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(REPORTS_FILE, 'utf-8')) as ClinicReport[];
    } catch {
      return [];
    }
  }
  return [];
}

export async function addReport(report: ClinicReport): Promise<ClinicReport> {
  ensureDataDir();
  const existing = await readReports();
  const next = [report, ...existing].slice(0, 200);
  fs.writeFileSync(REPORTS_FILE, JSON.stringify(next, null, 2));

  const sb = getSupabaseConfig();
  if (sb) {
    try {
      await fetch(`${sb.url}/rest/v1/clinic_reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
        },
        body: JSON.stringify({
          clinic_id: report.clinicId || null,
          clinic_name: report.clinicName,
          report_kind: report.reportKind,
          issue_type: report.issueType,
          details: report.details,
          city: report.city || '',
          state: report.state || '',
          zip: report.zip || '',
          phone: report.phone || '',
          website: report.website || '',
          submitter_email: report.submitterEmail || '',
          status: report.status,
        }),
      });
    } catch (err) {
      console.error('Supabase report insert failed (local store preserved):', err);
    }
  }

  return report;
}

export async function readSeedRuns(clinics?: Clinic[]): Promise<StateSeedStatus[]> {
  ensureDataDir();
  const currentClinics = clinics ?? (await readClinics());
  const counts = new Map<string, number>();
  for (const c of currentClinics) {
    const code = c.state.toUpperCase();
    counts.set(code, (counts.get(code) || 0) + 1);
  }

  let saved: StateSeedStatus[] = [];
  if (fs.existsSync(SEED_RUNS_FILE)) {
    try {
      saved = JSON.parse(fs.readFileSync(SEED_RUNS_FILE, 'utf-8')) as StateSeedStatus[];
    } catch {
      saved = [];
    }
  }

  const byCode = new Map(saved.map((s) => [s.code, s]));
  const base = buildInitialSeedRuns(currentClinics);

  return base.map((item) => {
    const prev = byCode.get(item.code);
    const liveCount = counts.get(item.code) || 0;
    if (!prev) return item;
    return {
      ...prev,
      clinicsCount: liveCount,
      status: liveCount > 0 ? 'seeded' : prev.status,
    };
  });
}

export async function saveSeedRun(run: StateSeedStatus): Promise<StateSeedStatus[]> {
  ensureDataDir();
  const current = await readSeedRuns();
  const updated = current.map((s) => (s.code === run.code ? run : s));
  fs.writeFileSync(SEED_RUNS_FILE, JSON.stringify(updated, null, 2));

  const sb = getSupabaseConfig();
  if (sb) {
    try {
      await fetch(`${sb.url}/rest/v1/seeding_runs?on_conflict=state_code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          state_code: run.code,
          state_name: run.name,
          status: run.status,
          clinics_count: run.clinicsCount,
          source_engine: run.sourceEngine,
          citations: run.citations,
          last_seeded_at: run.lastSeededAt || new Date().toISOString(),
        }),
      });
    } catch (err) {
      console.error('Supabase seeding_runs upsert failed:', err);
    }
  }

  return updated;
}

export function getInsurancePrograms(): InsuranceProgram[] {
  return INSURANCE_PROGRAMS;
}

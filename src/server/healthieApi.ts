/**
 * Healthie official API v1 + MCP tools.
 * Data: data/healthie-all-18225-sites.csv (HRSA base + verified enrichment)
 * plus data/directories/*.csv (ingested directories) and
 * data/directories-registry.json. Master Supabase healthie schema is the
 * system of record; these files are its versioned export in-repo.
 * No PHI accepted. Emergency: call 911. Prices only where sourced;
 * estimates are not quotes, call to confirm.
 * Raw contact emails are NEVER exposed here; only contact_route_exists.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { serviceLabels } from '../lib/labels.ts';

export interface Listing {
  id: string;
  name: string;
  organization: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  website: string;
  sourceDirectory: string;
  verificationStatus: string;
  services: string[];
  slidingSchedule: string;
  startingFeeUsd: number | null;
  eligibility: string;
  sourceUrl: string;
  checkedDate: string;
  contactRouteExists: boolean;
  platformKey: 'healthie';
  lat: number | null;
  lng: number | null;
  /** true when lat/lng is the ZIP area center, not the street address */
  approximateLocation?: boolean;
  /** Plain warning about who the site serves or how little it is open */
  siteNote?: string;
}

const DATA = path.resolve(process.cwd(), 'data');
let cache: Listing[] | null = null;

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter(r => r.length > 1).map(r =>
    Object.fromEntries(head.map((h, i) => [h.replace(/^\uFEFF/, ''), r[i] ?? ''])));
}

function normalizedLocationPart(value: string | undefined): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
function zip5(value: string | undefined): string {
  return (value || '').replace(/\D/g, '').slice(0, 5);
}
function locationKey(name: string | undefined, city: string | undefined,
                      state: string | undefined, zip: string | undefined): string {
  return [normalizedLocationPart(name), normalizedLocationPart(city),
    (state || '').trim().toUpperCase(), zip5(zip)].join('|');
}
function normalizedAddress(value: string | undefined): string {
  return normalizedLocationPart(value);
}
function loadHrsaCoordinates(): Map<string, { lat: number; lng: number }> {
  const file = path.join(DATA, 'hrsa-cache.csv');
  const out = new Map<string, { lat: number; lng: number }>();
  if (!fs.existsSync(file)) return out;
  const candidates = new Map<string, Array<{ address: string; lat: number; lng: number }>>();
  for (const r of parseCsv(fs.readFileSync(file, 'utf8'))) {
    const lat = Number(r['Geocoding Artifact Address Primary Y Coordinate']);
    const lng = Number(r['Geocoding Artifact Address Primary X Coordinate']);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 ||
        lng < -180 || lng > 180 || (lat === 0 && lng === 0)) continue;
    const key = locationKey(r['Site Name'], r['Site City'],
      r['Site State Abbreviation'], r['Site Postal Code']);
    const rows = candidates.get(key) || [];
    rows.push({ address: normalizedAddress(r['Site Address']), lat, lng });
    candidates.set(key, rows);
  }
  for (const [key, rows] of candidates) {
    const unique = new Map(rows.map(r => [`${r.lat},${r.lng}`, { lat: r.lat, lng: r.lng }]));
    if (unique.size === 1) out.set(key, [...unique.values()][0]);
    const byAddress = new Map<string, Map<string, { lat: number; lng: number }>>();
    for (const r of rows) {
      if (!r.address) continue;
      const addressRows = byAddress.get(r.address) || new Map();
      addressRows.set(`${r.lat},${r.lng}`, { lat: r.lat, lng: r.lng });
      byAddress.set(r.address, addressRows);
    }
    // Ambiguous multi-site organizations are located only on an exact address match.
    for (const [address, addressPoints] of byAddress) {
      if (addressPoints.size === 1) out.set(`${key}|${address}`, [...addressPoints.values()][0]);
    }
  }
  return out;
}
function stableHash(parts: string[]): string {
  return crypto.createHash('sha256').update(parts.join('|').toLowerCase()).digest('hex').slice(0, 10);
}
function dedupeServices(raw: string): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const s of raw.split(';').map(x => x.trim()).filter(Boolean)) {
    const k = s.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(s); }
  }
  return out;
}
function startingFee(schedule: string): number | null {
  const m = [...(schedule || '').matchAll(/\$(\d+(?:\.\d+)?)/g)]
    .map(x => parseFloat(x[1]));
  return m.length ? Math.min(...m) : null;
}

function siteNote(r: Record<string, string>): string {
  const hours = Number(r['Hours per week (HRSA)']);
  return [
    r['Setting'] === 'Co-located with School' ? 'School-based site: it may serve only students and their families. Call first.' : '',
    r['Location type'] === 'Mobile' ? 'Mobile unit: call to find out where and when it stops.' : '',
    r['Location type'] === 'Seasonal' ? 'Seasonal site: call to confirm it is open now.' : '',
    hours > 0 && hours <= 10 ? `Listed as open only about ${hours} hours a week.` : '',
  ].filter(Boolean).join(' ');
}
function sourcePoint(a: string | undefined, b: string | undefined): { lat: number | null; lng: number | null } {
  const lat = Number(a), lng = Number(b);
  return a && b && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
    ? { lat, lng } : { lat: null, lng: null };
}
function loadZipCentroids(): Map<string, [number, number]> {
  const file = path.resolve(process.cwd(), 'public', 'zip-centroids.csv');
  const out = new Map<string, [number, number]>();
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const [zip, lat, lng] = line.trim().split(',');
    if (/^\d{5}$/.test(zip)) out.set(zip, [Number(lat), Number(lng)]);
  }
  return out;
}

export function loadListings(): Listing[] {
  if (cache) return cache;
  const out: Listing[] = [];
  const coordinateCache = loadHrsaCoordinates();
  const baseFile = path.join(DATA, 'healthie-all-18225-sites.csv');
  const partsDir = path.join(DATA, 'parts');
  let baseRows: Record<string, string>[] = [];
  if (fs.existsSync(baseFile)) {
    baseRows = parseCsv(fs.readFileSync(baseFile, 'utf8'));
  } else if (fs.existsSync(partsDir)) {
    for (const f of fs.readdirSync(partsDir).sort()) {
      if (f.endsWith('.csv'))
        baseRows.push(...parseCsv(fs.readFileSync(path.join(partsDir, f), 'utf8')));
    }
  }
  for (const r of baseRows) {
    const schedule = r['Sliding schedule (as posted)'] || '';
    out.push({
      id: `hrsa:${(r['Clinic site'] || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${(r['ZIP'] || '').slice(0, 5)}-${stableHash([r['Clinic site']||'', r['Address']||'', r['City']||'', r['ZIP']||'', r['Phone']||''])}`,
      name: r['Clinic site'] || '', organization: r['Organization'] || '',
      address: r['Address'] || '', city: r['City'] || '',
      state: r['State'] || '', zip: (r['ZIP'] || '').slice(0, 5),
      phone: r['Phone'] || '', website: r['Website'] || '',
      sourceDirectory: 'hrsa-health-centers',
      siteNote: siteNote(r) || undefined,
      verificationStatus: r['Healthie verification status'] || 'unverified',
      // Verified org services supersede stale UDS lines (e.g. Tapestry no
      // longer offers dental per its own site, checked 2026-12-20).
      services: dedupeServices(r['Healthie verified services (organization-level)']
        || r['UDS-reported services (organization-level)'] || ''),
      slidingSchedule: schedule, startingFeeUsd: startingFee(schedule),
      eligibility: 'Sliding scale by income; no one denied for inability to pay at FQHCs',
      sourceUrl: r['Source(s)'] || 'https://data.hrsa.gov/data/download',
      checkedDate: r['Healthie checked date'] || '',
      contactRouteExists: Boolean(r['Phone'] || r['Website']),
      platformKey: 'healthie',
      ...(coordinateCache.get(locationKey(r['Clinic site'], r['City'], r['State'], r['ZIP'])) ||
        coordinateCache.get(`${locationKey(r['Clinic site'], r['City'], r['State'], r['ZIP'])}|${normalizedAddress(r['Address'])}`) ||
        { lat: null, lng: null }),
    });
  }
  const dirDir = path.join(DATA, 'directories');
  if (fs.existsSync(dirDir)) {
    for (const f of fs.readdirSync(dirDir).sort()) {
      if (!f.endsWith('.csv')) continue;
      for (const r of parseCsv(fs.readFileSync(path.join(dirDir, f), 'utf8'))) {
        if (r['dedupe_of']) continue; // net-new only in unified search
        out.push({
          id: `${r['source_directory']}:${stableHash([r['source_key']||'', r['name']||'', r['address']||'', r['zip']||''])}${(r['source_key']||'').slice(0, 8)}`,
          name: r['name'] || '', organization: r['organization'] || '',
          address: r['address'] || '', city: r['city'] || '',
          state: r['state'] || '', zip: r['zip'] || '',
          phone: r['phone'] || '', website: r['website'] || '',
          sourceDirectory: r['source_directory'] || '',
          verificationStatus: 'directory-listing',
          services: dedupeServices(r['services'] || ''),
          slidingSchedule: r['fee_note'] || '',
          startingFeeUsd: startingFee(r['fee_note'] || ''),
          eligibility: r['eligibility'] || '',
          sourceUrl: r['source_url'] || '', checkedDate: r['checked_date'] || '',
          contactRouteExists: Boolean(r['phone'] || r['website']),
          platformKey: 'healthie', ...sourcePoint(r['lat'], r['lng']),
        });
      }
    }
  }
  // Listings without their own coordinates are placed at their ZIP area center
  // so ZIP and radius searches include them, and are flagged as approximate.
  const centroids = loadZipCentroids();
  for (const r of out) {
    if (r.lat != null && r.lng != null) continue;
    const c = centroids.get(zip5(r.zip));
    if (c) { r.lat = c[0]; r.lng = c[1]; r.approximateLocation = true; }
  }
  // Source files contain exact duplicate rows (same name/address/phone);
  // suffix occurrences so every listing ID is unique and detail lookup exact.
  const seen = new Map<string, number>();
  for (const r of out) {
    const n = (seen.get(r.id) || 0) + 1; seen.set(r.id, n);
    if (n > 1) r.id = `${r.id}-${n}`;
  }
  cache = out;
  return out;
}

export function loadRegistry(): unknown[] {
  const f = path.join(DATA, 'directories-registry.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
}

export interface SearchParams {
  q?: string; zip?: string; state?: string; city?: string;
  latitude?: number; longitude?: number; radiusMiles?: number;
  service?: string; source?: string; verifiedPriceOnly?: boolean;
  maxFeeUsd?: number; limit?: number; offset?: number;
}

function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (degrees: number) => degrees * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function searchClinics(p: SearchParams) {
  let rows = loadListings();
  const q = (p.q || '').toLowerCase();
  if (q) rows = rows.filter(r =>
    `${r.name} ${r.organization} ${r.city}`.toLowerCase().includes(q));
  if (p.state) rows = rows.filter(r => r.state === p.state!.toUpperCase());
  if (p.city) rows = rows.filter(r =>
    r.city.toLowerCase() === p.city!.toLowerCase());
  if (p.source) rows = rows.filter(r => r.sourceDirectory === p.source);
  if (p.service) {
    const want = p.service.toLowerCase();
    rows = rows.filter(r => r.services.some(s => s.toLowerCase().includes(want))
      || serviceLabels(r.services).some(s => s.toLowerCase() === want));
  }
  if (p.verifiedPriceOnly)
    rows = rows.filter(r => r.verificationStatus === 'verified-price');
  if (p.maxFeeUsd != null)
    rows = rows.filter(r => r.startingFeeUsd != null &&
      r.startingFeeUsd <= p.maxFeeUsd!);
  const hasCenter = Number.isFinite(p.latitude) && Number.isFinite(p.longitude);
  const hasRadius = hasCenter && p.radiusMiles != null && Number.isFinite(p.radiusMiles) && p.radiusMiles > 0;
  if (p.zip && !hasRadius) {
    const z = p.zip.slice(0, 5);
    const rank = (r: Listing) => r.zip.slice(0, 5) === z ? 0
      : r.zip.slice(0, 3) === z.slice(0, 3) ? 1
      : r.zip.slice(0, 2) === z.slice(0, 2) ? 2 : 3;
    rows = [...rows].sort((a, b) => rank(a) - rank(b) ||
      (a.startingFeeUsd ?? 9999) - (b.startingFeeUsd ?? 9999));
    if (!p.state && !q) rows = rows.filter(r => rank(r) < 3);
  }
  if (hasCenter) {
    // Nearest first, so the result limit never cuts off closer clinics.
    const measured = rows.map(r => ({ r, d: r.lat != null && r.lng != null
      ? haversineMiles(p.latitude!, p.longitude!, r.lat, r.lng) : Infinity }));
    rows = measured.filter(m => !hasRadius || m.d <= p.radiusMiles!)
      .sort((a, b) => a.d - b.d).map(m => m.r);
  }
  const total = rows.length;
  const limit = Math.min(Math.max(p.limit ?? 25, 1), 200);
  const offset = Math.max(p.offset ?? 0, 0);
  return { total, limit, offset, results: rows.slice(offset, offset + limit) };
}

export function getClinic(id: string) {
  const rows = loadListings();
  const exact = rows.find(r => r.id === id);
  if (exact) return exact;
  // Legacy pre-hash IDs: resolve only when unambiguous, never guess a clinic.
  const legacy = rows.filter(r => r.id.startsWith(id + '-'));
  return legacy.length === 1 ? legacy[0] : null;
}

// 2026 HHS poverty guidelines, 48 states + DC.
const FPL_2026 = [15960, 21640, 27320, 33000, 38680, 44360, 50040, 55720];
export function estimateSlidingFee(householdSize: number, annualIncomeUsd: number) {
  const size = Math.max(1, Math.floor(householdSize));
  const guideline = size <= 8 ? FPL_2026[size - 1]
    : FPL_2026[7] + (size - 8) * 5680;
  const pct = Math.round((annualIncomeUsd / guideline) * 100);
  const band = pct <= 100 ? 'At or below 100% FPL: nominal charge only at FQHCs'
    : pct <= 150 ? '101-150% FPL: partial sliding discount'
    : pct <= 200 ? '151-200% FPL: partial sliding discount (top band)'
    : 'Above 200% FPL: no required FQHC discount; ask about self-pay rates';
  return {
    householdSize: size, annualIncomeUsd, guideline2026Usd: guideline,
    percentFpl: pct, band,
    documentsToBring: ['Photo ID', 'Proof of income (pay stubs, benefits letter, or self-declaration)',
      'Proof of household size', 'Proof of address if available'],
    disclaimer: 'Estimate only, not a quote. Call the clinic to confirm your fee. Emergency: call 911.',
  };
}

export function coverageStats() {
  const rows = loadListings();
  const bySource: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const byState: Record<string, number> = {};
  for (const r of rows) {
    bySource[r.sourceDirectory] = (bySource[r.sourceDirectory] || 0) + 1;
    byStatus[r.verificationStatus] = (byStatus[r.verificationStatus] || 0) + 1;
    const st = (r.state || '').toUpperCase();
    if (st) byState[st] = (byState[st] || 0) + 1;
  }
  return {
    totalListings: rows.length, bySource, byVerificationStatus: byStatus, byState,
    statesCovered: new Set(rows.map(r => r.state)).size,
    platformKey: 'healthie',
    note: 'Verified-price rows carry sourced posted schedules; directory-listing rows are price-not-posted unless fee note says otherwise. Call to confirm.',
  };
}

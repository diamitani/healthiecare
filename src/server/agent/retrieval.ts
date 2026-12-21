// Hybrid clinic retrieval: semantic (embedding cosine) + structured filters
// (ZIP proximity, service, verified price at income, directory source).
// Runtime source is the repo data parts (same rows loaded to master Supabase
// healthie.clinics / all_listings); SQL hybrid RPC ships in the migration
// for the database path. Fee estimates parse only posted schedules.
import fs from 'fs';
import path from 'path';
import { cosine, hashEmbed } from './embeddings.ts';
import { fplPercent } from './pal.ts';

export interface Listing {
  name: string; organization: string; address: string; city: string; state: string;
  zip: string; phone: string; website: string; status: string; services: string;
  languages: string; schedule: string; includes: string; sources: string;
  checkedDate: string; sourceDirectory: string; embedding: number[];
}
let cache: Listing[] | null = null;

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
export function loadListings(): Listing[] {
  if (cache) return cache;
  const dir = path.join(process.cwd(), 'data', 'parts');
  const out: Listing[] = [];
  if (fs.existsSync(dir)) {
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.csv')).sort()) {
      const rows = parseCsv(fs.readFileSync(path.join(dir, file), 'utf8'));
      const head = rows[0]; const idx = (n: string) => head.findIndex((h) => h.toLowerCase().startsWith(n));
      const I = { name: idx('clinic'), org: idx('organization'), addr: idx('address'), city: idx('city'),
        state: idx('state'), zip: idx('zip'), phone: idx('phone'), web: idx('website'),
        status: idx('healthie verification'), vsvc: idx('healthie verified'), usvc: idx('uds-reported'),
        lang: idx('languages'), sched: idx('sliding'), incl: idx('what the fee includes'),
        src: idx('source(s)'), checked: idx('healthie checked') };
      for (const r of rows.slice(1)) {
        if (!r[I.name]) continue;
        const services = [r[I.vsvc], r[I.usvc]].filter(Boolean).join('; ');
        const listing: Listing = {
          name: r[I.name], organization: r[I.org] || '', address: r[I.addr] || '',
          city: r[I.city] || '', state: r[I.state] || '', zip: (r[I.zip] || '').slice(0, 5),
          phone: r[I.phone] || '', website: r[I.web] || '', status: r[I.status] || 'unverified',
          services, languages: r[I.lang] || '', schedule: r[I.sched] || '',
          includes: r[I.incl] || '', sources: r[I.src] || '', checkedDate: r[I.checked] || '',
          sourceDirectory: 'hrsa-health-centers', embedding: [],
        };
        listing.embedding = hashEmbed(
          `${listing.name} ${listing.organization} ${listing.city} ${listing.state} ${services} ${listing.languages} sliding scale uninsured ${listing.schedule}`);
        out.push(listing);
      }
    }
  }
  cache = out;
  return out;
}
export function estimateFee(listing: Listing, income?: number, household = 1): string {
  if (!listing.schedule) return 'Price not posted. Call to confirm your sliding-scale fee.';
  const amounts = [...listing.schedule.matchAll(/\$ ?(\d+(?:\.\d+)?)/g)].map((m) => parseFloat(m[1]));
  if (!amounts.length) return listing.schedule.slice(0, 220);
  if (/starting at|starts at/i.test(listing.schedule)) {
    return `Posted sliding fee starts at $${Math.min(...amounts)}${listing.includes ? `, includes ${listing.includes.slice(0, 120)}` : ''}. Call to confirm your fee.`;
  }
  if (income != null && amounts.length > 1) {
    const pct = fplPercent(income, household);
    const band = pct <= 100 ? 0 : pct <= 125 ? 1 : pct <= 150 ? 2 : pct <= 175 ? 3 : amounts.length - 1;
    return `At about ${pct}% of the poverty guideline, the posted schedule suggests around $${amounts[Math.min(band, amounts.length - 1)]}. Estimate only, call to confirm.`;
  }
  return `Posted sliding schedule: ${listing.schedule.slice(0, 220)}`;
}
export interface SearchOpts { zip?: string; service?: string; income?: number; household?: number; verifiedOnly?: boolean; limit?: number }
export function hybridSearch(query: string, opts: SearchOpts = {}) {
  const q = hashEmbed(query);
  const scored = loadListings().map((l) => {
    let score = cosine(q, l.embedding) * 40;
    if (opts.zip) {
      if (l.zip === opts.zip) score += 60;
      else if (l.zip.slice(0, 3) === opts.zip.slice(0, 3)) score += 35;
      else if (l.zip.slice(0, 2) === opts.zip.slice(0, 2)) score += 15;
      else score -= 25;
    }
    if (opts.service && l.services.toLowerCase().includes(opts.service)) score += 25;
    if (l.status === 'verified-price') score += 20;
    else if (l.status === 'services-only') score += 8;
    return { listing: l, score };
  }).filter(({ listing }) => !opts.verifiedOnly || listing.status === 'verified-price');
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, opts.limit || 3).map(({ listing, score }) => ({
    name: listing.name, organization: listing.organization,
    address: `${listing.address}, ${listing.city}, ${listing.state} ${listing.zip}`,
    phone: listing.phone, website: listing.website, zip: listing.zip,
    verificationStatus: listing.status, services: listing.services,
    languages: listing.languages, sourceDirectory: listing.sourceDirectory,
    feeEstimate: estimateFee(listing, opts.income, opts.household),
    source: listing.sources, checkedDate: listing.checkedDate,
    score: Math.round(score * 10) / 10,
  }));
}

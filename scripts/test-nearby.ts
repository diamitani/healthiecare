// Audit: nearby selection must stay in the clinic's own state/ZIP area.
// Run: bun scripts/test-nearby.ts  (or npx tsx scripts/test-nearby.ts)
import { searchClinics, coverageStats } from '../src/server/healthieApi.ts';
import { selectNearbyClinics, nearbyLabel } from '../src/lib/nearbyClinics.ts';

const toClinic = (r: any) => ({ id: r.id, name: r.name, city: r.city, state: r.state, zip: r.zip });
let failures = 0;
const samples = [
  { zip: '60626', state: 'IL', city: 'Chicago' },
  { zip: '90210', state: 'CA', city: 'Beverly Hills' },
  { zip: '10001', state: 'NY', city: 'New York' },
  { zip: '77002', state: 'TX', city: 'Houston' },
  { zip: '04101', state: 'ME', city: 'Portland' },
  { zip: '99501', state: 'AK', city: 'Anchorage' },
];
for (const s of samples) {
  const rows = searchClinics({ zip: s.zip, state: s.state, limit: 50 }).results;
  const anchor = rows[0] ? toClinic(rows[0]) : { id: 'anchor', name: 'Anchor', ...s };
  const nearby = selectNearbyClinics(anchor as any, rows.map(toClinic) as any, 3);
  const bad = nearby.filter((c: any) => c.state !== s.state || c.id === anchor.id);
  console.log(`${s.zip} ${s.city}, ${s.state}: anchor=${anchor.name} label="${nearbyLabel(anchor as any)}" nearby=[${nearby.map((c: any) => `${c.name} (${c.city}, ${c.state} ${c.zip})`).join('; ')}]`);
  if (bad.length || nearby.length === 0) { failures++; console.log('  FAIL'); }
}
// Regression: Chicago anchor must never return Maine, even given Maine candidates.
const chi = { id: 'a', name: 'Tapestry', city: 'Chicago', state: 'IL', zip: '60626' };
const mixed = [
  { id: 'me1', name: 'Maine Clinic', city: 'Portland', state: 'ME', zip: '04101' },
  { id: 'il1', name: 'Rogers Park Clinic', city: 'Chicago', state: 'IL', zip: '60626' },
  { id: 'il2', name: 'Evanston Clinic', city: 'Evanston', state: 'IL', zip: '60202' },
];
const picked = selectNearbyClinics(chi as any, mixed as any, 3);
console.log('regression 60626 vs Maine candidates:', picked.map((c: any) => c.id).join(','));
if (picked.some((c: any) => c.state === 'ME') || picked[0]?.id !== 'il1') failures++;
console.log('totalListings', coverageStats().totalListings);
if (failures) { console.error(`${failures} FAILURES`); process.exit(1); }
console.log('ALL NEARBY CHECKS PASS');

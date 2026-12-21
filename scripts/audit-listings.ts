// Audit: unique IDs, deduped services, Tapestry dental, 60626 accuracy.
import { loadListings, getClinic, coverageStats } from '../src/server/healthieApi.ts';
const rows = loadListings();
const ids = new Set(rows.map(r => r.id));
const dupSvc = rows.filter(r => new Set(r.services.map(s=>s.toLowerCase())).size !== r.services.length);
const tapestryDental = rows.filter(r => /tapestry/i.test(r.organization) && r.services.some(s=>/dental/i.test(s)));
const gale = rows.find(r => r.name.includes('Tapestry 360 Health - Gale'));
const checks: Array<[string, boolean]> = [
  ['total 24059', rows.length === 24059],
  ['all IDs unique', ids.size === rows.length],
  ['no duplicate services', dupSvc.length === 0],
  ['no Tapestry dental', tapestryDental.length === 0],
  ['Gale address/phone/fee', !!gale && gale.address === '1631 W Jonquil Ter' && gale.phone === '773-366-7710' && gale.startingFeeUsd === 35 && gale.zip === '60626'],
  ['detail lookup exact', !!gale && getClinic(gale.id)?.address === gale.address],
  ['stats total', coverageStats().totalListings === 24059],
];
for (const [name, ok] of checks) console.log(ok ? 'PASS' : 'FAIL', name);
console.log({ total: rows.length, uniqueIds: ids.size, dupServiceRows: dupSvc.length, tapestryDental: tapestryDental.length,
  zip60626: rows.filter(r=>r.zip==='60626').map(r=>`${r.name} | ${r.address} | ${r.phone} | $${r.startingFeeUsd ?? 'call'}`) });
if (checks.some(([,ok])=>!ok)) process.exit(1);

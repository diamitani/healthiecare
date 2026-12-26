import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listingToClinic } from '../src/lib/listingToClinic.ts';
import { resolveZipCenter } from '../src/lib/eligibility.ts';
import { parseZipCentroidCsv } from '../src/lib/zipCentroids.ts';
import { loadListings, searchClinics } from '../src/server/healthieApi.ts';

function miles(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (n: number) => n * Math.PI / 180;
  const dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const listings = loadListings();
const rogersPark = listings.find(row => row.zip === '60626' &&
  row.name === 'ACCESS Rogers Park Family Health Center');
assert.ok(rogersPark, '60626 HRSA clinic is present');
assert.ok(rogersPark.lat !== null && rogersPark.lng !== null, 'HRSA coordinates are attached');
assert.ok(rogersPark.lat > 41 && rogersPark.lat < 43 && rogersPark.lng < -87 && rogersPark.lng > -89,
  'Chicago clinic coordinates are within the expected Chicago bounds');
const legacySearchCenter = { lat: 41.8957, lng: -87.6922 };
assert.ok(Math.round(miles(legacySearchCenter.lat, legacySearchCenter.lng, rogersPark.lat, rogersPark.lng) * 10) / 10 < 10,
  '60626 clinic distance is local, not 6099.8 miles');
assert.equal(Math.round(miles(legacySearchCenter.lat, legacySearchCenter.lng, 0, 0) * 10) / 10, 6099.8,
  'regression fixture reproduces the original false distance');

const centroids = parseZipCentroidCsv(readFileSync(new URL('../public/zip-centroids.csv', import.meta.url), 'utf8'));
const zipCenter = centroids.get('60626');
assert.ok(zipCenter, 'Census ZCTA center exists for 60626');
assert.ok(miles(zipCenter.lat, zipCenter.lng, rogersPark.lat, rogersPark.lng) < 2,
  'ACCESS Rogers Park is close to the 60626 ZCTA center');

const local60626 = listings.filter(row => row.zip === '60626' && row.lat !== null && row.lng !== null)
  .map(listingToClinic);
const dataCenter = resolveZipCenter('60626', local60626);
assert.ok(dataCenter, 'exact-ZIP clinic points can provide a fallback center');
assert.ok(miles(dataCenter.lat, dataCenter.lng, rogersPark.lat, rogersPark.lng) < 5,
  'exact-ZIP fallback stays inside the 60626 area');
const wrongPrefixClinic = listings.find(row => row.zip === '60622' && row.lat !== null && row.lng !== null);
assert.ok(wrongPrefixClinic, 'central Chicago prefix fixture exists');
assert.equal(resolveZipCenter('60626', [listingToClinic(wrongPrefixClinic)]), null,
  'a full ZIP must not fall back to an unrelated clinic sharing its three-digit prefix');

const nearby = searchClinics({ zip: '60626', latitude: zipCenter.lat, longitude: zipCenter.lng, radiusMiles: 25, limit: 200 });
assert.ok(nearby.total > 0, '60626 search finds nearby clinics');
assert.ok(nearby.results.every(row => row.lat !== null && row.lng !== null),
  'radius-filtered API results have coordinates');
assert.ok(nearby.results.every(row => miles(zipCenter.lat, zipCenter.lng, row.lat!, row.lng!) <= 25),
  'radius results stay inside the ZIP area radius');
assert.ok(nearby.results.some(row => row.name === rogersPark.name), 'nearby API search includes ACCESS Rogers Park');
assert.ok(!nearby.results.some(row => row.lat === 0 && row.lng === 0), 'no zero-coordinate result');
console.log(`PASS: ${nearby.total} clinics within 25 miles of ZIP 60626; ${rogersPark.name} is ${miles(zipCenter.lat, zipCenter.lng, rogersPark.lat, rogersPark.lng).toFixed(1)} miles from the Census ZCTA center.`);

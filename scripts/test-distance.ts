import assert from 'node:assert/strict';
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
const searchCenter = { lat: 41.8957, lng: -87.6922 };
assert.ok(Math.round(miles(searchCenter.lat, searchCenter.lng, rogersPark.lat, rogersPark.lng) * 10) / 10 < 10,
  '60626 clinic distance is local, not 6099.8 miles');
assert.equal(Math.round(miles(searchCenter.lat, searchCenter.lng, 0, 0) * 10) / 10, 6099.8,
  'regression fixture reproduces the original false distance');

const nearby = searchClinics({ zip: '60626', latitude: 41.9957, longitude: -87.6922, radiusMiles: 25, limit: 200 });
assert.ok(nearby.total > 0, '60626 search finds nearby clinics');
assert.ok(nearby.results.every(row => row.lat !== null && row.lng !== null),
  'radius-filtered API results have coordinates');
assert.ok(nearby.results.every(row => miles(41.9957, -87.6922, row.lat!, row.lng!) <= 25),
  'radius results stay inside the requested radius');
assert.ok(!nearby.results.some(row => row.lat === 0 && row.lng === 0), 'no zero-coordinate result');
console.log(`PASS: ${nearby.total} radius-valid clinics within 25 miles of 60626; ${rogersPark.name} at ${rogersPark.lat}, ${rogersPark.lng}`);

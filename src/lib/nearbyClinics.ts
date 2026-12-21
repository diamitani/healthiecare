import type { Clinic } from '../types/healthie.ts';

// Nearby must be anchored to the clinic being viewed (its ZIP/state/city),
// never to a default location or to 0,0 coordinates. API listings carry no
// lat/lng, so distance-from-0,0 previously surfaced Maine clinics for a
// Chicago clinic. Rank by ZIP proximity within the same state instead.
export function zipProximityRank(clinicZip: string, candidateZip: string): number {
  const a = (clinicZip || '').slice(0, 5);
  const b = (candidateZip || '').slice(0, 5);
  if (!a || !b) return 4;
  if (a === b) return 0;
  if (a.slice(0, 3) === b.slice(0, 3)) return 1;
  if (a.slice(0, 2) === b.slice(0, 2)) return 2;
  if (a[0] === b[0]) return 3;
  return 4;
}

export function selectNearbyClinics(
  clinic: Pick<Clinic, 'id' | 'zip' | 'state' | 'city'>,
  candidates: Clinic[],
  limit = 3
): Clinic[] {
  const state = (clinic.state || '').toUpperCase();
  return candidates
    .filter((c) => c.id !== clinic.id)
    // Same state only: a clinic in another state is never "nearby" here.
    // (Border ZIPs can search explicitly; the label stays accurate.)
    .filter((c) => state && (c.state || '').toUpperCase() === state)
    .filter((c) => zipProximityRank(clinic.zip, c.zip) < 4)
    .sort((a, b) => {
      const rankDiff = zipProximityRank(clinic.zip, a.zip) - zipProximityRank(clinic.zip, b.zip);
      if (rankDiff !== 0) return rankDiff;
      const aCity = a.city?.toLowerCase() === clinic.city?.toLowerCase() ? 0 : 1;
      const bCity = b.city?.toLowerCase() === clinic.city?.toLowerCase() ? 0 : 1;
      if (aCity !== bCity) return aCity - bCity;
      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);
}

export function nearbyLabel(clinic: Pick<Clinic, 'zip' | 'state' | 'city'>): string {
  const zip = (clinic.zip || '').slice(0, 5);
  if (zip) return `More clinics near ${zip}`;
  if (clinic.city && clinic.state) return `More clinics in ${clinic.city}, ${clinic.state}`;
  return 'More clinics';
}

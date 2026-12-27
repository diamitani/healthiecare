import { STATE_BY_CODE } from '../data/usStates.ts';
import type { Clinic, HoursSchedule, InsuranceProgram, RankedClinic } from '../types/healthie.ts';

// 2026 Contiguous US HHS Federal Poverty Level baseline
const FPL_BASE_1_PERSON = 15650;
const FPL_PER_ADDITIONAL = 5500;

export interface RedactionResult {
  redactedText: string;
  redactionsCount: number;
}

export function redactPII(input: string): RedactionResult {
  let count = 0;
  const replaceCount = (text: string, regex: RegExp, replacement: string | ((...args: string[]) => string)) =>
    text.replace(regex, (...args) => {
      count += 1;
      return typeof replacement === 'function' ? replacement(...args) : replacement;
    });

  let out = input || '';
  // SSN patterns
  out = replaceCount(out, /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g, '[REDACTED_SSN]');
  // Labeled DOBs
  out = replaceCount(
    out,
    /\b(DOB|Date of Birth|Birthdate|Born)\s*[:\-]?\s*\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/gi,
    (_m, label) => `${label}: [REDACTED_DOB]`
  );
  // Emails
  out = replaceCount(out, /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]');
  // Labeled account / member / MRN / policy numbers
  out = replaceCount(
    out,
    /\b(Account|Acct|Member ID|Policy|MRN|Patient ID|Routing|Bank)\s*[#:\-]?\s*[A-Z0-9\-]{5,22}\b/gi,
    (_m, label) => `${label}: [REDACTED_ID]`
  );
  // Direct long phone numbers labeled as personal/patient phone
  out = replaceCount(
    out,
    /\b(Patient Phone|Home Phone|Cell|Mobile)\s*[:\-]?\s*\(?\d{3}\)?[-\s.]?\d{3}[-\s.]?\d{4}\b/gi,
    (_m, label) => `${label}: [REDACTED_PHONE]`
  );

  return { redactedText: out, redactionsCount: count };
}

export function calculateFplPercent(annualIncomeUsd: number, householdSize: number): number {
  const safeSize = Math.max(1, Math.min(12, Math.round(householdSize || 1)));
  const guideline = FPL_BASE_1_PERSON + (safeSize - 1) * FPL_PER_ADDITIONAL;
  return Math.round((Math.max(0, annualIncomeUsd) / guideline) * 100);
}

export function isMedicaidExpansionState(stateCode: string): boolean {
  const meta = STATE_BY_CODE.get(stateCode.trim().toUpperCase());
  return meta ? meta.medicaidExpanded : true;
}

export function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3958.8;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function isClinicOpenNow(hours: HoursSchedule, now = new Date()): { open: boolean; label: string } {
  const days = [hours.mon, hours.tue, hours.wed, hours.thu, hours.fri, hours.sat, hours.sun];
  if (days.every((d) => !d || !d.open)) return { open: false, label: 'Call for hours' };
  const dayKeys: Array<keyof Omit<HoursSchedule, 'notes'>> = [
    'sun',
    'mon',
    'tue',
    'wed',
    'thu',
    'fri',
    'sat',
  ];
  const today = hours[dayKeys[now.getDay()]];
  if (!today || today.closed || !today.open || !today.close) {
    return { open: false, label: 'Closed today' };
  }
  const [oH, oM] = today.open.split(':').map(Number);
  const [cH, cM] = today.close.split(':').map(Number);
  const mins = now.getHours() * 60 + now.getMinutes();
  const openMins = oH * 60 + (oM || 0);
  const closeMins = cH * 60 + (cM || 0);

  if (mins >= openMins && mins < closeMins) {
    return { open: true, label: `Open until ${formatTime12h(today.close)}` };
  }
  if (mins < openMins) {
    return { open: false, label: `Opens at ${formatTime12h(today.open)}` };
  }
  return { open: false, label: 'Closed now' };
}

export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return 'Closed';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

// Known Illinois & major ZIP prefix coordinates for instant offline ZIP lookup
const ZIP_CENTROIDS: Record<string, { lat: number; lng: number; label: string }> = {
  '60607': { lat: 41.8722, lng: -87.6512, label: 'West Loop / Near West, Chicago' },
  '60622': { lat: 41.8992, lng: -87.6828, label: 'West Town, Chicago' },
  '60613': { lat: 41.954, lng: -87.6589, label: 'Uptown / Lakeview, Chicago' },
  '60608': { lat: 41.8495, lng: -87.6713, label: 'Pilsen / Little Village, Chicago' },
  '60623': { lat: 41.8481, lng: -87.7176, label: 'North Lawndale, Chicago' },
  '60641': { lat: 41.9467, lng: -87.7462, label: 'Old Irving Park, Chicago' },
  '60660': { lat: 41.9912, lng: -87.6657, label: 'Edgewater / Rogers Park, Chicago' },
  '60637': { lat: 41.7805, lng: -87.6036, label: 'Hyde Park / Woodlawn, Chicago' },
  '60612': { lat: 41.8802, lng: -87.6873, label: 'Illinois Medical District, Chicago' },
  '60610': { lat: 41.9038, lng: -87.6368, label: 'Near North, Chicago' },
  '60644': { lat: 41.8812, lng: -87.7568, label: 'Austin, Chicago' },
  '60611': { lat: 41.8949, lng: -87.6205, label: 'Streeterville, Chicago' },
  '60202': { lat: 42.0334, lng: -87.6908, label: 'Evanston, IL' },
  '60506': { lat: 41.7706, lng: -88.3489, label: 'Aurora, IL' },
  '60432': { lat: 41.5312, lng: -88.0672, label: 'Joliet, IL' },
  '61102': { lat: 42.2564, lng: -89.1157, label: 'Rockford, IL' },
  '61603': { lat: 40.7131, lng: -89.5752, label: 'Peoria, IL' },
  '62703': { lat: 39.7769, lng: -89.6345, label: 'Springfield, IL' },
  '61820': { lat: 40.1164, lng: -88.2434, label: 'Champaign, IL' },
  '62205': { lat: 38.6131, lng: -90.1232, label: 'East St. Louis, IL' },
};

export function resolveZipCenter(
  zipOrCity: string,
  clinics: Clinic[]
): { lat: number; lng: number; label: string } | null {
  const raw = zipOrCity.trim();
  if (!raw) return null;

  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length >= 3) {
    const clean5 = digits.slice(0, 5);
    if (ZIP_CENTROIDS[clean5]) return ZIP_CENTROIDS[clean5];

    const exactClinics = clinics.filter((c) =>
      c.zip.slice(0, 5) === clean5 && Number.isFinite(c.lat) && Number.isFinite(c.lng)
    );
    if (exactClinics.length > 0) {
      const lat = exactClinics.reduce((sum, clinic) => sum + clinic.lat, 0) / exactClinics.length;
      const lng = exactClinics.reduce((sum, clinic) => sum + clinic.lng, 0) / exactClinics.length;
      const first = exactClinics[0];
      return { lat, lng, label: `ZIP ${clean5} near ${first.city}, ${first.state}` };
    }

    // A full ZIP with no local point is unresolved. Never use a random clinic
    // from its three-digit prefix as a distance center.
    if (digits.length >= 5) return null;

    const prefix3 = digits.slice(0, 3);
    const prefixClinic = clinics.find((c) => c.zip.startsWith(prefix3));
    if (prefixClinic) {
      return {
        lat: prefixClinic.lat,
        lng: prefixClinic.lng,
        label: `${prefixClinic.city}, ${prefixClinic.state}`,
      };
    }
  }

  // City or state name match across all indexed clinics & 51 US jurisdictions
  const lower = raw.toLowerCase();
  const cityMatch = clinics.find((c) => c.city.toLowerCase() === lower || c.city.toLowerCase().includes(lower));
  if (cityMatch) {
    return {
      lat: cityMatch.lat,
      lng: cityMatch.lng,
      label: `${cityMatch.city}, ${cityMatch.state}`,
    };
  }

  const upper2 = raw.toUpperCase();
  const stateByCode = STATE_BY_CODE.get(upper2);
  if (stateByCode) {
    return { lat: stateByCode.lat, lng: stateByCode.lng, label: `${stateByCode.majorCity}, ${stateByCode.code}` };
  }

  for (const st of STATE_BY_CODE.values()) {
    if (st.name.toLowerCase() === lower || st.majorCity.toLowerCase() === lower) {
      return { lat: st.lat, lng: st.lng, label: `${st.majorCity}, ${st.code}` };
    }
  }

  return null;
}

export function rankClinics(
  clinics: Clinic[],
  fplPercent: number,
  state: string,
  zip: string,
  hasMedicalBill: boolean
): RankedClinic[] {
  const upperState = state.trim().toUpperCase();
  const zipPrefix = zip.trim().slice(0, 3);
  const center = resolveZipCenter(zip, clinics);

  const stateClinics = clinics.filter((c) => c.state.toUpperCase() === upperState);
  const pool = stateClinics.length > 0 ? stateClinics : clinics;

  return pool
    .map((c) => {
      let score = 0;
      const reasons: string[] = [];

      if (fplPercent <= c.slidingScaleMaxFpl) {
        score += 50;
        reasons.push(`Estimated ${fplPercent}% FPL qualifies under the ${c.slidingScaleMaxFpl}% FPL ceiling`);
      } else {
        score += 10;
        reasons.push(`Above sliding-scale cap (${c.slidingScaleMaxFpl}% FPL); inquire about prompt-pay discount`);
      }

      if (c.costType === 'free' && fplPercent <= c.slidingScaleMaxFpl) {
        score += 15;
        reasons.push('$0 no-cost clinic for eligible uninsured patients');
      }

      let distanceMiles: number | undefined;
      if (center) {
        distanceMiles = haversineMiles(center.lat, center.lng, c.lat, c.lng);
        if (distanceMiles <= 10) {
          score += 30;
          reasons.push(`${distanceMiles} miles from ZIP ${zip}`);
        } else if (distanceMiles <= 30) {
          score += 18;
          reasons.push(`${distanceMiles} miles from ZIP ${zip}`);
        }
      } else if (zipPrefix && c.zip.startsWith(zipPrefix)) {
        score += 25;
        reasons.push(`Located in your ZIP area (${c.zip})`);
      }

      if (hasMedicalBill && c.clinicType === 'charity_care') {
        score += 35;
        reasons.push('Offers 501(r) hospital charity care & medical bill forgiveness');
      }

      return {
        ...c,
        distanceMiles,
        matchScore: score,
        matchReasons: reasons,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

export function matchInsurance(
  programs: InsuranceProgram[],
  fplPercent: number,
  state: string,
  hasChildren: boolean
): InsuranceProgram[] {
  const upperState = state.trim().toUpperCase();
  const expansion = isMedicaidExpansionState(upperState);

  const matched = programs
    .filter((p) => p.state === 'ALL' || p.state.toUpperCase() === upperState)
    .filter((p) => {
      if (p.medicaidExpansionRequired && !expansion) return false;
      if (p.programType === 'chip' && !hasChildren) return false;
      return fplPercent >= p.minFpl && fplPercent <= p.maxFpl;
    });

  // Prefer state-specific Medicaid/CHIP over generic national fallback when both match
  const hasStateMedicaid = matched.some((p) => p.programType === 'medicaid' && p.state === upperState);
  const hasStateChip = matched.some((p) => p.programType === 'chip' && p.state === upperState);

  return matched
    .filter((p) => {
      if (hasStateMedicaid && p.programType === 'medicaid' && p.state === 'ALL') return false;
      if (hasStateChip && p.programType === 'chip' && p.state === 'ALL') return false;
      return true;
    })
    .map((p) => ({
      ...p,
      matchReason: `Matches ${fplPercent}% FPL (${p.minFpl}%–${p.maxFpl}% FPL band) in ${upperState}`,
    }));
}

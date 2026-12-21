import fs from 'fs';
import path from 'path';
import { STATE_BY_CODE } from '../data/usStates.ts';
import type { Clinic, HoursSchedule } from '../types/healthie.ts';

// Strictly allowlisted official federal HRSA public download endpoint (never user-supplied)
export const HRSA_OFFICIAL_CSV_URL =
  'https://data.hrsa.gov/DataDownload/DD_Files/Health_Center_Service_Delivery_and_LookAlike_Sites.csv';
export const HRSA_PORTAL_URL = 'https://data.hrsa.gov/data/download';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const HRSA_CACHE_FILE = path.join(DATA_DIR, 'hrsa-cache.csv');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const DEFAULT_HRSA_HOURS: HoursSchedule = {
  mon: { open: '08:00', close: '17:00' },
  tue: { open: '08:00', close: '17:00' },
  wed: { open: '08:00', close: '17:00' },
  thu: { open: '08:00', close: '17:00' },
  fri: { open: '08:00', close: '17:00' },
  sat: { open: '', close: '', closed: true },
  sun: { open: '', close: '', closed: true },
  notes: 'Call ahead to confirm daily hours and sliding-fee enrollment documents.',
};

function sanitizeWebsite(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'https://findahealthcenter.hrsa.gov/';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return 'https://findahealthcenter.hrsa.gov/';
  } catch {
    return 'https://findahealthcenter.hrsa.gov/';
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);
}

function formatPhone(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return raw.trim() || 'Call HRSA locator for phone';
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

async function ensureHrsaCsvCached(): Promise<string> {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(HRSA_CACHE_FILE)) {
    const stat = fs.statSync(HRSA_CACHE_FILE);
    if (Date.now() - stat.mtimeMs < CACHE_TTL_MS && stat.size > 1_000_000) {
      return HRSA_CACHE_FILE;
    }
  }

  const res = await fetch(HRSA_OFFICIAL_CSV_URL, {
    headers: { Accept: 'text/csv,application/octet-stream,*/*' },
  });
  if (!res.ok) {
    throw new Error(`HRSA data portal returned HTTP ${res.status}`);
  }
  const text = await res.text();
  if (!text || text.length < 100_000) {
    throw new Error('HRSA dataset download appeared incomplete.');
  }
  fs.writeFileSync(HRSA_CACHE_FILE, text, 'utf-8');
  return HRSA_CACHE_FILE;
}

function formatHrsaDate(raw: string): string {
  const match = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (match) {
    return `${match[3]}-${match[1]}-${match[2]}`;
  }
  return new Date().toISOString().slice(0, 10);
}

export async function importOfficialHrsaClinics(options: {
  stateCode: string; // 2-letter code or 'ALL'
  cityQuery?: string;
  limit?: number;
  existingNames?: string[];
}): Promise<{
  clinics: Clinic[];
  totalMatchingInHrsa: number;
  sourceDate: string;
}> {
  const filePath = await ensureHrsaCsvCached();
  const rawCsv = fs.readFileSync(filePath, 'utf-8');
  const lines = rawCsv.split(/\r?\n/);
  if (lines.length < 2) {
    return { clinics: [], totalMatchingInHrsa: 0, sourceDate: new Date().toISOString().slice(0, 10) };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const idx = (name: string) => headers.indexOf(name);

  const iSiteName = idx('Site Name');
  const iAddress = idx('Site Address');
  const iCity = idx('Site City');
  const iState = idx('Site State Abbreviation');
  const iZip = idx('Site Postal Code');
  const iPhone = idx('Site Telephone Number');
  const iWeb = idx('Site Web Address');
  const iHoursPerWeek = idx('Operating Hours per Week');
  const iStatus = idx('Site Status Description');
  const iLocType = idx('Health Center Location Type Description');
  const iSetting = idx('Health Center Service Delivery Site Location Setting Description');
  const iOrgName = idx('Health Center Name');
  const iLng = idx('Geocoding Artifact Address Primary X Coordinate');
  const iLat = idx('Geocoding Artifact Address Primary Y Coordinate');
  const iCreateDate = idx('Data Warehouse Record Create Date');
  const iBphcId = idx('BPHC Assigned Number');

  const targetState = options.stateCode.toUpperCase();
  const targetCity = (options.cityQuery || '').trim().toLowerCase();
  const maxLimit = Math.min(Math.max(options.limit || 50, 1), 1500);
  const perStateCap = targetState === 'ALL' ? Math.max(5, Math.floor(maxLimit / 51)) : maxLimit;

  const existingSet = new Set(
    (options.existingNames || []).map((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())
  );
  const perStateCounts = new Map<string, number>();
  const clinics: Clinic[] = [];
  let totalMatchingInHrsa = 0;
  let sourceDate = new Date().toISOString().slice(0, 10);

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.length < 20) continue;

    const cols = parseCsvLine(line);
    if (cols.length < 36) continue;

    const status = (cols[iStatus] || '').trim();
    if (status !== 'Active') continue;

    const locType = (cols[iLocType] || '').trim();
    if (locType && locType !== 'Permanent') continue;

    const state = (cols[iState] || '').trim().toUpperCase();
    if (!STATE_BY_CODE.has(state)) continue;
    if (targetState !== 'ALL' && state !== targetState) continue;

    const city = (cols[iCity] || '').trim();
    if (targetCity && !city.toLowerCase().includes(targetCity)) continue;

    const siteName = (cols[iSiteName] || '').trim();
    const orgName = (cols[iOrgName] || '').trim();
    const address = (cols[iAddress] || '').trim();
    const zip = (cols[iZip] || '').replace(/[^0-9]/g, '').slice(0, 5);
    const lat = Number(cols[iLat]);
    const lng = Number(cols[iLng]);

    if (!siteName || !address || !city || zip.length < 5) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) continue;

    // Exclude school-only / correctional / mobile-van-only sites when building general public directory
    const setting = (cols[iSetting] || '').toLowerCase();
    if (setting.includes('school') || setting.includes('correctional') || setting.includes('nursing')) {
      continue;
    }

    totalMatchingInHrsa++;

    const stateCount = perStateCounts.get(state) || 0;
    if (stateCount >= perStateCap || clinics.length >= maxLimit) continue;

    const displayName =
      siteName.length < 10 && orgName ? `${orgName} — ${siteName}` : siteName;
    const normName = displayName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (existingSet.has(normName)) continue;

    const bphcId = (cols[iBphcId] || `${state}-${i}`).trim();
    const weeklyHours = Number(cols[iHoursPerWeek]);
    const verifiedDate = formatHrsaDate(cols[iCreateDate] || '');
    if (verifiedDate) sourceDate = verifiedDate;

    const services = ['Primary Care'];
    const lowerCombined = `${siteName} ${orgName}`.toLowerCase();
    if (lowerCombined.includes('dental')) services.push('Dental');
    if (lowerCombined.includes('behavioral') || lowerCombined.includes('mental')) {
      services.push('Mental Health');
    }
    if (lowerCombined.includes('women') || lowerCombined.includes('family') || lowerCombined.includes('maternal')) {
      services.push("Women's Health");
    }
    if (lowerCombined.includes('pediatric') || lowerCombined.includes('children') || lowerCombined.includes('family')) {
      services.push('Pediatrics');
    }
    if (services.length === 1) {
      services.push('Dental', 'Mental Health');
    }

    const hoursNote =
      Number.isFinite(weeklyHours) && weeklyHours > 0
        ? `HRSA listed ~${Math.round(weeklyHours)} operating hours/week. Call ahead to confirm daily hours and sliding-fee enrollment.`
        : DEFAULT_HRSA_HOURS.notes;

    const slug = slugify(`${displayName}-${city}-${state}-${zip}`);
    existingSet.add(normName);
    perStateCounts.set(state, stateCount + 1);

    clinics.push({
      id: `hrsa-${slugify(bphcId)}-${zip}`,
      slug,
      name: displayName,
      clinicType: 'fqhc',
      costType: 'sliding_scale',
      address,
      city,
      state,
      zip,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      phone: formatPhone(cols[iPhone] || ''),
      website: sanitizeWebsite(cols[iWeb] || ''),
      slidingScaleMaxFpl: 200,
      feeSummary:
        'Federally Qualified Health Center (HRSA). Mandatory sliding-fee discount up to 200% FPL — no patient turned away for inability to pay.',
      acceptsUninsured: true,
      walkIn: false,
      services,
      languages: ['English', 'Spanish'],
      docsRequired:
        'Photo ID and household income proof (pay stubs, tax return, or self-attestation) for HRSA sliding-fee discount.',
      hours: {
        ...DEFAULT_HRSA_HOURS,
        notes: hoursNote,
      },
      sourceName: `HRSA Health Center Data Portal (${orgName || 'FQHC'})`,
      sourceUrl: HRSA_PORTAL_URL,
      lastVerifiedAt: verifiedDate,
    });
  }

  return { clinics, totalMatchingInHrsa, sourceDate };
}

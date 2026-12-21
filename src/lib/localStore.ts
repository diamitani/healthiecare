import type { Clinic, ClinicReport, StateSeedStatus } from '../types/healthie.ts';

const KEYS = {
  clinics: 'healthie_master_clinics_v1',
  savedIds: 'healthie_saved_clinic_ids_v1',
  reports: 'healthie_clinic_reports_v1',
  seedRuns: 'healthie_seeding_runs_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadLocalClinics(): Clinic[] {
  return safeRead<Clinic[]>(KEYS.clinics, []);
}

export function saveLocalClinics(clinics: Clinic[]): void {
  safeWrite(KEYS.clinics, clinics);
}

export function mergeClinicsDedupe(primary: Clinic[], secondary: Clinic[]): Clinic[] {
  const map = new Map<string, Clinic>();
  for (const c of [...primary, ...secondary]) {
    const key = `${c.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}::${c.zip.slice(0, 5)}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, c);
    } else if (!existing.feeSchedule && c.feeSchedule) {
      map.set(key, {
        ...existing,
        feeSchedule: c.feeSchedule,
        feeSummary: c.feeSummary || existing.feeSummary,
        sourceUrl: c.sourceUrl || existing.sourceUrl,
        lastVerifiedAt: c.lastVerifiedAt || existing.lastVerifiedAt,
      });
    }
  }
  return Array.from(map.values());
}

export function loadSavedClinicIds(): string[] {
  return safeRead<string[]>(KEYS.savedIds, []);
}

export function saveSavedClinicIds(ids: string[]): void {
  safeWrite(KEYS.savedIds, ids);
}

export function loadLocalReports(): ClinicReport[] {
  return safeRead<ClinicReport[]>(KEYS.reports, []);
}

export function saveLocalReports(reports: ClinicReport[]): void {
  safeWrite(KEYS.reports, reports);
}

export function loadLocalSeedRuns(): StateSeedStatus[] {
  return safeRead<StateSeedStatus[]>(KEYS.seedRuns, []);
}

export function saveLocalSeedRuns(runs: StateSeedStatus[]): void {
  safeWrite(KEYS.seedRuns, runs);
}

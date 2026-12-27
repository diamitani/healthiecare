import type { Clinic } from '../types/healthie.ts';

/** Directory service codes and phrases mapped to the labels the UI filters on. */
const SERVICE_RULES: Array<[RegExp, string]> = [
  [/^primary\b|outpatient\/ambulatory medical/i, 'Primary Care'],
  [/dental|oral health/i, 'Dental'],
  [/mental|behavioral/i, 'Mental Health'],
  [/^vision/i, 'Vision'],
  [/pharma/i, 'Pharmacy'],
  [/obgyn|family planning|women/i, "Women's Health"],
  [/pediatric/i, 'Pediatrics'],
  [/^substance/i, 'Substance Use'],
];

export function serviceLabels(raw: string[]): string[] {
  const out = new Set<string>();
  for (const s of raw) {
    const hit = SERVICE_RULES.find(([re]) => re.test(s));
    out.add(hit ? hit[1] : s);
  }
  return [...out];
}

const SOURCE_KINDS: Record<string, string> = {
  ihs: 'Indian Health Service',
  'ryan-white': 'Ryan White HIV Care',
  'title-x': 'Title X Family Planning',
  'dental-schools-ipeds': 'Dental School Clinic',
};

export function kindLabel(c: Pick<Clinic, 'costType' | 'sourceDirectory'>): string {
  if (c.sourceDirectory && SOURCE_KINDS[c.sourceDirectory]) return SOURCE_KINDS[c.sourceDirectory];
  if (c.costType === 'free') return 'Free Clinic ($0)';
  if (c.costType === 'charity_care') return 'Hospital Charity Care';
  return 'Sliding-Scale Health Center';
}

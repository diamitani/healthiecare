// Hand-entered listings, checked against each organization's own website on
// 2026-12-26. Anything not confirmed there is left blank ("Call for hours").
import type { Clinic, HoursSchedule } from '../types/healthie.ts';

const CHECKED = '2026-12-26';
const FQHC_FEE = 'Sliding-scale fees based on income and family size. Call to confirm your fee.';

/** "08:30-17:00" per day, Monday first; "" means closed. */
function week(days: string[], notes?: string): HoursSchedule {
  const [mon, tue, wed, thu, fri, sat, sun] = days.map((d) => {
    if (!d) return { open: '', close: '', closed: true };
    const [open, close] = d.split('-');
    return { open, close };
  });
  return { mon, tue, wed, thu, fri, sat, sun, notes: notes || 'Call to confirm hours before you go.' };
}
const UNKNOWN: HoursSchedule = {
  mon: { open: '', close: '' }, tue: { open: '', close: '' }, wed: { open: '', close: '' },
  thu: { open: '', close: '' }, fri: { open: '', close: '' }, sat: { open: '', close: '' },
  sun: { open: '', close: '' }, notes: 'Call for hours',
};
const same = (h: string, n: number) => Array<string>(n).fill(h);

type Fix = Partial<Clinic> & { hours?: HoursSchedule };
const FIXES: Record<string, Fix> = {
  'il-chi-communityhealth': {
    hours: week(['08:30-19:30', '08:30-17:30', '08:30-19:30', '08:30-17:30', '08:30-16:00', '08:30-13:00', ''], 'By appointment only. Thursday has an afternoon break, 2:30 to 4:00.'),
    feeSummary: 'Free care for eligible uninsured patients. Call to check eligibility.',
  },
  'il-chi-erie-west-town': { hours: week(['08:30-17:30', '08:30-17:30', '10:00-19:00', '08:30-17:30', '08:30-17:30', '', '']) },
  'il-chi-howard-brown-sheridan': { hours: week(['09:00-19:00', '10:00-19:00', '09:00-19:00', '09:00-19:00', '09:00-17:00', '09:00-15:00', '']) },
  'il-chi-esperanza-little-village': { hours: week(['07:15-17:30', '07:15-17:30', '07:15-17:30', '08:45-18:00', '07:15-16:30', '07:30-16:00', '']) },
  'il-chi-lawndale-christian': { hours: week(['08:30-19:00', '07:15-19:00', '07:15-17:00', '07:15-17:00', '07:15-17:00', '08:00-12:30', '']) },
  'il-chi-old-irving-park': {
    hours: week([...same('09:00-17:00', 5), '', ''], 'By appointment only. Not an urgent care.'),
    feeSummary: 'Call to check eligibility and any fee.',
  },
  'il-chi-heartland-rogers-park': {
    name: 'Tapestry 360 Health — Devon (Rogers Park)', phone: '(773) 751-7800',
    website: 'https://tap360health.org/location/tapestry-devon/', sourceUrl: 'https://tap360health.org/location/tapestry-devon/', sourceName: 'Tapestry 360 Health',
    hours: week(['08:30-20:00', '08:30-20:00', '08:30-17:00', '08:30-20:00', '08:30-17:00', '08:30-12:30', '']),
  },
  'il-chi-friend-health-hyde-park': {
    phone: '(312) 682-6110', website: 'https://friendfhc.org/locations/', sourceUrl: 'https://friendfhc.org/locations/',
    hours: week(['08:00-20:00', '08:00-17:00', '08:00-20:00', '08:00-17:00', '08:00-17:00', '08:00-12:00', '']),
  },
  'il-chi-cook-county-carelink': {
    phone: '(312) 864-0200', website: 'https://cookcountyhealth.org/carelink/', sourceUrl: 'https://cookcountyhealth.org/carelink/',
    hours: UNKNOWN, slidingScaleMaxFpl: 0,
    feeSummary: 'CareLink is a free program that helps Cook County residents cover the cost of care at Cook County Health. Income limits apply.',
  },
  'il-chi-near-north-winfield': { hours: week([...same('08:00-17:00', 5), '', '']) },
  'il-chi-pcc-austin': {
    address: '5461 W Lake St',
    website: 'https://www.pccwellness.org/locations/pcc-austin-family-health-center/',
    hours: week(['08:00-20:00', '09:00-20:00', '08:00-20:00', '08:00-20:00', '08:00-17:00', '08:00-12:00', ''], 'Opens at 9:00 on the third Wednesday of the month.'),
  },
  'il-chi-northwestern-charity': {
    phone: '(800) 423-0523', hours: UNKNOWN,
    feeSummary: 'Hospital financial assistance. The policy covers eligible patients with incomes up to 600% of the poverty level. Ask financial counseling.',
  },
  'il-evanston-erie': { hours: week(['08:30-17:30', '08:30-17:30', '10:00-19:00', '08:30-17:30', '08:30-17:30', '', ''], 'Call for dental hours.') },
  'il-aurora-vna': { hours: UNKNOWN },
  'il-joliet-will-grundy': {
    hours: week([...same('09:00-17:00', 4), '', '', ''], 'Saturday clinics twice a month, by appointment only.'),
    feeSummary: 'Free clinic. Call to check eligibility.',
  },
  'il-rockford-crusader': { hours: week(['08:00-20:00', ...same('08:00-17:00', 4), '', '']) },
  'il-peoria-heartland': { hours: week(['07:45-19:30', '07:45-19:30', '07:45-19:30', '07:45-19:00', '07:45-16:30', '', '']) },
  'il-springfield-central-counties': { hours: week(['08:00-17:00', '08:00-17:00', '10:00-19:00', '08:00-17:00', '08:00-17:00', '09:00-13:00', '']) },
  'il-champaign-promise': {
    phone: '(217) 600-7000',
    hours: week(['07:00-20:00', ...same('07:00-18:30', 4), '08:00-14:30', '']),
  },
  'il-east-st-louis-sihf': { hours: week([...same('08:00-17:00', 5), '', '']) },
};

export function applySeedChecks(clinics: Clinic[]): Clinic[] {
  return clinics.map((c) => {
    const fix = FIXES[c.id];
    // Other hand-entered listings had template hours that were never confirmed.
    if (!fix) return { ...c, hours: UNKNOWN, walkIn: false, languages: [] };
    return {
      ...c,
      walkIn: false,
      languages: [],
      docsRequired: 'Ask when you call. Usually a photo ID and proof of income.',
      slidingScaleMaxFpl: c.clinicType === 'free_clinic' ? 0 : c.slidingScaleMaxFpl,
      feeSummary: c.clinicType === 'fqhc' && !c.feeSchedule ? FQHC_FEE : c.feeSummary,
      lastVerifiedAt: CHECKED,
      ...fix,
    };
  });
}

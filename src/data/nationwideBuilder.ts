import type { Clinic, ClinicType, CostType } from '../types/healthie.ts';

export interface CompactClinicInput {
  state: string;
  name: string;
  clinicType: ClinicType;
  costType: CostType;
  address: string;
  city: string;
  zip: string;
  lat: number;
  lng: number;
  phone: string;
  website: string;
  maxFpl: number;
  feeSummary: string;
  walkIn: boolean;
  services: string[];
  languages?: string[];
  docsRequired?: string;
  satOpen?: boolean;
  sourceName?: string;
}

export function buildNationwideClinics(items: CompactClinicInput[]): Clinic[] {
  return items.map((item, idx) => {
    const slugBase = `${item.state.toLowerCase()}-${item.city}-${item.name}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 64);

    const defaultSource =
      item.clinicType === 'free_clinic'
        ? 'NAFC & State Free Clinic Association'
        : item.clinicType === 'charity_care'
          ? 'IRS 501(r) Nonprofit Hospital Policy'
          : 'HRSA Health Center Program';

    const defaultDocs =
      item.clinicType === 'charity_care'
        ? 'Photo ID, proof of state residency, and 30 days of income proof or latest 1040 for 501(r) screening'
        : item.clinicType === 'free_clinic'
          ? 'Photo ID, proof of local residency, and household income verification (uninsured patients only)'
          : 'Photo ID and 30 days of pay stubs or self-attestation; never turned away for inability to pay';

    return {
      id: `${slugBase}-${idx + 1}`,
      slug: slugBase,
      name: item.name,
      clinicType: item.clinicType,
      costType: item.costType,
      address: item.address,
      city: item.city,
      state: item.state.toUpperCase(),
      zip: item.zip,
      lat: item.lat,
      lng: item.lng,
      phone: item.phone,
      website: item.website,
      slidingScaleMaxFpl: item.maxFpl,
      feeSummary: item.feeSummary,
      acceptsUninsured: true,
      walkIn: item.walkIn,
      services: item.services,
      languages: item.languages || [],
      docsRequired: item.docsRequired || defaultDocs,
      hours: {
        mon: { open: '', close: '' },
        tue: { open: '', close: '' },
        wed: { open: '', close: '' },
        thu: { open: '', close: '' },
        fri: { open: '', close: '' },
        sat: { open: '', close: '' },
        sun: { open: '', close: '' },
        notes: 'Call for hours',
      },
      sourceName: item.sourceName || defaultSource,
      sourceUrl: item.website,
      lastVerifiedAt: '',
    };
  });
}

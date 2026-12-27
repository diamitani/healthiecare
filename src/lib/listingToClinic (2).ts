import type { Clinic } from '../types/healthie.ts';
import { serviceLabels } from './labels.ts';
// Maps an /api/v1 listing to the UI Clinic shape. Used by search results
// and by clinic detail fetch so a clicked result opens that exact clinic.
export function listingToClinic(r: any): Clinic {
  const hours = {open:'',close:''};
  return {
    id: r.id, slug: r.id, name: r.name,
    clinicType: 'fqhc', costType: 'sliding_scale',
    address: r.address, city: r.city, state: r.state, zip: r.zip,
    lat: Number.isFinite(r.lat) ? r.lat : Number.NaN,
    lng: Number.isFinite(r.lng) ? r.lng : Number.NaN, phone: r.phone, website: r.website,
    slidingScaleMaxFpl: r.sourceDirectory === 'hrsa-health-centers' ? 200 : 0,
    feeSummary: [r.siteNote, r.slidingSchedule || r.eligibility || 'Sliding scale; call to confirm fee.'].filter(Boolean).join(' '),
    feeSchedule: r.verificationStatus === 'verified-price' ? {
      scheduleYear: '', checkedDate: r.checkedDate || '', sourceUrl: r.sourceUrl || '',
      tiers: [{ service: 'Posted schedule', incomeBand: r.slidingSchedule || '', postedFeeUsd: r.startingFeeUsd }],
    } : undefined,
    acceptsUninsured: true, walkIn: false,
    services: serviceLabels((r.services || []) as string[]),
    approximateLocation: Boolean(r.approximateLocation),
    languages: [], docsRequired: 'Photo ID and proof of income if available.',
    hours: { mon:hours,tue:hours,wed:hours,thu:hours,fri:hours,
      sat:{open:'',close:'',closed:true}, sun:{open:'',close:'',closed:true}, notes:'Call for hours' },
    sourceName: r.sourceDirectory, sourceUrl: r.sourceUrl,
    sourceDirectory: r.sourceDirectory, eligibilityNote: r.eligibility,
    contactRouteExists: r.contactRouteExists,
    lastVerifiedAt: r.checkedDate || '',
  } as Clinic;
}

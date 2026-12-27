export type ClinicType = 'fqhc' | 'free_clinic' | 'charity_care';
export type CostType = 'free' | 'sliding_scale' | 'charity_care';

export interface DailyHours {
  open: string; // "08:30" (24h) or ""
  close: string; // "17:00" (24h) or ""
  closed?: boolean;
}

export interface HoursSchedule {
  mon: DailyHours;
  tue: DailyHours;
  wed: DailyHours;
  thu: DailyHours;
  fri: DailyHours;
  sat: DailyHours;
  sun: DailyHours;
  notes?: string;
}

export interface SlidingFeeTier {
  service: string;
  incomeBand: string;
  postedFeeUsd: number | null;
  notes?: string;
}

export interface SlidingFeeSchedule {
  scheduleYear: string;
  checkedDate: string;
  sourceUrl: string;
  tiers: SlidingFeeTier[];
}

export interface Clinic {
  id: string;
  slug: string;
  name: string;
  clinicType: ClinicType;
  costType: CostType;
  address: string;
  neighborhood?: string;
  city: string;
  state: string;
  zip: string;
  lat: number;
  lng: number;
  phone: string;
  website: string;
  slidingScaleMaxFpl: number;
  feeSummary: string;
  feeSchedule?: SlidingFeeSchedule;
  acceptsUninsured: boolean;
  walkIn: boolean;
  services: string[];
  languages: string[];
  docsRequired: string;
  hours: HoursSchedule;
  sourceName: string;
  sourceUrl?: string;
  /** Directory source key, e.g. hrsa-health-centers, ryan-white, title-x */
  sourceDirectory?: string;
  eligibilityNote?: string;
  contactRouteExists?: boolean;
  lastVerifiedAt: string;
  distanceMiles?: number;
  approximateLocation?: boolean;
}

export interface RankedClinic extends Clinic {
  matchScore: number;
  matchReasons: string[];
}

export interface InsuranceProgram {
  id: string;
  slug: string;
  name: string;
  programType: 'medicaid' | 'aca_csr' | 'chip' | 'local_coverage';
  state: string; // 'ALL' or 2-letter code
  medicaidExpansionRequired: boolean;
  minFpl: number;
  maxFpl: number;
  costSummary: string;
  docsRequired: string;
  applyUrl: string;
  lastVerifiedAt: string;
  matchReason?: string;
}

export interface ClinicReport {
  id: string;
  clinicId?: string;
  clinicName: string;
  reportKind: 'outdated_info' | 'claim_clinic' | 'new_submission';
  issueType: string;
  details: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  website?: string;
  submitterEmail?: string;
  status: 'pending' | 'reviewed' | 'resolved';
  createdAt: string;
}

export interface StateSeedStatus {
  code: string;
  name: string;
  status: 'seeded' | 'pending';
  clinicsCount: number;
  sourceEngine: string;
  citations: Array<{ title?: string; url: string }>;
  lastSeededAt?: string;
}

export interface MatchRequestPayload {
  documentText?: string;
  fileDataBase64?: string;
  fileMimeType?: string;
  fileName?: string;
  annualIncomeUsd: number;
  householdSize: number;
  state: string;
  zip: string;
  hasMedicalBill: boolean;
  hasChildren: boolean;
}

export interface MatchResponse {
  privacy: {
    redactionsApplied: number;
    redactedPreview: string;
    documentStored: boolean;
  };
  profile: {
    documentType: string;
    annualIncomeUsd: number;
    householdSize: number;
    fplPercent: number;
    state: string;
    zip: string;
    hasMedicalBill: boolean;
    hasChildren: boolean;
    medicaidExpansionState: boolean;
    extractedHighlights: string[];
  };
  warnings: string[];
  clinics: RankedClinic[];
  insurancePrograms: InsuranceProgram[];
  actionPlan: {
    agentSummary: string;
    actionSteps: string[];
    checklist: string[];
    billReliefScript?: string;
  };
}

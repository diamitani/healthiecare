export interface HospitalCharitySystem {
  id: string;
  name: string;
  systemType: 'University Medical Center' | 'Public Safety-Net System' | 'Nonprofit Hospital System';
  city: string;
  state: string;
  region: 'Chicago & Illinois' | 'Midwest' | 'Northeast' | 'South' | 'West';
  fullForgivenessFpl: number;
  partialDiscountMaxFpl: number;
  summary: string;
  applicationWindow: string;
  docsNeeded: string;
  phone: string;
  policyUrl: string;
  verifiedAt: string;
}

export const CHARITY_CARE_STEPS = [
  {
    number: '01',
    title: 'Pause payment and ask for an itemized bill',
    detail:
      'Never put a hospital bill on a credit card before checking financial assistance. Under IRS Section 501(r), every nonprofit and university hospital must offer written Financial Assistance Policies (charity care) and pause extraordinary collection actions while your application is reviewed.',
  },
  {
    number: '02',
    title: 'Check your household % of the Federal Poverty Level',
    detail:
      'Most nonprofit and university hospitals forgive 100% of medically necessary ER and inpatient charges if your household earns at or below 200%–300% FPL (roughly $31,300–$46,950 for an individual, or $64,300–$96,450 for a family of four), with sliding discounts up to 400%–600% FPL.',
  },
  {
    number: '03',
    title: 'Gather simple proof of income and residency',
    detail:
      'Typically you only need 1–2 recent pay stubs or your latest 1040 tax return (or a signed zero-income letter if unemployed), a photo ID or utility bill showing your address, and the hospital billing statement with account number.',
  },
  {
    number: '04',
    title: 'Submit within 240 days — even if a bill went to collections',
    detail:
      'Federal 501(r) rules give patients at least 240 days from the first post-discharge billing statement to apply. Even if you have insurance with a high deductible, many university systems still waive remaining copays and coinsurance under charity care.',
  },
];

export const CHARITY_CARE_CALL_SCRIPT =
  'Hello, I am calling about account number [Account #]. Before setting up any payment plan, I would like to request an itemized statement and a Financial Assistance (Charity Care) application under your 501(r) policy, and please place a temporary hold on billing or collections while my application is being reviewed.';

export const HOSPITAL_CHARITY_SYSTEMS: HospitalCharitySystem[] = [
  {
    id: 'il-cook-county-stroger',
    name: 'Cook County Health — Stroger Hospital & CareLink',
    systemType: 'Public Safety-Net System',
    city: 'Chicago',
    state: 'IL',
    region: 'Chicago & Illinois',
    fullForgivenessFpl: 200,
    partialDiscountMaxFpl: 600,
    summary:
      '100% free hospital, ER, and outpatient care <=200% FPL via CareLink; Illinois Hospital Uninsured Patient Discount Act relief up to 600% FPL.',
    applicationWindow: 'Up to 240 days after first bill (or same-day financial counseling)',
    docsNeeded: 'Cook County address proof, photo ID, and 30 days of income (or signed attestation)',
    phone: '(312) 864-6000',
    policyUrl: 'https://cookcountyhealth.org/patients-visitors/financial-assistance/',
    verifiedAt: '2026-12-16',
  },
  {
    id: 'il-ui-health',
    name: 'UI Health — University of Illinois Hospital & Clinics',
    systemType: 'University Medical Center',
    city: 'Chicago',
    state: 'IL',
    region: 'Chicago & Illinois',
    fullForgivenessFpl: 250,
    partialDiscountMaxFpl: 600,
    summary:
      'Public academic medical center offering 100% charity care write-offs up to 250% FPL and steep Illinois statutory discounts up to 600% FPL for uninsured Illinois residents.',
    applicationWindow: '240 days from first billing statement',
    docsNeeded: 'Photo ID, proof of Illinois residency, and recent pay stubs or 1040 return',
    phone: '(866) 600-2273',
    policyUrl: 'https://hospital.uillinois.edu/patients-and-visitors/billing-and-financial-assistance',
    verifiedAt: '2026-12-14',
  },
  {
    id: 'il-uchicago-medicine',
    name: 'UChicago Medicine (University of Chicago Medical Center)',
    systemType: 'University Medical Center',
    city: 'Chicago',
    state: 'IL',
    region: 'Chicago & Illinois',
    fullForgivenessFpl: 200,
    partialDiscountMaxFpl: 600,
    summary:
      '100% forgiveness for eligible patients <=200% FPL (including high-deductible insured balances when eligible) plus tiered discounts up to 600% FPL.',
    applicationWindow: '240 days from initial statement',
    docsNeeded: 'Financial assistance form, 2 pay stubs or latest tax return, proof of IL address',
    phone: '(844) 843-3594',
    policyUrl: 'https://www.uchicagomedicine.org/patients-visitors/patient-information/billing/financial-assistance',
    verifiedAt: '2026-12-14',
  },
  {
    id: 'il-northwestern-medicine',
    name: 'Northwestern Medicine (Northwestern Memorial & Regional Hospitals)',
    systemType: 'University Medical Center',
    city: 'Chicago',
    state: 'IL',
    region: 'Chicago & Illinois',
    fullForgivenessFpl: 200,
    partialDiscountMaxFpl: 600,
    summary:
      '100% free medically necessary care <=200% FPL; graduated discounts 201%–600% FPL across Northwestern Memorial, Lake Forest, Central DuPage, and regional campuses.',
    applicationWindow: '240 days from first billing notice',
    docsNeeded: 'Latest 1040 or 30-day pay stubs, proof of Illinois residency, billing statement',
    phone: '(800) 423-0523',
    policyUrl: 'https://www.nm.org/patients-and-visitors/billing-and-insurance/financial-assistance',
    verifiedAt: '2026-12-14',
  },
  {
    id: 'il-rush-university',
    name: 'Rush University Medical Center',
    systemType: 'University Medical Center',
    city: 'Chicago',
    state: 'IL',
    region: 'Chicago & Illinois',
    fullForgivenessFpl: 300,
    partialDiscountMaxFpl: 600,
    summary:
      'Generous academic hospital policy providing 100% charity care up to 300% FPL for eligible patients and sliding discounts up to 600% FPL.',
    applicationWindow: '240 days from first post-discharge statement',
    docsNeeded: 'Financial assistance application, income proof or zero-income affidavit, Illinois ID',
    phone: '(312) 942-5693',
    policyUrl: 'https://www.rush.edu/patients-visitors/billing-and-insurance/financial-assistance',
    verifiedAt: '2026-12-12',
  },
  {
    id: 'il-advocate-aurora',
    name: 'Advocate Health Care (Illinois Masonic, Christ, Lutheran General)',
    systemType: 'Nonprofit Hospital System',
    city: 'Chicago & Suburbs',
    state: 'IL',
    region: 'Chicago & Illinois',
    fullForgivenessFpl: 300,
    partialDiscountMaxFpl: 600,
    summary:
      '100% charity care up to 300% FPL for uninsured Illinois patients and capped out-of-pocket catastrophic relief up to 600% FPL.',
    applicationWindow: '240 days from first billing statement',
    docsNeeded: 'Completed application, 30 days of household income, proof of address',
    phone: '(800) 564-2050',
    policyUrl: 'https://www.advocatehealth.com/about-us/financial-assistance-for-patients/',
    verifiedAt: '2026-12-11',
  },
  {
    id: 'il-osf-carle',
    name: 'OSF HealthCare & Carle Health (Peoria, Rockford, Champaign-Urbana)',
    systemType: 'Nonprofit Hospital System',
    city: 'Peoria / Urbana',
    state: 'IL',
    region: 'Chicago & Illinois',
    fullForgivenessFpl: 200,
    partialDiscountMaxFpl: 600,
    summary:
      'Downstate and central Illinois nonprofit systems providing 100% write-offs <=200% FPL and Illinois uninsured discounts up to 600% FPL.',
    applicationWindow: '240 days from billing statement',
    docsNeeded: 'Recent pay stubs or tax summary, residency verification, billing statement',
    phone: '(800) 421-5700',
    policyUrl: 'https://www.osfhealthcare.org/billing/financial-assistance/',
    verifiedAt: '2026-12-10',
  },
  {
    id: 'mn-mayo-clinic',
    name: 'Mayo Clinic Health System',
    systemType: 'University Medical Center',
    city: 'Rochester',
    state: 'MN',
    region: 'Midwest',
    fullForgivenessFpl: 200,
    partialDiscountMaxFpl: 400,
    summary:
      '100% charity care <=200% FPL and sliding discounts 201%–400% FPL across Minnesota, Wisconsin, Arizona, and Florida campuses.',
    applicationWindow: '240 days from initial statement',
    docsNeeded: 'Financial assistance form, latest federal tax return, recent pay stubs',
    phone: '(844) 217-9591',
    policyUrl: 'https://www.mayoclinic.org/patient-visitor-guide/billing-insurance/financial-assistance',
    verifiedAt: '2026-12-08',
  },
  {
    id: 'oh-cleveland-clinic',
    name: 'Cleveland Clinic',
    systemType: 'University Medical Center',
    city: 'Cleveland',
    state: 'OH',
    region: 'Midwest',
    fullForgivenessFpl: 250,
    partialDiscountMaxFpl: 400,
    summary:
      '100% free medically necessary care up to 250% FPL with graduated sliding discounts up to 400% FPL for eligible patients.',
    applicationWindow: '240 days after first post-discharge bill',
    docsNeeded: 'Income verification, household size declaration, photo ID',
    phone: '(866) 621-6385',
    policyUrl: 'https://my.clevelandclinic.org/patients/billing-finance/financial-assistance',
    verifiedAt: '2026-12-08',
  },
  {
    id: 'md-johns-hopkins',
    name: 'Johns Hopkins Medicine',
    systemType: 'University Medical Center',
    city: 'Baltimore',
    state: 'MD',
    region: 'Northeast',
    fullForgivenessFpl: 200,
    partialDiscountMaxFpl: 400,
    summary:
      '100% free medically necessary hospital care <=200% FPL (and Maryland statutory protections up to 300%–500% FPL for medical hardship).',
    applicationWindow: '240 days from first billing notice',
    docsNeeded: 'Uniform Maryland Financial Assistance Application and recent income documentation',
    phone: '(410) 933-1200',
    policyUrl: 'https://www.hopkinsmedicine.org/patient-care/patients-visitors/billing-insurance/financial-assistance',
    verifiedAt: '2026-12-09',
  },
  {
    id: 'ma-mass-general-brigham',
    name: 'Mass General Brigham (Harvard Teaching Hospitals)',
    systemType: 'University Medical Center',
    city: 'Boston',
    state: 'MA',
    region: 'Northeast',
    fullForgivenessFpl: 300,
    partialDiscountMaxFpl: 400,
    summary:
      '100% financial assistance <=300% FPL paired with Massachusetts Health Safety Net enrollment support.',
    applicationWindow: '240 days from initial statement',
    docsNeeded: 'Proof of Massachusetts residency and current household income',
    phone: '(617) 726-3884',
    policyUrl: 'https://www.massgeneralbrigham.org/en/patient-care/patient-visitor-information/financial-assistance',
    verifiedAt: '2026-12-09',
  },
  {
    id: 'ny-nyu-mount-sinai',
    name: 'NYU Langone Health & Mount Sinai Health System',
    systemType: 'University Medical Center',
    city: 'New York',
    state: 'NY',
    region: 'Northeast',
    fullForgivenessFpl: 200,
    partialDiscountMaxFpl: 400,
    summary:
      'New York Hospital Financial Assistance Law guarantees 100% free or nominal-fee care <=200% FPL and capped discounts up to 400% FPL regardless of immigration status.',
    applicationWindow: 'Up to 240 days (and no collections while pending)',
    docsNeeded: 'Simple proof of income (no asset test required under NY law) and NY address',
    phone: '(212) 263-1481',
    policyUrl: 'https://nyulangone.org/patient-family-support/billing-insurance/financial-assistance',
    verifiedAt: '2026-12-10',
  },
  {
    id: 'ca-uc-health',
    name: 'UC Health (UCSF, UCLA, UC San Diego, UC Davis, UCI)',
    systemType: 'University Medical Center',
    city: 'Statewide',
    state: 'CA',
    region: 'West',
    fullForgivenessFpl: 400,
    partialDiscountMaxFpl: 400,
    summary:
      'California AB 1020 & UC Health policy provides 100% charity care for eligible patients up to 400% FPL across all University of California medical centers.',
    applicationWindow: 'At least 240 days from initial statement',
    docsNeeded: 'Recent pay stubs or federal tax return and California billing statement',
    phone: '(866) 433-4035',
    policyUrl: 'https://www.ucsfhealth.org/billing-and-insurance/financial-assistance',
    verifiedAt: '2026-12-10',
  },
  {
    id: 'ga-emory-grady',
    name: 'Emory Healthcare & Grady Health System',
    systemType: 'University Medical Center',
    city: 'Atlanta',
    state: 'GA',
    region: 'South',
    fullForgivenessFpl: 225,
    partialDiscountMaxFpl: 400,
    summary:
      'Emory offers 100% charity care up to 225% FPL with sliding discounts to 400% FPL; Grady provides public safety-net financial assistance for Fulton & DeKalb residents.',
    applicationWindow: '240 days from first post-discharge statement',
    docsNeeded: 'Photo ID, proof of Georgia residency, and 30 days of income proof',
    phone: '(404) 686-7958',
    policyUrl: 'https://www.emoryhealthcare.org/patients-visitors/insurance-and-billing/financial-assistance',
    verifiedAt: '2026-12-08',
  },
  {
    id: 'tx-ut-southwestern-parkland',
    name: 'UT Southwestern Medical Center & Parkland Health',
    systemType: 'University Medical Center',
    city: 'Dallas',
    state: 'TX',
    region: 'South',
    fullForgivenessFpl: 200,
    partialDiscountMaxFpl: 400,
    summary:
      '100% charity care <=200% FPL at UT Southwestern; Parkland Financial Assistance provides full county coverage for Dallas County residents <=250% FPL.',
    applicationWindow: '240 days from first billing notice',
    docsNeeded: 'Proof of Texas/county residency, ID, and 30 days of household income',
    phone: '(214) 645-0600',
    policyUrl: 'https://utswmed.org/patients-visitors/billing-and-insurance/financial-assistance/',
    verifiedAt: '2026-12-08',
  },
];

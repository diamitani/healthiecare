import { US_STATES_AZ, type UsStateMeta } from './usStates.ts';

export interface StateAccessGuide extends UsStateMeta {
  medicaidPortalName: string;
  medicaidPortalUrl: string;
  exchangeName: string;
  exchangeUrl: string;
  charityCareNote: string;
  primaryCareAssocUrl: string;
  highlightCities: string[];
}

const CUSTOM_STATE_DETAILS: Record<
  string,
  Partial<Omit<StateAccessGuide, keyof UsStateMeta>>
> = {
  IL: {
    medicaidPortalName: 'Illinois ABE (Application for Benefits Eligibility)',
    medicaidPortalUrl: 'https://abe.illinois.gov',
    exchangeName: 'Get Covered Illinois',
    exchangeUrl: 'https://getcovered.illinois.gov',
    charityCareNote:
      'Strong state protection: The Illinois Hospital Uninsured Patient Discount Act requires nonprofit hospitals to discount bills up to 600% FPL (and 100% free <=200%–300% FPL at most Chicago academic centers).',
    primaryCareAssocUrl: 'https://www.iphca.org',
    highlightCities: ['Chicago', 'Evanston', 'Aurora', 'Joliet', 'Rockford', 'Peoria', 'Springfield', 'Champaign'],
  },
  CA: {
    medicaidPortalName: 'Medi-Cal (BenefitsCal)',
    medicaidPortalUrl: 'https://benefitscal.com',
    exchangeName: 'Covered California',
    exchangeUrl: 'https://www.coveredca.com',
    charityCareNote:
      'California AB 1020 requires nonprofit hospitals to provide charity care and discounted payment policies up to 400% FPL.',
    primaryCareAssocUrl: 'https://www.cpca.org',
    highlightCities: ['Los Angeles', 'San Francisco', 'San Diego', 'Sacramento', 'Oakland'],
  },
  NY: {
    medicaidPortalName: 'NY State of Health Medicaid & Essential Plan',
    medicaidPortalUrl: 'https://nystateofhealth.ny.gov',
    exchangeName: 'NY State of Health (Essential Plan up to 250% FPL)',
    exchangeUrl: 'https://nystateofhealth.ny.gov',
    charityCareNote:
      'NY Hospital Financial Assistance Law mandates sliding-scale discounts up to 400% FPL with no asset test.',
    primaryCareAssocUrl: 'https://www.chcanys.org',
    highlightCities: ['New York City', 'Buffalo', 'Rochester', 'Syracuse', 'Albany'],
  },
  TX: {
    medicaidPortalName: 'Your Texas Benefits',
    medicaidPortalUrl: 'https://www.yourtexasbenefits.com',
    exchangeName: 'HealthCare.gov (Federal Marketplace)',
    exchangeUrl: 'https://www.healthcare.gov',
    charityCareNote:
      'Non-expansion state: Adults <100% FPL should prioritize HRSA FQHCs, county hospital district cards (Parkland, Harris Health, Central Health MAP), and 501(r) charity care.',
    primaryCareAssocUrl: 'https://www.tachc.org',
    highlightCities: ['Houston', 'Dallas', 'Austin', 'San Antonio', 'El Paso'],
  },
  FL: {
    medicaidPortalName: 'MyACCESS Florida',
    medicaidPortalUrl: 'https://myaccess.myflfamilies.com',
    exchangeName: 'HealthCare.gov (Federal Marketplace)',
    exchangeUrl: 'https://www.healthcare.gov',
    charityCareNote:
      'Non-expansion state: Uninsured adults <100% FPL should use Florida Association of Free & Charitable Clinics and HRSA FQHCs alongside 501(r) hospital assistance.',
    primaryCareAssocUrl: 'https://www.fachc.org',
    highlightCities: ['Miami', 'Orlando', 'Tampa', 'Jacksonville'],
  },
  GA: {
    medicaidPortalName: 'Georgia Gateway',
    medicaidPortalUrl: 'https://gateway.ga.gov',
    exchangeName: 'Georgia Access',
    exchangeUrl: 'https://georgiaaccess.gov',
    charityCareNote:
      'Non-expansion state: Prioritize Georgia Charitable Care Network free clinics, HRSA FQHCs, and Emory/Grady 501(r) hospital assistance.',
    primaryCareAssocUrl: 'https://www.georgiaphca.org',
    highlightCities: ['Atlanta', 'Savannah', 'Augusta', 'Macon'],
  },
  MA: {
    medicaidPortalName: 'MassHealth & Health Safety Net',
    medicaidPortalUrl: 'https://www.mahealthconnector.org',
    exchangeName: 'Massachusetts Health Connector',
    exchangeUrl: 'https://www.mahealthconnector.org',
    charityCareNote:
      'Massachusetts Health Safety Net covers hospital and community health center care for uninsured residents up to 300% FPL.',
    primaryCareAssocUrl: 'https://www.massleague.org',
    highlightCities: ['Boston', 'Worcester', 'Springfield', 'Cambridge'],
  },
  WA: {
    medicaidPortalName: 'Washington Apple Health',
    medicaidPortalUrl: 'https://www.wahealthplanfinder.org',
    exchangeName: 'Washington Healthplanfinder',
    exchangeUrl: 'https://www.wahealthplanfinder.org',
    charityCareNote:
      'Washington state law mandates 100% free hospital charity care up to 300% FPL at large hospital systems and discounts up to 400% FPL.',
    primaryCareAssocUrl: 'https://www.wacmhc.org',
    highlightCities: ['Seattle', 'Tacoma', 'Spokane', 'Vancouver'],
  },
};

export const STATE_ACCESS_GUIDES: StateAccessGuide[] = US_STATES_AZ.map((st) => {
  const custom = CUSTOM_STATE_DETAILS[st.code] || {};
  return {
    ...st,
    medicaidPortalName:
      custom.medicaidPortalName ||
      (st.medicaidExpanded
        ? `${st.name} Medicaid (Expanded Adult Coverage up to 138% FPL)`
        : `${st.name} Medicaid (Children, Pregnant Adults & Seniors)`),
    medicaidPortalUrl:
      custom.medicaidPortalUrl || 'https://www.healthcare.gov/medicaid-chip/',
    exchangeName: custom.exchangeName || 'HealthCare.gov Marketplace',
    exchangeUrl: custom.exchangeUrl || 'https://www.healthcare.gov',
    charityCareNote:
      custom.charityCareNote ||
      (st.medicaidExpanded
        ? `Every nonprofit hospital in ${st.name} must publish an IRS 501(r) Financial Assistance Policy (typically 100% free <=200% FPL, sliding discounts to 300%–400% FPL), paired with HRSA sliding-scale FQHCs.`
        : `${st.name} has not expanded adult Medicaid. Households under 100% FPL should prioritize HRSA FQHCs ($0–$25 visits), NAFC free clinics, and nonprofit hospital 501(r) charity care.`),
    primaryCareAssocUrl:
      custom.primaryCareAssocUrl ||
      `https://findahealthcenter.hrsa.gov/?zip=${encodeURIComponent(st.majorCity + ', ' + st.code)}`,
    highlightCities: custom.highlightCities || [st.majorCity],
  };
});

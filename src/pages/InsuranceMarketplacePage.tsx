import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Phone,
  Search,
} from 'lucide-react';
import {
  INSURANCE_MARKETPLACE_LISTINGS,
  type MarketplaceCategory,
} from '../data/insuranceMarketplace.ts';
import { calculateFplPercent } from '../lib/eligibility.ts';

interface InsuranceMarketplacePageProps {
  onOpenClinics: () => void;
  onOpenCharityCare: () => void;
}

const CATEGORY_TABS: Array<{ key: 'all' | MarketplaceCategory; label: string }> = [
  { key: 'all', label: 'All Affordable Plans' },
  { key: 'medicaid', label: 'Medicaid ($0)' },
  { key: 'aca_csr', label: 'ACA Silver CSR' },
  { key: 'chip', label: 'CHIP / Kids' },
  { key: 'safety_net', label: 'County Safety-Net' },
  { key: 'rx_discount', label: 'Low-Cost Rx' },
];

const CATEGORY_LABELS: Record<MarketplaceCategory, string> = {
  medicaid: 'Public Medicaid',
  aca_csr: 'ACA Marketplace',
  chip: 'Children & Family (CHIP)',
  safety_net: 'Municipal Safety-Net',
  rx_discount: 'Wholesale Prescription',
};

export default function InsuranceMarketplacePage({
  onOpenClinics,
  onOpenCharityCare,
}: InsuranceMarketplacePageProps) {
  const [annualIncome, setAnnualIncome] = useState('28000');
  const [householdSize, setHouseholdSize] = useState('2');
  const [regionFilter, setRegionFilter] = useState<'ALL' | 'IL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MarketplaceCategory>('all');
  const [query, setQuery] = useState('');
  const [onlyEligible, setOnlyEligible] = useState(false);

  const fplPercent = useMemo(
    () => calculateFplPercent(Number(annualIncome) || 0, Number(householdSize) || 1),
    [annualIncome, householdSize]
  );

  const filteredPlans = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INSURANCE_MARKETPLACE_LISTINGS.filter((plan) => {
      if (regionFilter === 'IL' && !plan.states.includes('IL') && !plan.states.includes('ALL')) {
        return false;
      }
      if (categoryFilter !== 'all' && plan.category !== categoryFilter) {
        return false;
      }
      if (onlyEligible && (fplPercent < plan.minFpl || fplPercent > plan.maxFpl)) {
        return false;
      }
      if (q) {
        const hay =
          `${plan.name} ${plan.provider} ${plan.regionScope} ${plan.whoQualifies} ${plan.keyBenefits.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const aMatch = fplPercent >= a.minFpl && fplPercent <= a.maxFpl ? 1 : 0;
      const bMatch = fplPercent >= b.minFpl && fplPercent <= b.maxFpl ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [regionFilter, categoryFilter, onlyEligible, fplPercent, query]);

  const matchingCount = useMemo(
    () =>
      INSURANCE_MARKETPLACE_LISTINGS.filter(
        (p) => fplPercent >= p.minFpl && fplPercent <= p.maxFpl
      ).length,
    [fplPercent]
  );

  return (
    <div className="bg-[#F5F1E7] py-12 lg:py-16">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Page Header */}
        <div className="max-w-3xl border-b border-[#E2DACB] pb-10">
          <p className="text-xs font-medium text-[#01696f]">
            Affordable Coverage &amp; Public Marketplace Directory
          </p>
          <h1 className="mt-2 font-editorial text-4xl font-medium leading-[1.06] text-[#1B2420] sm:text-5xl">
            Low-Cost Insurance Marketplace
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#52605A]">
            Compare $0 Medicaid coverage, heavily discounted ACA Silver Cost-Sharing Reduction plans, CHIP &amp; Illinois All Kids, local county safety-net cards, and wholesale prescription programs—all in plain language with official enrollment links.
          </p>
        </div>

        {/* Deterministic Household FPL Estimator Strip */}
        <section className="border-b border-[#E2DACB] py-10">
          <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div>
                <p className="text-xs font-medium text-[#01696f]">
                  Instant Eligibility Estimator · Private &amp; In-Browser
                </p>
                <h2 className="mt-1 font-editorial text-2xl font-medium text-[#1B2420]">
                  See which affordable plans match your household income
                </h2>
                <p className="mt-1 text-xs text-[#52605A]">
                  Numbers stay strictly in your browser and automatically highlight matching plans below.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:w-[540px]">
                <label className="block">
                  <span className="text-xs font-medium text-[#52605A]">Annual Household Income ($)</span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={annualIncome}
                    onChange={(e) => setAnnualIncome(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/70 px-3 font-mono text-sm tabular-nums text-[#1B2420] focus:border-[#01696f] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#52605A]">Household Size</span>
                  <select
                    value={householdSize}
                    onChange={(e) => setHouseholdSize(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/70 px-3 font-mono text-sm tabular-nums text-[#1B2420] focus:border-[#01696f] focus:outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'person' : 'people'}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-col justify-center rounded-lg border border-[#E2DACB] bg-[#E7F2F2]/60 px-3.5 py-2">
                  <span className="text-[11px] font-medium text-[#01696f]">Estimated FPL</span>
                  <span className="font-mono text-xl font-semibold tabular-nums text-[#1B2420]">
                    {fplPercent}% FPL
                  </span>
                  <span className="text-[11px] text-[#52605A]">
                    {matchingCount} matching programs
                  </span>
                </div>
              </div>
            </div>

            {fplPercent >= 100 && fplPercent <= 200 && (
              <p className="mt-4 border-t border-[#E2DACB] pt-3.5 text-xs leading-relaxed text-[#01696f]">
                <strong>Important ACA tip:</strong> Between 100% and 200% FPL, always compare <strong>Silver</strong> plans on HealthCare.gov or your state exchange. Only Silver plans unlock federal Cost-Sharing Reductions (CSR) that slash deductibles from thousands of dollars down to $0–$1,200.
              </p>
            )}
          </div>
        </section>

        {/* Marketplace Filter Bar */}
        <section className="py-10">
          <div className="space-y-4 rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-6">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52605A]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search Medicaid, Silver 94%, All Kids, CareLink, prescriptions..."
                  aria-label="Search insurance marketplace listings"
                  className="min-h-[42px] w-full rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/70 pl-10 pr-3 text-sm text-[#1B2420] focus:border-[#01696f] focus:outline-none"
                />
              </div>

              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value as 'ALL' | 'IL')}
                aria-label="Filter by region"
                className="min-h-[42px] rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/70 px-3 text-sm text-[#1B2420] md:col-span-3"
              >
                <option value="ALL">All US &amp; State Programs</option>
                <option value="IL">Chicago &amp; Illinois Eligible</option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyEligible((v) => !v)}
                className={`min-h-[42px] rounded-lg border px-3.5 text-xs font-medium transition-colors md:col-span-3 ${
                  onlyEligible
                    ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                    : 'border-[#E2DACB] bg-[#F5F1E7]/70 text-[#1B2420] hover:border-[#01696f]'
                }`}
              >
                {onlyEligible ? `Showing ${fplPercent}% FPL Matches` : `Filter to My ${fplPercent}% FPL`}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCategoryFilter(tab.key)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    categoryFilter === tab.key
                      ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                      : 'border-[#E2DACB] bg-[#F5F1E7]/60 text-[#52605A] hover:text-[#1B2420]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between text-xs text-[#52605A]">
            <span>
              Showing <strong className="font-mono tabular-nums text-[#1B2420]">{filteredPlans.length}</strong>{' '}
              low-cost coverage listing{filteredPlans.length === 1 ? '' : 's'}
            </span>
            {(query || categoryFilter !== 'all' || onlyEligible || regionFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategoryFilter('all');
                  setOnlyEligible(false);
                  setRegionFilter('ALL');
                }}
                className="text-[#01696f] underline underline-offset-4"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Marketplace Listings Grid */}
          {filteredPlans.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-10 text-center">
              <h3 className="font-editorial text-3xl font-medium text-[#1B2420]">
                No plans match this exact filter combination
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#52605A]">
                Clear the income filter or view all categories to see universal wholesale prescription and sliding-scale options.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOnlyEligible(false);
                  setCategoryFilter('all');
                  setQuery('');
                }}
                className="mt-5 rounded-lg bg-[#01696f] px-4 py-2 text-xs font-medium text-[#FDFBF6] hover:bg-[#015156]"
              >
                Show All Marketplace Listings
              </button>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {filteredPlans.map((plan) => {
                const isMatch = fplPercent >= plan.minFpl && fplPercent <= plan.maxFpl;

                return (
                  <article
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-xl border bg-[#FDFBF6] p-6 ${
                      isMatch ? 'border-[#01696f]/70' : 'border-[#E2DACB]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605A]">
                        <div>
                          <span className="font-medium text-[#01696f]">
                            {CATEGORY_LABELS[plan.category]}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{plan.regionScope}</span>
                        </div>
                        {isMatch && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#01696f]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Matches {fplPercent}% FPL
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 font-editorial text-2xl font-medium leading-snug text-[#1B2420]">
                        {plan.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#52605A]">{plan.provider}</p>

                      {/* Pricing & Deductible Ledger */}
                      <div className="mt-4 grid grid-cols-1 gap-3 border-y border-[#E2DACB]/80 py-3.5 sm:grid-cols-2">
                        <div>
                          <div className="text-[11px] font-medium text-[#52605A]">Estimated Monthly Cost</div>
                          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#01696f]">
                            {plan.monthlyCostLabel}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-[#52605A]">Deductible &amp; Copays</div>
                          <div className="mt-0.5 text-sm font-medium text-[#1B2420]">
                            {plan.deductibleLabel}
                          </div>
                        </div>
                      </div>

                      <dl className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#52605A]">
                        <div>
                          <dt className="inline font-semibold text-[#1B2420]">Who qualifies: </dt>
                          <dd className="inline">{plan.whoQualifies}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-[#1B2420]">Key benefits: </dt>
                          <dd className="inline">{plan.keyBenefits.join(' · ')}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-[#1B2420]">Enrollment window: </dt>
                          <dd className="inline">{plan.enrollmentWindow}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-[#1B2420]">What to have ready: </dt>
                          <dd className="inline">{plan.docsNeeded}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DACB]/80 pt-4">
                      <a
                        href={`tel:${plan.phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums text-[#1B2420] hover:text-[#01696f]"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#01696f]" />
                        {plan.phone}
                      </a>

                      <a
                        href={plan.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#01696f] px-4 py-2 text-xs font-medium text-[#FDFBF6] transition-colors hover:bg-[#015156]"
                      >
                        Official Enrollment Portal
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Cross-Page Bridge */}
          <div className="mt-14 grid grid-cols-1 gap-6 border-t border-[#E2DACB] pt-10 md:grid-cols-2">
            <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
              <p className="text-xs font-medium text-[#01696f]">Need care before coverage starts?</p>
              <h3 className="mt-1.5 font-editorial text-2xl font-medium text-[#1B2420]">
                Visit a verified free or sliding-scale clinic today
              </h3>
              <p className="mt-2 text-sm text-[#52605A]">
                FQHCs and community clinics treat uninsured patients right away and have certified navigators on staff who can enroll you in Medicaid or ACA plans during your visit.
              </p>
              <button
                type="button"
                onClick={onOpenClinics}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#01696f] hover:underline"
              >
                Open Clinic Finder &amp; Map <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
              <p className="text-xs font-medium text-[#01696f]">Already have a hospital bill?</p>
              <h3 className="mt-1.5 font-editorial text-2xl font-medium text-[#1B2420]">
                Check 501(r) Hospital Charity Care eligibility
              </h3>
              <p className="mt-2 text-sm text-[#52605A]">
                Even if you were uninsured during an ER visit or hospital stay, federal and state charity care laws allow retroactive bill forgiveness up to 240 days after billing.
              </p>
              <button
                type="button"
                onClick={onOpenCharityCare}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#01696f] hover:underline"
              >
                View Hospital Charity Care Guide <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

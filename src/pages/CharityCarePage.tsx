import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Phone, Search } from 'lucide-react';
import {
  CHARITY_CARE_CALL_SCRIPT,
  CHARITY_CARE_STEPS,
  HOSPITAL_CHARITY_SYSTEMS,
} from '../data/charityCareSystems.ts';
import { calculateFplPercent } from '../lib/eligibility.ts';

export default function CharityCarePage() {
  const [income, setIncome] = useState('32000');
  const [household, setHousehold] = useState('2');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const fplPercent = useMemo(
    () => calculateFplPercent(Number(income) || 0, Number(household) || 1),
    [income, household]
  );

  const filteredSystems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HOSPITAL_CHARITY_SYSTEMS.filter((sys) => {
      if (regionFilter !== 'ALL' && sys.region !== regionFilter) return false;
      if (q) {
        const hay = `${sys.name} ${sys.city} ${sys.state} ${sys.systemType} ${sys.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [regionFilter, query]);

  async function handleCopyScript() {
    try {
      await navigator.clipboard.writeText(CHARITY_CARE_CALL_SCRIPT);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="bg-[#F5F1E7] py-12 lg:py-16">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Hero Header */}
        <div className="max-w-3xl border-b border-[#E2DACB] pb-10">
          <p className="text-xs font-medium text-[#01696f]">
            IRS Section 501(r) &amp; State Hospital Financial Assistance Guide
          </p>
          <h1 className="mt-2 font-editorial text-4xl font-medium leading-[1.06] text-[#1B2420] sm:text-5xl">
            How to Apply for Hospital Charity Care 
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#52605A]">
            Nonprofit hospitals in the United States must keep a written Financial Assistance Policy (charity care). If you are uninsured or cannot pay a bill, you may qualify for free or discounted care.
          </p>
        </div>

        {/* Step-by-Step How to Apply */}
        <section className="border-b border-[#E2DACB] py-12">
          <h2 className="font-editorial text-3xl font-medium text-[#1B2420]">
            How to Apply in 4 Straightforward Steps
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {CHARITY_CARE_STEPS.map((step) => (
              <div
                key={step.number}
                className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6"
              >
                <div className="font-mono text-xs font-medium text-[#01696f]">{step.number}.</div>
                <h3 className="mt-2 font-editorial text-2xl font-medium text-[#1B2420]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#52605A]">{step.detail}</p>
              </div>
            ))}
          </div>

          {/* Ready-to-Use Call / Letter Script */}
          <div className="mt-8 rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#01696f]">
                  Ready-to-Use Billing Office Script
                </p>
                <h3 className="mt-1 font-editorial text-2xl font-medium text-[#1B2420]">
                  What to say when calling or writing hospital billing
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3.5 py-2 text-xs font-medium text-[#1B2420] hover:border-[#01696f]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#01696f]" />
                    Copied Script
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#01696f]" />
                    Copy Script
                  </>
                )}
              </button>
            </div>
            <blockquote className="mt-4 font-editorial text-xl italic leading-relaxed text-[#1B2420]">
              &ldquo;{CHARITY_CARE_CALL_SCRIPT}&rdquo;
            </blockquote>
          </div>
        </section>

        {/* Quick FPL Estimator + University & Hospital Systems Directory */}
        <section className="pt-12">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#01696f]">
                Public &amp; Nonprofit Hospital Policies
              </p>
              <h2 className="mt-1.5 font-editorial text-3xl font-medium text-[#1B2420] sm:text-4xl">
                Hospital Financial Assistance Policies
              </h2>
            </div>

            {/* Instant Deterministic FPL Check */}
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-4">
              <div>
                <label className="block text-[11px] font-medium text-[#52605A]">
                  Annual Income ($)
                </label>
                <input
                  type="number"
                  min={0}
                  value={income}
                  onChange={(e) => setIncome(e.target.value)}
                  className="mt-1 w-32 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#1B2420]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#52605A]">
                  Household Size
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={household}
                  onChange={(e) => setHousehold(e.target.value)}
                  className="mt-1 w-20 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#1B2420]"
                />
              </div>
              <div className="border-l border-[#E2DACB] pl-3">
                <div className="text-[11px] text-[#52605A]">Your Estimated FPL</div>
                <div className="font-mono text-lg font-medium tabular-nums text-[#01696f]">
                  {fplPercent}% FPL
                </div>
              </div>
            </div>
          </div>

          {/* Search & Region Filter */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(['ALL', 'Chicago & Illinois', 'Midwest', 'Northeast', 'South', 'West'] as const).map(
                (region) => (
                  <button
                    key={region}
                    type="button"
                    onClick={() => setRegionFilter(region)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      regionFilter === region
                        ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                        : 'border-[#E2DACB] bg-[#FDFBF6] text-[#52605A] hover:text-[#1B2420]'
                    }`}
                  >
                    {region === 'ALL' ? 'All Regions' : region}
                  </button>
                )
              )}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52605A]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search university or hospital..."
                className="w-full rounded-lg border border-[#E2DACB] bg-[#FDFBF6] py-2 pl-9 pr-3 text-sm text-[#1B2420]"
              />
            </div>
          </div>

          {/* Hospital System Cards */}
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredSystems.map((sys) => {
              const likelyFree = fplPercent <= sys.fullForgivenessFpl;
              const likelyDiscount = !likelyFree && fplPercent <= sys.partialDiscountMaxFpl;

              return (
                <article
                  key={sys.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605A]">
                      <span>
                        {sys.systemType} · {sys.city}, {sys.state}
                      </span>
                      <span
                        className={`font-mono font-medium tabular-nums ${
                          likelyFree
                            ? 'text-[#01696f]'
                            : likelyDiscount
                              ? 'text-[#1B2420]'
                              : 'text-[#52605A]'
                        }`}
                      >
                        {likelyFree
                          ? 'Likely 100% Free'
                          : likelyDiscount
                            ? 'Likely Sliding Discount'
                            : sys.partialDiscountMaxFpl > 0
                              ? `Limit ${sys.partialDiscountMaxFpl}% FPL`
                              : 'Check policy'}
                      </span>
                    </div>

                    <h3 className="mt-2 font-editorial text-2xl font-medium text-[#1B2420]">
                      {sys.name}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#52605A]">{sys.summary}</p>

                    <dl className="mt-4 space-y-1.5 border-t border-[#E2DACB]/80 pt-3.5 text-xs">
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#52605A]">100% Bill Forgiveness</dt>
                        <dd className="font-mono font-medium tabular-nums text-[#01696f]">
                          {sys.fullForgivenessFpl > 0 ? `Up to ${sys.fullForgivenessFpl}% FPL` : 'Check policy'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#52605A]">Sliding Discount Ceiling</dt>
                        <dd className="font-mono tabular-nums text-[#1B2420]">
                          {sys.partialDiscountMaxFpl > 0 ? `Up to ${sys.partialDiscountMaxFpl}% FPL` : 'Check policy'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#52605A]">Documents Needed</dt>
                        <dd className="text-right text-[#1B2420]">{sys.docsNeeded}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DACB]/80 pt-4">
                    {sys.phone ? (
                    <a
                      href={`tel:${sys.phone.replace(/[^0-9+]/g, '')}`}
                      className="inline-flex items-center gap-1.5 font-mono text-xs text-[#1B2420] hover:text-[#01696f]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#01696f]" />
                      {sys.phone}
                    </a>
                    ) : <span />}
                    <a
                      href={sys.policyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#01696f] px-3.5 py-2 text-xs font-medium text-[#FDFBF6] hover:bg-[#015156] whitespace-nowrap"
                    >
                      Open Financial Assistance Policy
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

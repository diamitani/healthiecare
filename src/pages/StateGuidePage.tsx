import { useMemo, useState } from 'react';
import { safeJson } from '../lib/fetchJson.ts';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Search,
  TableProperties,
} from 'lucide-react';
import { STATE_ACCESS_GUIDES } from '../data/stateGuides.ts';
import type { Clinic } from '../types/healthie.ts';
import { fmtCount, useDirectoryStats } from '../lib/useDirectoryStats.ts';

interface StateGuidePageProps {
  clinics: Clinic[];
  initialStateCode?: string;
  onOpenClinic: (clinic: Clinic) => void;
  onOpenClinicsForState: (stateCode: string) => void;
  onOpenStateInIndex: (stateCode: string) => void;
  onOpenCharityCare: () => void;
  onClinicsDiscovered: (allClinics: Clinic[]) => void;
}

interface StateDiscoverBanner {
  stateCode: string;
  stateName: string;
  addedCount: number;
  discoveredCount: number;
  sourceEngine: string;
  citations: Array<{ title: string; url: string }>;
}

function safeHttpUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export default function StateGuidePage({
  clinics,
  initialStateCode = 'IL',
  onOpenClinic,
  onOpenClinicsForState,
  onOpenStateInIndex,
  onOpenCharityCare,
  onClinicsDiscovered,
}: StateGuidePageProps) {
  const stats = useDirectoryStats();
  const [selectedCode, setSelectedCode] = useState(initialStateCode.toUpperCase() || 'IL');
  const [searchTerm, setSearchTerm] = useState('');
  const [letterFilter, setLetterFilter] = useState<string>('ALL');
  const [expansionFilter, setExpansionFilter] = useState<'all' | 'expanded' | 'non_expanded'>('all');

  const [discovering, setDiscovering] = useState(false);
  const [importingHrsa, setImportingHrsa] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverBanner, setDiscoverBanner] = useState<StateDiscoverBanner | null>(null);

  const clinicsByState = useMemo(() => {
    const map = new Map<string, Clinic[]>();
    for (const c of clinics) {
      const code = c.state.toUpperCase();
      const list = map.get(code) || [];
      list.push(c);
      map.set(code, list);
    }
    return map;
  }, [clinics]);

  const filteredStates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return STATE_ACCESS_GUIDES.filter((st) => {
      if (letterFilter !== 'ALL' && !st.name.toUpperCase().startsWith(letterFilter)) {
        return false;
      }
      if (expansionFilter === 'expanded' && !st.medicaidExpanded) return false;
      if (expansionFilter === 'non_expanded' && st.medicaidExpanded) return false;
      if (q) {
        const hay = `${st.name} ${st.code} ${st.majorCity} ${st.highlightCities.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [searchTerm, letterFilter, expansionFilter]);

  const selectedState =
    STATE_ACCESS_GUIDES.find((s) => s.code === selectedCode) || STATE_ACCESS_GUIDES[0];

  const selectedClinics = clinicsByState.get(selectedState.code) || [];
  const illinoisClinics = clinicsByState.get('IL') || [];

  async function handleDeepSearchState() {
    setDiscovering(true);
    setDiscoverError(null);
    setDiscoverBanner(null);

    try {
      const res = await fetch('/api/clinics/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stateCode: selectedState.code,
          focus: 'all',
        }),
      });
      const data: any = (await safeJson(res)) || {};
      if (!res.ok) {
        throw new Error(data.error || `Unable to search additional clinics in ${selectedState.name}.`);
      }
      if (Array.isArray(data.clinics)) {
        onClinicsDiscovered(data.clinics as Clinic[]);
      }
      setDiscoverBanner({
        stateCode: selectedState.code,
        stateName: selectedState.name,
        addedCount: Number(data.addedCount || 0),
        discoveredCount: Number(data.discoveredCount || 0),
        sourceEngine: String(data.sourceEngine || 'Live Web Search'),
        citations: Array.isArray(data.citations) ? data.citations : [],
      });
    } catch (err) {
      setDiscoverError(
        err instanceof Error ? err.message : 'Unable to complete live search right now.'
      );
    } finally {
      setDiscovering(false);
    }
  }

  async function handleImportHrsaState() {
    setImportingHrsa(true);
    setDiscoverError(null);
    setDiscoverBanner(null);

    try {
      const res = await fetch('/api/clinics/import-hrsa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stateCode: selectedState.code,
          limit: 40,
        }),
      });
      const data: any = (await safeJson(res)) || {};
      if (!res.ok) {
        throw new Error(data.error || `Unable to import official HRSA sites for ${selectedState.name}.`);
      }
      if (Array.isArray(data.clinics)) {
        onClinicsDiscovered(data.clinics as Clinic[]);
      }
      setDiscoverBanner({
        stateCode: selectedState.code,
        stateName: selectedState.name,
        addedCount: Number(data.addedCount || 0),
        discoveredCount: Number(data.discoveredCount || 0),
        sourceEngine: String(data.sourceEngine || 'HRSA Official Data Portal (data.hrsa.gov)'),
        citations: Array.isArray(data.citations) ? data.citations : [],
      });
    } catch (err) {
      setDiscoverError(
        err instanceof Error ? err.message : 'Unable to import from HRSA data portal right now.'
      );
    } finally {
      setImportingHrsa(false);
    }
  }

  return (
    <div className="bg-[#F5F1E7] py-12 lg:py-16">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl border-b border-[#E2DACB] pb-10">
          <p className="text-xs font-medium text-[#01696f]">
            Nationwide A–Z Patient Access Directory ·{' '}
            <span className="font-mono tabular-nums">{fmtCount(stats?.totalListings)}</span> Clinic Listings ({fmtCount(stats?.byVerificationStatus?.['verified-price'])} verified-price) Across All 50 States &amp; DC
          </p>
          <h1 className="mt-2 font-editorial text-4xl font-medium leading-[1.06] text-[#1B2420] sm:text-5xl">
            State-by-State Free Clinic &amp; Coverage Guide
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#52605A]">
            Every state from Alabama to Wyoming—plus DC and flagship deep coverage in Chicago &amp; Illinois—includes verified free clinics, sliding-scale FQHCs, hospital charity care systems, official Medicaid portals, and on-demand live clinic indexing.
          </p>
        </div>

        {/* Chicago & Illinois Deep-Coverage Spotlight */}
        <section className="border-b border-[#E2DACB] py-10">
          <div className="rounded-xl border border-[#01696f]/35 bg-[#FDFBF6] p-6 lg:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#01696f]">
                  Flagship Verified Region ·{' '}
                  <span className="font-mono tabular-nums">{illinoisClinics.length}</span> Clinics Live
                </p>
                <h2 className="mt-1.5 font-editorial text-3xl font-medium text-[#1B2420]">
                  Chicago &amp; Illinois Safety-Net Network
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#52605A]">
                  Illinois pairs expanded Medicaid (up to 138% FPL), All Kids for children regardless of immigration status, Cook County CareLink, and the Illinois Hospital Uninsured Patient Discount Act (covering up to 600% FPL at nonprofit hospitals).
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpenClinicsForState('IL')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#01696f] px-4 py-2 text-xs font-medium text-[#FDFBF6] transition-colors hover:bg-[#015156] whitespace-nowrap"
                >
                  Browse {illinoisClinics.length} Illinois Clinics
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenStateInIndex('ALL')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-4 py-2 text-xs font-medium text-[#1B2420] hover:border-[#01696f] whitespace-nowrap"
                >
                  <TableProperties className="h-3.5 w-3.5 text-[#01696f]" />
                  Open Full Master Index ({fmtCount(stats?.totalListings)})
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Selected State Profile + A–Z Selector */}
        <section className="py-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: Selected State Guide Detail */}
            <div className="lg:col-span-7">
              <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6 lg:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605A]">
                  <span>
                    <strong className="font-mono text-[#01696f]">{selectedState.code}</strong>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Major Metro: {selectedState.majorCity}</span>
                  </span>
                  {selectedState.medicaidExpanded ? (
                    <span className="inline-flex items-center gap-1 font-medium text-[#01696f]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Medicaid Expanded (&le;138% FPL)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-medium text-[#A85C2A]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Non-Expansion State (Coverage Gap)
                    </span>
                  )}
                </div>

                <h2 className="mt-2 font-editorial text-4xl font-medium text-[#1B2420]">
                  {selectedState.name}
                </h2>

                {!selectedState.medicaidExpanded && (
                  <div className="mt-4 rounded-lg border border-[#A85C2A]/30 bg-[#F8EFE8] p-4 text-xs leading-relaxed text-[#A85C2A]">
                    <strong>Non-expansion guidance:</strong> {selectedState.name} has not expanded adult Medicaid. Uninsured adults below 100% FPL should prioritize federally funded sliding-scale health centers (HRSA FQHCs), NAFC free clinics, and nonprofit hospital 501(r) charity care.
                  </div>
                )}

                <div className="mt-6 divide-y divide-[#E2DACB] border-y border-[#E2DACB]">
                  <div className="py-4">
                    <div className="text-xs font-semibold text-[#1B2420]">
                      Hospital Charity Care &amp; State Protections
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#52605A]">
                      {selectedState.charityCareNote}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 py-4 sm:grid-cols-2">
                    <div>
                      <div className="text-xs font-semibold text-[#1B2420]">State Medicaid Portal</div>
                      <p className="mt-1 text-xs text-[#52605A]">{selectedState.medicaidPortalName}</p>
                      <a
                        href={selectedState.medicaidPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#01696f] hover:underline"
                      >
                        Open Medicaid Portal <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-[#1B2420]">Health Insurance Marketplace</div>
                      <p className="mt-1 text-xs text-[#52605A]">{selectedState.exchangeName}</p>
                      <a
                        href={selectedState.exchangeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#01696f] hover:underline"
                      >
                        Open Marketplace <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  <div className="py-4">
                    <div className="text-xs font-semibold text-[#1B2420]">
                      Primary Care &amp; Free Clinic Locator ({selectedState.name})
                    </div>
                    <p className="mt-1 text-xs text-[#52605A]">
                      Key hubs: {selectedState.highlightCities.join(' · ')}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <a
                        href={selectedState.primaryCareAssocUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3.5 py-2 text-xs font-medium text-[#1B2420] hover:border-[#01696f]"
                      >
                        State Community Health Center Network
                        <ExternalLink className="h-3.5 w-3.5 text-[#01696f]" />
                      </a>
                      <a
                        href={`https://findahealthcenter.hrsa.gov/?zip=${encodeURIComponent(
                          `${selectedState.majorCity}, ${selectedState.code}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3.5 py-2 text-xs font-medium text-[#1B2420] hover:border-[#01696f]"
                      >
                        HRSA Federal FQHC Finder
                        <ExternalLink className="h-3.5 w-3.5 text-[#01696f]" />
                      </a>
                      <button
                        type="button"
                        onClick={onOpenCharityCare}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3.5 py-2 text-xs font-medium text-[#01696f] hover:border-[#01696f]"
                      >
                        Hospital Charity Care Steps
                      </button>
                    </div>
                  </div>
                </div>

                {/* Verified Healthie Clinics in This State */}
                <div className="mt-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-editorial text-2xl font-medium text-[#1B2420]">
                        Verified Healthie Clinics in {selectedState.name}
                      </h3>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-[#52605A]">
                        {selectedClinics.length} verified location{selectedClinics.length === 1 ? '' : 's'} indexed
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStateInIndex(selectedState.code)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3 py-1.5 text-xs font-medium text-[#1B2420] hover:border-[#01696f]"
                      >
                        <TableProperties className="h-3.5 w-3.5 text-[#01696f]" />
                        Full Index
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenClinicsForState(selectedState.code)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3 py-1.5 text-xs font-medium text-[#1B2420] hover:border-[#01696f]"
                      >
                        View on Map
                      </button>
                      <button
                        type="button"
                        disabled={discovering || importingHrsa}
                        onClick={handleImportHrsaState}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#01696f] bg-[#FDFBF6] px-3 py-1.5 text-xs font-medium text-[#01696f] transition-colors hover:bg-[#E7F2F2] disabled:opacity-60"
                      >
                        {importingHrsa ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Importing HRSA...
                          </>
                        ) : (
                          <>Import HRSA FQHCs</>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={discovering || importingHrsa}
                        onClick={handleDeepSearchState}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#01696f] px-3 py-1.5 text-xs font-medium text-[#FDFBF6] transition-colors hover:bg-[#015156] disabled:opacity-60"
                      >
                        {discovering ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Searching...
                          </>
                        ) : (
                          <>
                            <Globe className="h-3.5 w-3.5" />
                            Deep Search More
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {discoverError && (
                    <div className="mt-4 rounded-lg border border-[#A85C2A]/30 bg-[#F8EFE8] px-4 py-3 text-xs text-[#A85C2A]">
                      {discoverError}
                    </div>
                  )}

                  {discoverBanner && discoverBanner.stateCode === selectedState.code && (
                    <div className="mt-4 rounded-lg border border-[#01696f]/30 bg-[#F5F1E7]/75 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#01696f]">
                          <CheckCircle2 className="h-4 w-4" />
                          Added{' '}
                          <strong className="font-mono tabular-nums">{discoverBanner.addedCount}</strong>{' '}
                          new clinic{discoverBanner.addedCount === 1 ? '' : 's'} ({discoverBanner.discoveredCount} verified) in {discoverBanner.stateName}
                        </span>
                        <span className="text-[#52605A]">Source: {discoverBanner.sourceEngine}</span>
                      </div>
                      {discoverBanner.citations.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-[#E2DACB] pt-2 text-[11px] text-[#52605A]">
                          <span className="font-medium text-[#1B2420]">Sources:</span>
                          {discoverBanner.citations.slice(0, 5).map((cite, i) => {
                            const safeUrl = safeHttpUrl(cite.url);
                            if (!safeUrl) return null;
                            return (
                              <a
                                key={`${safeUrl}-${i}`}
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#01696f] hover:underline"
                              >
                                <span className="max-w-[180px] truncate">{cite.title || safeUrl}</span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {selectedClinics.length > 0 ? (
                    <div className="mt-4 space-y-3">
                      {selectedClinics.slice(0, 8).map((clinic) => {
                        const costLabel =
                          clinic.costType === 'free'
                            ? 'Free Clinic ($0)'
                            : clinic.costType === 'charity_care'
                              ? 'Hospital Charity Care'
                              : 'Sliding-Scale FQHC';
                        return (
                          <article
                            key={clinic.id}
                            onClick={() => onOpenClinic(clinic)}
                            className="cursor-pointer rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/50 p-4 transition-colors hover:border-[#01696f]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-[11px] text-[#52605A]">
                                  <span className="font-medium text-[#01696f]">{costLabel}</span>
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    &le;{clinic.slidingScaleMaxFpl}% FPL
                                  </span>
                                </div>
                                <h4 className="mt-0.5 font-editorial text-xl font-medium text-[#1B2420]">
                                  {clinic.name}
                                </h4>
                                <p className="mt-0.5 flex items-center gap-1 text-xs text-[#52605A]">
                                  <MapPin className="h-3.5 w-3.5 text-[#01696f]" />
                                  {clinic.address}, {clinic.city}, {clinic.state} {clinic.zip}
                                </p>
                              </div>
                              <span className="shrink-0 text-xs font-medium text-[#01696f]">
                                View →
                              </span>
                            </div>
                            <p className="mt-2 text-xs text-[#1B2420]/90">{clinic.feeSummary}</p>
                          </article>
                        );
                      })}

                      {selectedClinics.length > 8 && (
                        <button
                          type="button"
                          onClick={() => onOpenStateInIndex(selectedState.code)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#01696f] hover:underline"
                        >
                          View all {selectedClinics.length} {selectedState.name} clinics in Full Index
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/60 p-4 text-xs leading-relaxed text-[#52605A]">
                      Click <strong>Deep Search More Clinics</strong> above to index live verified free clinics, FQHCs, and hospital charity care facilities in {selectedState.name}.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Full A–Z State Directory Picker */}
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-5">
                <p className="text-xs font-semibold text-[#1B2420]">
                  Browse All 50 States &amp; DC (A–Z)
                </p>

                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52605A]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Find a state or major city..."
                    aria-label="Filter states alphabetically"
                    className="min-h-[40px] w-full rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/70 pl-9 pr-3 text-sm text-[#1B2420] focus:border-[#01696f] focus:outline-none"
                  />
                </div>

                {/* Expansion Filter */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'All (51)'],
                      ['expanded', 'Medicaid Expanded (41)'],
                      ['non_expanded', 'Non-Expansion (10)'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setExpansionFilter(val)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        expansionFilter === val
                          ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                          : 'border-[#E2DACB] bg-[#F5F1E7]/60 text-[#52605A] hover:text-[#1B2420]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Compact A–Z Jump Strip */}
                <div className="mt-3 flex flex-wrap gap-1 border-b border-[#E2DACB] pb-3">
                  <button
                    type="button"
                    onClick={() => setLetterFilter('ALL')}
                    className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                      letterFilter === 'ALL'
                        ? 'bg-[#1B2420] text-[#FDFBF6]'
                        : 'text-[#52605A] hover:bg-[#F5F1E7]'
                    }`}
                  >
                    All
                  </button>
                  {LETTERS.map((ltr) => (
                    <button
                      key={ltr}
                      type="button"
                      onClick={() => setLetterFilter(ltr)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                        letterFilter === ltr
                          ? 'bg-[#01696f] text-[#FDFBF6]'
                          : 'text-[#52605A] hover:bg-[#F5F1E7]'
                      }`}
                    >
                      {ltr}
                    </button>
                  ))}
                </div>

                {/* Scrollable A–Z List */}
                <div className="mt-3 max-h-[540px] divide-y divide-[#E2DACB]/70 overflow-y-auto pr-1">
                  {filteredStates.map((st) => {
                    const count = clinicsByState.get(st.code)?.length || 0;
                    const active = st.code === selectedState.code;
                    return (
                      <button
                        key={st.code}
                        type="button"
                        onClick={() => {
                          setSelectedCode(st.code);
                          setDiscoverError(null);
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-2.5 py-3 text-left transition-colors ${
                          active ? 'bg-[#E7F2F2]/75' : 'hover:bg-[#F5F1E7]/70'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[#01696f]">
                              {st.code}
                            </span>
                            <span className="text-sm font-medium text-[#1B2420]">{st.name}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#52605A]">
                            {st.majorCity} · {st.medicaidExpanded ? 'Medicaid Expanded' : 'Non-Expansion'}
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                          {count > 0 ? (
                            <span className="font-semibold text-[#01696f]">{count} clinics</span>
                          ) : (
                            <span className="text-[#52605A]">Guide</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                  {filteredStates.length === 0 && (
                    <p className="py-6 text-center text-xs text-[#52605A]">
                      No states match that letter or search term.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { safeJson } from './lib/fetchJson.ts';
import { listingToClinic } from './lib/listingToClinic.ts';
import { AlertTriangle, Menu, X } from 'lucide-react';
import HealthieLogo from './components/HealthieLogo.tsx';
import { INITIAL_CLINICS } from './data/seedClinics.ts';
import { nearbyLabel, selectNearbyClinics } from './lib/nearbyClinics.ts';
import {
  loadLocalClinics,
  loadLocalReports,
  loadSavedClinicIds,
  mergeClinicsDedupe,
  saveLocalClinics,
  saveLocalReports,
  saveSavedClinicIds,
} from './lib/localStore.ts';
import CharityCarePage from './pages/CharityCarePage.tsx';
import ClinicDetailPage from './pages/ClinicDetailPage.tsx';
import ClinicsPage from './pages/ClinicsPage.tsx';
import HomePage, { type PageRoute } from './pages/HomePage.tsx';
import InsuranceMarketplacePage from './pages/InsuranceMarketplacePage.tsx';
import StateGuidePage from './pages/StateGuidePage.tsx';
import type { Clinic, ClinicReport } from './types/healthie.ts';

interface RouteState {
  page: PageRoute;
  clinicSlug?: string;
  zip?: string;
  stateCode?: string;
  viewMode?: 'split' | 'grid' | 'map' | 'index';
}

function parseHashRoute(hash: string): RouteState {
  const clean = hash.replace(/^#\/?/, '').trim();
  if (!clean || clean === 'home') return { page: 'home' };
  if (clean === 'clinics') return { page: 'clinics' };
  if (clean === 'index') return { page: 'clinics', viewMode: 'index' };
  if (clean.startsWith('clinic/')) {
    return { page: 'clinic_detail', clinicSlug: decodeURIComponent(clean.slice(7)) };
  }
  if (clean === 'charity-care') return { page: 'charity_care' };
  if (clean === 'insurance') return { page: 'insurance' };
  if (clean === 'states') return { page: 'states' };
  return { page: 'home' };
}

function toHash(route: RouteState): string {
  switch (route.page) {
    case 'clinics':
      return route.viewMode === 'index' ? '#/index' : '#/clinics';
    case 'clinic_detail':
      return route.clinicSlug ? `#/clinic/${encodeURIComponent(route.clinicSlug)}` : '#/clinics';
    case 'charity_care':
      return '#/charity-care';
    case 'insurance':
      return '#/insurance';
    case 'states':
      return '#/states';
    case 'home':
    default:
      return '#/home';
  }
}

const NAV_ITEMS: Array<{ page: PageRoute; label: string }> = [
  { page: 'clinics', label: 'Clinics' },
  { page: 'charity_care', label: 'Charity Care' },
  { page: 'insurance', label: 'Insurance' },
  { page: 'states', label: 'State Guide' },
];

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseHashRoute(window.location.hash));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [fetchedClinic, setFetchedClinic] = useState<Clinic | null>(null);
  const [detailState, setDetailState] = useState<'idle'|'loading'|'notfound'>('idle');

  const [clinics, setClinics] = useState<Clinic[]>(() => {
    const local = loadLocalClinics();
    return local.length > 0 ? mergeClinicsDedupe(local, INITIAL_CLINICS) : INITIAL_CLINICS;
  });
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedClinicIds());
  const [, setReports] = useState<ClinicReport[]>(() => loadLocalReports());

  // Sync with browser Back / Forward hash changes
  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Hydrate silently from server store (Supabase when configured, or local server JSON)
  useEffect(() => {
    let active = true;
    fetch('/api/directory')
      .then((res) => (res.ok ? safeJson(res) : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.clinics) && data.clinics.length > 0) {
          const merged = mergeClinicsDedupe(data.clinics as Clinic[], loadLocalClinics());
          setClinics(merged);
          saveLocalClinics(merged);
        }
        if (Array.isArray(data.reports)) {
          const localReps = loadLocalReports();
          const byId = new Map<string, ClinicReport>();
          for (const r of [...(data.reports as ClinicReport[]), ...localReps]) {
            byId.set(r.id, r);
          }
          const combined = Array.from(byId.values());
          setReports(combined);
          saveLocalReports(combined);
        }
      })
      .catch(() => {
        // Silently continue with local browser storage & embedded verified dataset
      });

    return () => {
      active = false;
    };
  }, []);

  const navigate = useCallback(
    (
      page: PageRoute,
      opts?: {
        zip?: string;
        clinicSlug?: string;
        stateCode?: string;
        viewMode?: 'split' | 'grid' | 'map' | 'index';
      }
    ) => {
      const next: RouteState = {
        page,
        zip: opts?.zip,
        clinicSlug: opts?.clinicSlug,
        stateCode: opts?.stateCode,
        viewMode: opts?.viewMode,
      };
      setRoute(next);
      setMobileMenuOpen(false);
      const nextHash = toHash(next);
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleToggleSave = useCallback((clinicId: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(clinicId)
        ? prev.filter((id) => id !== clinicId)
        : [...prev, clinicId];
      saveSavedClinicIds(next);
      return next;
    });
  }, []);

  const handleReportSubmitted = useCallback((report: ClinicReport) => {
    setReports((prev) => {
      const next = [report, ...prev];
      saveLocalReports(next);
      return next;
    });
  }, []);

  const handleClinicsDiscovered = useCallback((allClinics: Clinic[]) => {
    setClinics((prev) => {
      const merged = mergeClinicsDedupe(allClinics, prev);
      saveLocalClinics(merged);
      return merged;
    });
  }, []);

  const localClinic = useMemo(() => {
    if (route.page !== 'clinic_detail' || !route.clinicSlug) return null;
    return clinics.find((c) => c.slug === route.clinicSlug || c.id === route.clinicSlug) || null;
  }, [route, clinics]);

  // Search results carry API listing IDs that are not in the seed list.
  // Fetch that exact clinic by ID; never fall back to another clinic.
  useEffect(() => {
    if (route.page !== 'clinic_detail' || !route.clinicSlug || localClinic) {
      setFetchedClinic(null); setDetailState('idle'); return;
    }
    let active = true; setDetailState('loading');
    fetch(`/api/v1/clinics/${encodeURIComponent(route.clinicSlug)}`)
      .then((res) => (res.ok ? safeJson(res) : null))
      .then((data) => {
        if (!active) return;
        const row = data?.clinic || data;
        if (row && row.id) { setFetchedClinic(listingToClinic(row)); setDetailState('idle'); }
        else { setFetchedClinic(null); setDetailState('notfound'); }
      })
      .catch(() => { if (active) setDetailState('notfound'); });
    return () => { active = false; };
  }, [route.page, route.clinicSlug, localClinic]);

  const activeClinic = localClinic || fetchedClinic;

  // Nearby is anchored to this clinic's ZIP/state, fetched from the full
  // directory. Seed-only distance sorting previously used 0,0 coordinates
  // for API listings and surfaced Maine clinics for a Chicago clinic.
  const [nearbyClinics, setNearbyClinics] = useState<Clinic[]>([]);
  useEffect(() => {
    if (!activeClinic) { setNearbyClinics([]); return; }
    let active = true;
    const fallback = () => selectNearbyClinics(activeClinic, clinics, 3);
    const params = new URLSearchParams({ limit: '50' });
    if (activeClinic.zip) params.set('zip', activeClinic.zip.slice(0, 5));
    if (activeClinic.state) params.set('state', activeClinic.state);
    fetch(`/api/v1/clinics?${params.toString()}`)
      .then((res) => (res.ok ? safeJson(res) : null))
      .then((data) => {
        if (!active) return;
        const rows = Array.isArray(data?.results) ? data.results.map(listingToClinic) : [];
        const picked = selectNearbyClinics(activeClinic, rows, 3);
        setNearbyClinics(picked.length > 0 ? picked : fallback());
      })
      .catch(() => { if (active) setNearbyClinics(fallback()); });
    return () => { active = false; };
  }, [activeClinic, clinics]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F1E7] text-[#1B2420]">
      {/* Strict 3-Zone Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E2DACB] bg-[#F5F1E7]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-6 lg:px-8">
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label="Healthie Home"
            className="-ml-1 inline-flex items-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#01696f] shrink-0"
          >
            <HealthieLogo size="md" />
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-[#52605A] md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const isActive =
                route.page === item.page ||
                (item.page === 'clinics' && route.page === 'clinic_detail');
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => navigate(item.page)}
                  className={`transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#01696f] underline decoration-[#01696f] decoration-2 underline-offset-8'
                      : 'hover:text-[#1B2420]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <form
              className="hidden sm:flex items-center gap-1"
              onSubmit={(e) => { e.preventDefault(); navigate('clinics', { zip: navSearch.trim() }); }}
            >
              <input
                value={navSearch} onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search ZIP or clinic" aria-label="Search ZIP or clinic"
                className="h-10 w-36 lg:w-44 rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 text-sm"
              />
              <button type="submit" className="h-10 rounded-lg border border-[#01696f] px-3 text-xs font-medium text-[#01696f]">Search</button>
            </form>
            <button
              type="button"
              onClick={() => navigate('clinics')}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#01696f] px-4 py-2 text-xs font-medium text-[#FDFBF6] transition-colors hover:bg-[#015156] whitespace-nowrap shrink-0"
            >
              Find a Clinic
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2DACB] text-[#1B2420] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Page Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[#E2DACB] bg-[#FDFBF6] px-6 py-4 md:hidden"
          >
            <div className="flex flex-col divide-y divide-[#E2DACB]/70">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  route.page === item.page ||
                  (item.page === 'clinics' && route.page === 'clinic_detail');
                return (
                  <button
                    key={item.page}
                    type="button"
                    onClick={() => navigate(item.page)}
                    className={`py-3 text-left text-sm font-medium ${
                      isActive ? 'text-[#01696f]' : 'text-[#1B2420]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      {/* Calm, Non-Sticky 911 Emergency & Non-Clinical Disclaimer Strip */}
      <div className="border-b border-[#A85C2A]/20 bg-[#F8EFE8] px-6 py-2.5 text-xs text-[#A85C2A]">
        <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 text-center lg:justify-between lg:px-2 lg:text-left">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Medical emergency? Call 911 immediately or go to the nearest emergency department.
          </span>
          <span className="hidden text-[#A85C2A]/85 lg:inline">
            Non-clinical public directory · Free OpenStreetMap · Anonymous search with zero stored health records
          </span>
        </div>
      </div>

      {/* Multi-Page Route Outlet */}
      <main className="flex-1">
        {route.page === 'home' && (
          <HomePage
            clinics={clinics}
            savedIds={savedIds}
            onNavigate={navigate}
            onToggleSave={handleToggleSave}
          />
        )}

        {route.page === 'clinics' && (
          <ClinicsPage
            key={`clinics-${route.zip || 'all'}-${route.stateCode || 'ALL'}-${route.viewMode || 'split'}`}
            clinics={clinics}
            savedIds={savedIds}
            initialZip={route.zip || ''}
            initialState={route.stateCode || 'ALL'}
            initialViewMode={route.viewMode || 'split'}
            onOpenClinic={(c) => navigate('clinic_detail', { clinicSlug: c.slug })}
            onToggleSave={handleToggleSave}
            onReportSubmitted={handleReportSubmitted}
            onClinicsDiscovered={handleClinicsDiscovered}
          />
        )}

        {route.page === 'clinic_detail' && activeClinic && (
          <ClinicDetailPage
            clinic={activeClinic}
            nearbyClinics={nearbyClinics}
            nearbyLabel={nearbyLabel(activeClinic)}
            isSaved={savedIds.includes(activeClinic.id)}
            onBack={() => navigate('clinics', { zip: activeClinic.zip })}
            onSearch={(q) => navigate('clinics', { zip: q })}
            onOpenClinic={(c) => navigate('clinic_detail', { clinicSlug: c.slug })}
            onToggleSave={handleToggleSave}
            onOpenCharityCare={() => navigate('charity_care')}
            onReportSubmitted={handleReportSubmitted}
          />
        )}

        {route.page === 'clinic_detail' && !activeClinic && (
          <div className="mx-auto max-w-3xl px-6 py-16 text-center">
            <h1 className="text-2xl font-semibold">{detailState === 'loading' ? 'Loading clinic…' : 'Clinic not found'}</h1>
            <p className="mt-2 text-sm text-[#52605A]">Search by ZIP or clinic name to find care near you.</p>
            <form className="mt-6 flex justify-center gap-2" onSubmit={(e) => { e.preventDefault(); navigate('clinics', { zip: navSearch.trim() }); }}>
              <input value={navSearch} onChange={(e) => setNavSearch(e.target.value)} placeholder="ZIP or clinic name" aria-label="ZIP or clinic name" className="h-11 w-64 rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3" />
              <button type="submit" className="h-11 rounded-lg bg-[#01696f] px-4 text-sm font-medium text-[#FDFBF6]">Search clinics</button>
            </form>
          </div>
        )}

        {route.page === 'charity_care' && <CharityCarePage />}

        {route.page === 'insurance' && (
          <InsuranceMarketplacePage
            onOpenClinics={() => navigate('clinics')}
            onOpenCharityCare={() => navigate('charity_care')}
          />
        )}

        {route.page === 'states' && (
          <StateGuidePage
            clinics={clinics}
            initialStateCode={route.stateCode || 'IL'}
            onOpenClinic={(c) => navigate('clinic_detail', { clinicSlug: c.slug })}
            onOpenClinicsForState={(code) => navigate('clinics', { stateCode: code })}
            onOpenStateInIndex={(code) =>
              navigate('clinics', { stateCode: code, viewMode: 'index' })
            }
            onOpenCharityCare={() => navigate('charity_care')}
            onClinicsDiscovered={handleClinicsDiscovered}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E2DACB] bg-[#FDFBF6] py-12 text-xs text-[#52605A]">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-6 sm:flex-row sm:items-center lg:px-8">
          <div>
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-label="Healthie Home"
              className="-ml-1 inline-flex items-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#01696f]"
            >
              <HealthieLogo size="md" />
            </button>
            <p className="mt-2 max-w-md leading-relaxed">
              Healthie allows anyone to find affordable health care through its directory of free clinics, sliding-scale facilities, and Charity Care hospital systems. Informational directory only — not medical, clinical, or legal advice.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.page}
                type="button"
                onClick={() => navigate(item.page)}
                className="transition-colors hover:text-[#1B2420]"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

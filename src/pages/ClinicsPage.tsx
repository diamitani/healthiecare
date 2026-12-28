import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { listingToClinic } from '../lib/listingToClinic.ts';
import { safeJson } from '../lib/fetchJson.ts';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  Globe,
  LayoutGrid,
  Loader2,
  Map as MapIcon,
  MapPin,
  Plus,
  Search,
  SplitSquareHorizontal,
  TableProperties,
} from 'lucide-react';
import ClinicMap from '../components/ClinicMap.tsx';
import { US_STATES_AZ } from '../data/usStates.ts';
import { sendForm } from '../lib/forms.ts';
import { DEV_TOOLS, FORMS_ENABLED } from '../lib/flags.ts';
import { kindLabel } from '../lib/labels.ts';
import { haversineMiles, isClinicOpenNow, resolveZipCenter } from '../lib/eligibility.ts';
import { getZipCentroid } from '../lib/zipCentroids.ts';
import type { Clinic, ClinicReport } from '../types/healthie.ts';
import { fmtCount, useDirectoryStats } from '../lib/useDirectoryStats.ts';
import type { Lang } from '../lib/i18n.ts';

const SERVICE_OPTIONS = [
  'All Services',
  'Primary Care',
  'Dental',
  'Mental Health',
  'Vision',
  'Pharmacy',
  "Women's Health",
  'Pediatrics',
  'Substance Use',
];

const FOCUS_OPTIONS = [
  { value: 'all', label: 'All Care Types' },
  { value: 'free_clinics', label: 'Free Clinics ($0)' },
  { value: 'fqhc', label: 'Sliding-Scale FQHCs' },
  { value: 'dental_mental', label: 'Dental & Mental Health' },
  { value: 'charity_care', label: 'Hospital Charity Care' },
] as const;

type FocusOption = (typeof FOCUS_OPTIONS)[number]['value'];
type ViewMode = 'split' | 'grid' | 'map' | 'index';
type SortColumn = 'name' | 'location' | 'costType' | 'fpl' | 'verified';

interface DiscoverResultBanner {
  stateCode: string;
  stateName: string;
  cityQuery?: string;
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

interface ClinicsPageProps {
  lang?: Lang;
  clinics: Clinic[];
  savedIds: string[];
  initialZip?: string;
  initialState?: string;
  initialViewMode?: ViewMode;
  onOpenClinic: (clinic: Clinic) => void;
  onToggleSave: (clinicId: string) => void;
  onReportSubmitted: (report: ClinicReport) => void;
  onClinicsDiscovered: (allClinics: Clinic[]) => void;
}

export default function ClinicsPage({
  lang = 'en',
  clinics,
  savedIds,
  initialZip = '',
  initialState = 'ALL',
  initialViewMode = 'split',
  onOpenClinic,
  onToggleSave,
  onReportSubmitted,
  onClinicsDiscovered,
}: ClinicsPageProps) {
  const stats = useDirectoryStats();
  const [serverClinics, setServerClinics] = useState<Clinic[] | null>(null);
  const [serverTotal, setServerTotal] = useState<number | null>(null);
  const [searchLoading, setSearchLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const es = lang === 'es';
  const hasInitialZip = Boolean(initialZip.trim());
  const [zipInput, setZipInput] = useState(initialZip.trim());
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState(initialState || 'ALL');
  const [costFilter, setCostFilter] = useState<'all' | 'free' | 'sliding_scale' | 'charity_care'>('all');
  const [serviceFilter, setServiceFilter] = useState('All Services');
  const [directoryFilter, setDirectoryFilter] = useState('ALL');
  const [radiusMiles, setRadiusMiles] = useState<number>(
    hasInitialZip && (!initialState || initialState === 'ALL') ? 25 : 0
  );
  const [walkInOnly, setWalkInOnly] = useState(false);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [postedFeesOnly, setPostedFeesOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(initialViewMode);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [geoCoords, setGeoCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [zctaCenter, setZctaCenter] = useState<{ zip: string; lat: number; lng: number } | null>(null);

  useEffect(() => {
    const zip = zipInput.trim();
    if (geoCoords || !/^\d{5}$/.test(zip)) return;
    let active = true;
    getZipCentroid(zip).then((center) => {
      if (active && center) setZctaCenter({ zip, ...center });
    });
    return () => { active = false; };
  }, [zipInput, geoCoords]);

  // Full Index table sorting & pagination
  const [sortCol, setSortCol] = useState<SortColumn>('location');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [indexPage, setIndexPage] = useState(1);
  const [showAllIndex, setShowAllIndex] = useState(false);
  const [gridLimit, setGridLimit] = useState(36);

  // Live Multi-Query Exa Discovery & Official HRSA Import bar
  const [showDiscover, setShowDiscover] = useState(false);
  const [discoverState, setDiscoverState] = useState(
    initialState && initialState !== 'ALL' ? initialState : 'IL'
  );
  const [discoverCity, setDiscoverCity] = useState('');
  const [discoverFocus, setDiscoverFocus] = useState<FocusOption>('all');
  const [discovering, setDiscovering] = useState(false);
  const [importingHrsa, setImportingHrsa] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverResult, setDiscoverResult] = useState<DiscoverResultBanner | null>(null);

  // Submit a Clinic form state
  const [showSubmit, setShowSubmit] = useState(false);
  const [subName, setSubName] = useState('');
  const [subCity, setSubCity] = useState('');
  const [subState, setSubState] = useState(initialState !== 'ALL' ? initialState : 'IL');
  const [subZip, setSubZip] = useState('');
  const [subPhone, setSubPhone] = useState('');
  const [subWebsite, setSubWebsite] = useState('');
  const [subDetails, setSubDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitDone, setSubmitDone] = useState(false);


  // Sync discoverState whenever the user filters to a specific state
  useEffect(() => {
    if (stateFilter !== 'ALL') {
      setDiscoverState(stateFilter);
      setSubState(stateFilter);
    }
  }, [stateFilter]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setIndexPage(1);
    setGridLimit(36);
  }, [stateFilter, costFilter, serviceFilter, directoryFilter, walkInOnly, openNowOnly, savedOnly, searchQuery, radiusMiles, zipInput]);

  const stateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const [code, n] of Object.entries(stats?.byState || {})) counts.set(code.toUpperCase(), n);
    return counts;
  }, [stats]);

  const availableStates = useMemo(
    () =>
      US_STATES_AZ.map((s) => ({
        ...s,
        count: stateCounts.get(s.code) ?? null,
      })),
    [stateCounts]
  );

  const coveredJurisdictionsCount = useMemo(
    () => availableStates.filter((s) => (s.count ?? 0) > 0).length,
    [availableStates]
  );

  const searchCenter = useMemo(() => {
    if (geoCoords) return geoCoords;
    const zip = zipInput.trim();
    if (!zip) return null;
    if (/^\d{5}$/.test(zip) && zctaCenter?.zip === zip) {
      return { lat: zctaCenter.lat, lng: zctaCenter.lng };
    }
    const fromZip = resolveZipCenter(zip, clinics);
    return fromZip ? { lat: fromZip.lat, lng: fromZip.lng } : null;
  }, [geoCoords, zipInput, clinics, zctaCenter]);

  const buildSearchParams = useCallback((offset: number) => {
    const params = new URLSearchParams({ limit: '200', offset: String(offset) });
    const zip = zipInput.trim();
    if (/^\d{5}$/.test(zip)) params.set('zip', zip);
    else if (zip) params.set('q', zip);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (stateFilter !== 'ALL') params.set('state', stateFilter);
    if (directoryFilter !== 'ALL') params.set('source', directoryFilter);
    if (serviceFilter !== 'All Services') params.set('service', serviceFilter);
    if (postedFeesOnly) params.set('verifiedPriceOnly', 'true');
    if (radiusMiles > 0 && searchCenter) {
      params.set('latitude', String(searchCenter.lat));
      params.set('longitude', String(searchCenter.lng));
      params.set('radiusMiles', String(radiusMiles));
    }
    return params;
  }, [zipInput, searchQuery, stateFilter, directoryFilter, serviceFilter, postedFeesOnly, radiusMiles, searchCenter]);

  // Directory search over the full dataset via official API. While a search
  // is in flight we show a skeleton keyed to the ZIP, never the seed list.
  useEffect(() => {
    setSearchLoading(true);
    setSearchError(false);
    let active = true;
    const t = setTimeout(() => {
      fetch(`/api/v1/clinics?${buildSearchParams(0)}`)
        .then((r) => (r.ok ? safeJson(r) : null))
        .then((d) => {
          if (!active) return;
          if (d && Array.isArray(d.results)) {
            setServerTotal(typeof d.total === 'number' ? d.total : d.results.length);
            setServerClinics(d.results.map(listingToClinic));
          } else {
            setServerClinics(null); setServerTotal(null); setSearchError(true);
          }
        })
        .catch(() => { if (active) { setServerClinics(null); setServerTotal(null); setSearchError(true); } })
        .finally(() => { if (active) setSearchLoading(false); });
    }, 300);
    return () => { active = false; clearTimeout(t); };
  }, [buildSearchParams, retryKey]);

  const filteredClinics = useMemo(() => {
    const now = new Date();
    const q = searchQuery.trim().toLowerCase();

    return (serverClinics ?? clinics)
      .map((c) => ({
        ...c,
        distanceMiles: searchCenter && Number.isFinite(c.lat) && Number.isFinite(c.lng)
          ? haversineMiles(searchCenter.lat, searchCenter.lng, c.lat, c.lng)
          : undefined,
      }))
      .filter((c) => {
        if (!serverClinics && stateFilter !== 'ALL' && c.state.toUpperCase() !== stateFilter) return false;
        if (costFilter !== 'all' && c.costType !== costFilter) return false;
        if (!serverClinics && serviceFilter !== 'All Services' && !c.services.includes(serviceFilter)) return false;
        if (!serverClinics && directoryFilter !== 'ALL' && (c.sourceDirectory || 'hrsa-health-centers') !== directoryFilter) return false;
        if (walkInOnly && !c.walkIn) return false;
        if (openNowOnly && !isClinicOpenNow(c.hours, now).open) return false;
        if (!serverClinics && postedFeesOnly && !c.feeSchedule) return false;
        if (savedOnly && !savedIds.includes(c.id)) return false;
        if (q) {
          if (!serverClinics) {
            const hay =
              `${c.name} ${(c as any).organization || ''} ${c.city} ${c.state} ${c.zip} ${c.neighborhood || ''} ${c.services.join(' ')} ${c.languages.join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
        }
        if (radiusMiles > 0 && searchCenter && !serverClinics &&
            typeof c.distanceMiles !== 'number') return false;
        if (!serverClinics && radiusMiles > 0 && typeof c.distanceMiles === 'number' &&
            c.distanceMiles > radiusMiles) return false;
        return true;
      })
      .sort((a, b) => {
        if (typeof a.distanceMiles === 'number' && typeof b.distanceMiles === 'number') {
          return a.distanceMiles - b.distanceMiles;
        }
        const stCmp = a.state.localeCompare(b.state);
        if (stCmp !== 0) return stCmp;
        return a.name.localeCompare(b.name);
      });
  }, [
    clinics,
    serverClinics,
    searchCenter,
    stateFilter,
    costFilter,
    serviceFilter,
    directoryFilter,
    walkInOnly,
    openNowOnly,
    postedFeesOnly,
    savedOnly,
    savedIds,
    searchQuery,
    radiusMiles,
  ]);

  const sortedIndexClinics = useMemo(() => {
    const arr = [...filteredClinics];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortCol === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortCol === 'location') {
        cmp = `${a.state} ${a.city} ${a.name}`.localeCompare(`${b.state} ${b.city} ${b.name}`);
      } else if (sortCol === 'costType') {
        cmp = a.costType.localeCompare(b.costType);
      } else if (sortCol === 'fpl') {
        cmp = a.slidingScaleMaxFpl - b.slidingScaleMaxFpl;
      } else if (sortCol === 'verified') {
        cmp = (a.lastVerifiedAt || '').localeCompare(b.lastVerifiedAt || '');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [filteredClinics, sortCol, sortDir]);

  const PAGE_SIZE = 50;
  const totalIndexPages = Math.max(1, Math.ceil(sortedIndexClinics.length / PAGE_SIZE));
  const pagedIndexClinics = useMemo(() => {
    if (showAllIndex) return sortedIndexClinics;
    const start = (indexPage - 1) * PAGE_SIZE;
    return sortedIndexClinics.slice(start, start + PAGE_SIZE);
  }, [sortedIndexClinics, indexPage, showAllIndex]);

  const visibleCardClinics = useMemo(
    () => filteredClinics.slice(0, gridLimit),
    [filteredClinics, gridLimit]
  );
  const clientFilterActive = costFilter !== 'all' || walkInOnly || openNowOnly || savedOnly;
  const totalMatching = clientFilterActive ? filteredClinics.length : (serverTotal ?? filteredClinics.length);
  const hasMoreServerPages = Boolean(serverClinics && serverTotal != null && serverClinics.length < serverTotal);
  const remainingCount = clientFilterActive
    ? Math.max(0, filteredClinics.length - visibleCardClinics.length)
    : Math.max(0, totalMatching - visibleCardClinics.length);
  const loadMore = async () => {
    const nextLimit = gridLimit + 48;
    if (nextLimit > filteredClinics.length && hasMoreServerPages && serverClinics) {
      setLoadingMore(true);
      try {
        const r = await fetch(`/api/v1/clinics?${buildSearchParams(serverClinics.length)}`);
        const d: any = r.ok ? await safeJson(r) : null;
        if (d && Array.isArray(d.results) && d.results.length > 0) {
          const seen = new Set(serverClinics.map((c) => c.id));
          setServerClinics([...serverClinics, ...d.results.map(listingToClinic).filter((c: Clinic) => !seen.has(c.id))]);
          if (typeof d.total === 'number') setServerTotal(d.total);
        }
      } catch {}
      setLoadingMore(false);
    }
    setGridLimit(nextLimit);
  };

  function toggleSort(col: SortColumn) {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  }

  function renderSortIcon(col: SortColumn) {
    if (sortCol !== col) return <ArrowUpDown className="h-3 w-3 opacity-45" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#01696f]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#01696f]" />
    );
  }

  const handleUseLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoMessage('Location lookup unavailable in this browser. Enter a ZIP or city instead.');
      return;
    }
    setGeoMessage('Finding your location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setZipInput('');
        setStateFilter('ALL');
        setRadiusMiles(25);
        setGeoMessage('Showing nearest clinics within 25 miles of your location.');
      },
      () => {
        setGeoMessage('Location access declined — enter any US ZIP, city, or select a state.');
      },
      { timeout: 6000 }
    );
  }, []);

  async function handleDiscoverMore(e: React.FormEvent) {
    e.preventDefault();
    setDiscovering(true);
    setDiscoverError(null);
    setDiscoverResult(null);

    try {
      const res = await fetch('/api/clinics/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stateCode: discoverState,
          cityQuery: discoverCity.trim(),
          focus: discoverFocus,
        }),
      });
      const data: any = (await safeJson(res)) || {};
      if (!res.ok) {
        throw new Error(data.error || 'Could not expand clinics right now.');
      }
      if (Array.isArray(data.clinics)) {
        onClinicsDiscovered(data.clinics as Clinic[]);
      }
      setDiscoverResult({
        stateCode: data.stateCode,
        stateName: data.stateName,
        cityQuery: data.cityQuery,
        addedCount: Number(data.addedCount || 0),
        discoveredCount: Number(data.discoveredCount || 0),
        sourceEngine: String(data.sourceEngine || 'Live Web Search'),
        citations: Array.isArray(data.citations) ? data.citations : [],
      });
      setStateFilter(discoverState);
      setRadiusMiles(0);
      setZipInput('');
      setGeoCoords(null);
    } catch (err) {
      setDiscoverError(err instanceof Error ? err.message : 'Unable to complete live clinic search.');
    } finally {
      setDiscovering(false);
    }
  }

  async function handleImportHrsa() {
    setImportingHrsa(true);
    setDiscoverError(null);
    setDiscoverResult(null);

    try {
      const res = await fetch('/api/clinics/import-hrsa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stateCode: discoverState,
          cityQuery: discoverCity.trim(),
          limit: 50,
        }),
      });
      const data: any = (await safeJson(res)) || {};
      if (!res.ok) {
        throw new Error(data.error || 'Could not import official HRSA clinics right now.');
      }
      if (Array.isArray(data.clinics)) {
        onClinicsDiscovered(data.clinics as Clinic[]);
      }
      setDiscoverResult({
        stateCode: data.stateCode,
        stateName: data.stateName,
        cityQuery: data.cityQuery,
        addedCount: Number(data.addedCount || 0),
        discoveredCount: Number(data.discoveredCount || 0),
        sourceEngine: String(data.sourceEngine || 'HRSA Official Data Portal (data.hrsa.gov)'),
        citations: Array.isArray(data.citations) ? data.citations : [],
      });
      if (discoverState !== 'ALL') {
        setStateFilter(discoverState);
      }
      setRadiusMiles(0);
      setZipInput('');
      setGeoCoords(null);
    } catch (err) {
      setDiscoverError(
        err instanceof Error ? err.message : 'Unable to import from HRSA data portal right now.'
      );
    } finally {
      setImportingHrsa(false);
    }
  }

  async function handleSubmitClinic(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await sendForm('Healthie new clinic submission', {
        clinic: subName, city: subCity, state: subState, zip: subZip,
        phone: subPhone, website: subWebsite, details: subDetails,
      });
      setSubmitDone(true);
      setSubName('');
      setSubCity('');
      setSubZip('');
      setSubPhone('');
      setSubWebsite('');
      setSubDetails('');
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'We could not send that.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-[#FDFBF6] py-12 lg:py-16">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Velmoraine Archive Page Header */}
        <div className="flex flex-col justify-between gap-6 border-b border-[#E2DACB] pb-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#01696f]">
              Nationwide Public Directory ·{' '}
              <span className="font-mono tabular-nums">{fmtCount(stats?.totalListings)}</span> Clinic Listings ({fmtCount(stats?.byVerificationStatus?.['verified-price'])} verified-price) Across{' '}
              <span className="font-mono tabular-nums">{stats?.byState ? coveredJurisdictionsCount : '…'}</span> States &amp; DC
            </p>
            <h1 className="mt-2 font-editorial text-4xl font-medium text-[#1B2420] sm:text-5xl">
              {viewMode === 'index'
                ? 'Nationwide Master Clinic Index'
                : 'Free & Sliding-Scale Clinic Directory'}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#52605A]">
              Search anonymously by ZIP, city, state, or care type across all 50 states and DC. Open any listing or map pin for address, phone, services and fee notes. Call before you go.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {DEV_TOOLS && (
            <button
              type="button"
              onClick={() => {
                setShowDiscover((v) => !v);
                setShowSubmit(false);
              }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                showDiscover
                  ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                  : 'border-[#01696f]/50 bg-[#E7F2F2] text-[#01696f] hover:border-[#01696f]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Live Deep Search
            </button>
            )}

            {FORMS_ENABLED && (
            <button
              type="button"
              onClick={() => {
                setShowSubmit((v) => !v);
                setShowDiscover(false);
                setSubmitDone(false);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3.5 py-2 text-xs font-medium text-[#1B2420] hover:border-[#01696f] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#01696f]" />
              Submit Clinic
            </button>
            )}

            <div className="inline-flex flex-wrap rounded-lg border border-[#E2DACB] bg-[#F5F1E7] p-1">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  viewMode === 'split'
                    ? 'bg-[#FDFBF6] text-[#1B2420] shadow-xs'
                    : 'text-[#52605A] hover:text-[#1B2420]'
                }`}
              >
                <SplitSquareHorizontal className="h-3.5 w-3.5" />
                Split Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-[#FDFBF6] text-[#1B2420] shadow-xs'
                    : 'text-[#52605A] hover:text-[#1B2420]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  viewMode === 'map'
                    ? 'bg-[#FDFBF6] text-[#1B2420] shadow-xs'
                    : 'text-[#52605A] hover:text-[#1B2420]'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Full Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode('index')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  viewMode === 'index'
                    ? 'bg-[#FDFBF6] text-[#1B2420] shadow-xs'
                    : 'text-[#52605A] hover:text-[#1B2420]'
                }`}
              >
                <TableProperties className="h-3.5 w-3.5" />
                Full Index
              </button>
            </div>
          </div>
        </div>

        {/* Live Multi-Query Deep Search & Index Expansion Bar */}
        {DEV_TOOLS && showDiscover && (
          <div className="mt-6 rounded-xl border border-[#01696f]/35 bg-[#F5F1E7] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#01696f]">
                  Live Nationwide Discovery · Auto-Indexed &amp; Deduplicated
                </p>
                <h2 className="mt-1 font-editorial text-2xl font-medium text-[#1B2420]">
                  Search &amp; Index More Verified Clinics in Any City or State
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52605A]">
                  Run a live multi-query web search across HRSA FQHCs, NAFC free clinics, dental/behavioral health centers, and 501(r) hospital charity care programs. Newly discovered clinics are immediately added to the directory and map.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDiscover(false)}
                className="text-xs text-[#52605A] underline"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={handleDiscoverMore}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12"
            >
              <div className="lg:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-[#52605A]">
                  State / Jurisdiction
                </label>
                <select
                  value={discoverState}
                  onChange={(e) => setDiscoverState(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm text-[#1B2420]"
                >
                  {availableStates.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.name}{st.count != null ? ` (${st.count.toLocaleString('en-US')} listings)` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-[#52605A]">
                  City or County (optional)
                </label>
                <input
                  type="text"
                  value={discoverCity}
                  onChange={(e) => setDiscoverCity(e.target.value)}
                  placeholder="e.g. Austin, Oakland, Newark"
                  className="min-h-[40px] w-full rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm text-[#1B2420] focus:border-[#01696f] focus:outline-none"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-[#52605A]">
                  Facility Focus
                </label>
                <select
                  value={discoverFocus}
                  onChange={(e) => setDiscoverFocus(e.target.value as FocusOption)}
                  className="min-h-[40px] w-full rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm text-[#1B2420]"
                >
                  {FOCUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-end gap-2 lg:col-span-3">
                <button
                  type="submit"
                  disabled={discovering || importingHrsa}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#01696f] px-3 py-2 text-xs font-medium text-[#FDFBF6] transition-colors hover:bg-[#015156] disabled:opacity-60 whitespace-nowrap"
                >
                  {discovering ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Searching...
                    </>
                  ) : (
                    <>
                      <Search className="h-3.5 w-3.5" />
                      Exa Web Search
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={discovering || importingHrsa}
                  onClick={handleImportHrsa}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#01696f] bg-[#FDFBF6] px-3 py-2 text-xs font-medium text-[#01696f] transition-colors hover:bg-[#E7F2F2] disabled:opacity-60 whitespace-nowrap"
                >
                  {importingHrsa ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Importing...
                    </>
                  ) : (
                    <>HRSA Import</>
                  )}
                </button>
              </div>
            </form>
            <p className="mt-2.5 text-[11px] text-[#52605A]">
              HRSA Import pulls official active Federally Qualified Health Center sites directly from{' '}
              <a
                href="https://data.hrsa.gov/data/download"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#01696f] underline underline-offset-2"
              >
                data.hrsa.gov
              </a>
              .
            </p>

            {discoverError && (
              <div className="mt-4 rounded-lg border border-[#A85C2A]/30 bg-[#F8EFE8] px-4 py-3 text-xs text-[#A85C2A]">
                {discoverError}
              </div>
            )}

            {discoverResult && (
              <div className="mt-4 rounded-lg border border-[#01696f]/30 bg-[#FDFBF6] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#01696f]">
                    <CheckCircle2 className="h-4 w-4" />
                    Indexed{' '}
                    <strong className="font-mono tabular-nums">{discoverResult.addedCount}</strong>{' '}
                    new clinic{discoverResult.addedCount === 1 ? '' : 's'} ({discoverResult.discoveredCount} verified) in{' '}
                    {discoverResult.cityQuery
                      ? `${discoverResult.cityQuery}, ${discoverResult.stateName}`
                      : discoverResult.stateName}
                  </span>
                  <span className="text-[#52605A]">Source: {discoverResult.sourceEngine}</span>
                </div>

                {discoverResult.citations.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-[#E2DACB]/80 pt-2.5 text-[11px] text-[#52605A]">
                    <span className="font-medium text-[#1B2420]">Verified Sources:</span>
                    {discoverResult.citations.slice(0, 6).map((cite, idx) => {
                      const safeUrl = safeHttpUrl(cite.url);
                      if (!safeUrl) return null;
                      return (
                        <a
                          key={`${safeUrl}-${idx}`}
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#01696f] hover:underline"
                        >
                          <span className="max-w-[200px] truncate">{cite.title || safeUrl}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Optional Community Submit a Clinic Panel */}
        {FORMS_ENABLED && showSubmit && (
          <div className="mt-6 rounded-xl border border-[#E2DACB] bg-[#F5F1E7] p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-medium text-[#1B2420]">
                Submit a Free or Sliding-Scale Clinic
              </h2>
              <button
                type="button"
                onClick={() => setShowSubmit(false)}
                className="text-xs text-[#52605A] underline"
              >
                Close
              </button>
            </div>
            {submitDone ? (
              <p className="mt-3 inline-flex items-center gap-2 text-sm text-[#01696f]">
                <CheckCircle2 className="h-4 w-4" />
                Thank you. Your clinic details were sent for review.
              </p>
            ) : (
              <form
                onSubmit={handleSubmitClinic}
                className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
              >
                <input
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Clinic Name"
                  className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm"
                />
                <input
                  required
                  value={subCity}
                  onChange={(e) => setSubCity(e.target.value)}
                  placeholder="City"
                  className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={subState}
                    onChange={(e) => setSubState(e.target.value)}
                    className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-2.5 py-2 text-sm"
                  >
                    {US_STATES_AZ.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    value={subZip}
                    onChange={(e) => setSubZip(e.target.value)}
                    placeholder="ZIP"
                    className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <input
                  value={subPhone}
                  onChange={(e) => setSubPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm"
                />
                <input
                  value={subWebsite}
                  onChange={(e) => setSubWebsite(e.target.value)}
                  placeholder="Website URL"
                  className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm"
                />
                <input
                  required
                  value={subDetails}
                  onChange={(e) => setSubDetails(e.target.value)}
                  placeholder="Services, hours, and sliding-scale eligibility"
                  className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm"
                />
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[#01696f] px-4 py-2 text-xs font-medium text-[#FDFBF6] hover:bg-[#015156]"
                  >
                    {submitting ? 'Submitting...' : 'Submit for Verification'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Filter Bar */}
        <div className="mt-8 space-y-4 rounded-xl border border-[#E2DACB] bg-[#F5F1E7]/75 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="flex gap-2 lg:col-span-2">
              <input
                type="text"
                value={zipInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setZipInput(val);
                  setGeoCoords(null);
                  if (val.trim().length >= 3 && radiusMiles === 0) {
                    setRadiusMiles(25);
                  } else if (!val.trim()) {
                    setRadiusMiles(0);
                  }
                }}
                placeholder={es ? "Código postal o ciudad (ej. 60607, Austin)" : "ZIP or city (e.g. 60607, Austin)"}
                className="min-w-0 flex-1 rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 font-mono text-xs tabular-nums text-[#1B2420] focus:border-[#01696f] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleUseLocation}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-xs font-medium text-[#1B2420] hover:border-[#01696f] whitespace-nowrap"
              >
                <Crosshair className="h-3.5 w-3.5 text-[#01696f]" />
                Near Me
              </button>
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={es ? "Clínica, barrio o idioma..." : "Clinic, neighborhood, or language..."}
              className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm text-[#1B2420] focus:border-[#01696f] focus:outline-none"
            />

            <select
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setRadiusMiles(0);
                setZipInput('');
                setGeoCoords(null);
              }}
              aria-label="Filter by state"
              className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm text-[#1B2420]"
            >
              <option value="ALL">All 50 States &amp; DC ({fmtCount(stats?.totalListings)})</option>
              {availableStates.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.name}{st.count != null ? ` (${st.count.toLocaleString('en-US')})` : ''}
                </option>
              ))}
            </select>

            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              aria-label="Filter by service"
              className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm text-[#1B2420]"
            >
              {SERVICE_OPTIONS.map((svc) => (
                <option key={svc} value={svc}>
                  {svc}
                </option>
              ))}
            </select>

            <select
              value={directoryFilter}
              onChange={(e) => setDirectoryFilter(e.target.value)}
              aria-label="Filter by directory source"
              className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 text-sm text-[#1B2420]"
            >
              <option value="ALL">All directories</option>
              <option value="hrsa-health-centers">HRSA Health Centers</option>
              <option value="ryan-white">Ryan White HIV Care</option>
              <option value="title-x">Title X Family Planning</option>
              <option value="dental-schools-ipeds">Dental Schools</option>
              <option value="ihs">Indian Health Service</option>
            </select>

            <select
              value={radiusMiles}
              onChange={(e) => setRadiusMiles(Number(e.target.value))}
              aria-label="Filter by distance radius"
              className="rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 py-2 font-mono text-xs text-[#1B2420]"
            >
              <option value={0}>All Nationwide / State</option>
              <option value={5}>Within 5 mi</option>
              <option value={10}>Within 10 mi</option>
              <option value={25}>Within 25 mi</option>
              <option value={50}>Within 50 mi</option>
              <option value={100}>Within 100 mi</option>
            </select>
          </div>

          {geoMessage && <p className="text-xs text-[#52605A]">{geoMessage}</p>}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All Care Types'],
                  ['free', 'Free Clinic ($0)'],
                  ['sliding_scale', 'Sliding-Scale FQHC'],
                  ['charity_care', 'Hospital Charity Care'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCostFilter(key)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    costFilter === key
                      ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                      : 'border-[#E2DACB] bg-[#FDFBF6] text-[#52605A] hover:text-[#1B2420]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setWalkInOnly((v) => !v)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  walkInOnly
                    ? 'border-[#1B2420] bg-[#1B2420] text-[#FDFBF6]'
                    : 'border-[#E2DACB] bg-[#FDFBF6] text-[#52605A] hover:text-[#1B2420]'
                }`}
              >
                Walk-In
              </button>
              <button
                type="button"
                onClick={() => setPostedFeesOnly((v) => !v)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  postedFeesOnly
                    ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                    : 'border-[#E2DACB] bg-[#FDFBF6] text-[#52605A] hover:text-[#1B2420]'
                }`}
              >
                Posted Fee Table
              </button>
              <button
                type="button"
                onClick={() => setSavedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  savedOnly
                    ? 'border-[#01696f] bg-[#E7F2F2] text-[#01696f]'
                    : 'border-[#E2DACB] bg-[#FDFBF6] text-[#52605A] hover:text-[#1B2420]'
                }`}
              >
                <Bookmark className="h-3 w-3" />
                Saved ({savedIds.length})
              </button>
            </div>
          </div>
        </div>

        {/* Results Count */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605A]">
          <span aria-live="polite">
            {searchLoading ? (
              <span role="status">{es ? 'Buscando clínicas' : 'Searching clinics'}{zipInput.trim() ? ` ${es ? 'cerca de' : 'near'} ${zipInput.trim()}` : ''}…</span>
            ) : (
              <>
                {es ? 'Mostrando' : 'Showing'}{' '}
                <strong className="font-mono tabular-nums text-[#1B2420]">{(viewMode === 'index' ? pagedIndexClinics.length : viewMode === 'map' ? filteredClinics.length : visibleCardClinics.length).toLocaleString('en-US')}</strong>{' '}
                {es ? 'de' : 'of'} {totalMatching.toLocaleString('en-US')} {es ? 'listados' : 'listings'}
                {zipInput.trim() && radiusMiles > 0 && searchCenter
                  ? ` ${es ? 'dentro de' : 'within'} ${radiusMiles} ${es ? 'millas de' : 'miles of'} ${zipInput.trim()}`
                  : stateFilter !== 'ALL'
                    ? ` ${es ? 'en' : 'in'} ${US_STATES_AZ.find((s) => s.code === stateFilter)?.name || stateFilter}`
                    : ` ${es ? 'en todo el país' : 'nationwide'}`}
              </>
            )}
          </span>

          <div className="flex flex-wrap items-center gap-4">
            {DEV_TOOLS && !showDiscover && (
              <button
                type="button"
                onClick={() => setShowDiscover(true)}
                className="text-[#01696f] hover:underline underline-offset-4"
              >
                Need more clinics in this area? Run live search →
              </button>
            )}
            {(searchQuery ||
              zipInput ||
              geoCoords ||
              costFilter !== 'all' ||
              serviceFilter !== 'All Services' ||
              walkInOnly ||
              openNowOnly ||
              postedFeesOnly ||
              savedOnly ||
              stateFilter !== 'ALL' ||
              radiusMiles > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setZipInput('');
                  setGeoCoords(null);
                  setGeoMessage(null);
                  setCostFilter('all');
                  setServiceFilter('All Services');
                  setWalkInOnly(false);
                  setOpenNowOnly(false);
                  setPostedFeesOnly(false);
                  setSavedOnly(false);
                  setStateFilter('ALL');
                  setRadiusMiles(0);
                }}
                className="text-[#01696f] underline underline-offset-4"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {searchLoading ? (
          <div role="status" aria-label={es ? 'Cargando clínicas' : 'Loading clinics'} className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0,1,2,3,4,5].map((i) => (
              <div key={i} className="animate-pulse rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
                <div className="h-3 w-24 rounded bg-[#E2DACB]" />
                <div className="mt-4 h-6 w-4/5 rounded bg-[#E2DACB]" />
                <div className="mt-3 h-3 w-3/5 rounded bg-[#E2DACB]" />
                <div className="mt-6 h-3 w-2/5 rounded bg-[#E2DACB]" />
              </div>
            ))}
            <span className="sr-only">{es ? 'Buscando clínicas' : 'Searching clinics'}{zipInput.trim() ? ` ${zipInput.trim()}` : ''}</span>
          </div>
        ) : searchError ? (
          <div role="alert" className="mt-6 rounded-xl border border-[#E2DACB] bg-[#F5F1E7]/70 p-10 text-center">
            <h2 className="font-editorial text-3xl font-medium text-[#1B2420]">{es ? 'La búsqueda no está disponible' : 'Search is unavailable right now'}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#52605A]">{es ? 'No pudimos cargar clínicas. Inténtelo de nuevo.' : 'We could not load clinics for this search. Please try again.'}</p>
            <button type="button" onClick={() => setRetryKey((n) => n + 1)} className="mt-5 rounded-lg bg-[#01696f] px-4 py-2 text-xs font-medium text-[#FDFBF6]">{es ? 'Reintentar' : 'Retry search'}</button>
          </div>
        ) : filteredClinics.length === 0 ? (
          <div className="mt-6 rounded-xl border border-[#E2DACB] bg-[#F5F1E7]/70 p-10 text-center">
            <h2 className="font-editorial text-3xl font-medium text-[#1B2420]">
              No clinics match this radius and filter set
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#52605A]">
              Expand to nationwide results, clear filters.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setRadiusMiles(0);
                  setOpenNowOnly(false);
                  setSavedOnly(false);
                  setWalkInOnly(false);
                  setZipInput('');
                  setGeoCoords(null);
                }}
                className="rounded-lg bg-[#01696f] px-4 py-2 text-xs font-medium text-[#FDFBF6] hover:bg-[#015156]"
              >
                Show All Verified Clinics
              </button>
              {DEV_TOOLS && (
<button
                type="button"
                onClick={() => setShowDiscover(true)}
                className="rounded-lg border border-[#01696f] bg-[#FDFBF6] px-4 py-2 text-xs font-medium text-[#01696f] hover:bg-[#E7F2F2]"
              >
                Run Live Deep Search
              </button>
)}
            </div>
          </div>
        ) : viewMode === 'index' ? (
          /* Museum-Grade Nationwide Catalog Index View */
          <div className="mt-6 space-y-4">
            {/* Compact A–Z State Quick-Jump Bar */}
            <div className="rounded-xl border border-[#E2DACB] bg-[#F5F1E7]/65 p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52605A]">
                <span className="font-medium text-[#1B2420]">
                  Jump by State (A–Z · 50 States &amp; DC)
                </span>
                <span className="font-mono tabular-nums">
                  {fmtCount(stats?.totalListings)} master records indexed
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setStateFilter('ALL');
                    setRadiusMiles(0);
                  }}
                  className={`rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                    stateFilter === 'ALL'
                      ? 'bg-[#1B2420] text-[#FDFBF6]'
                      : 'bg-[#FDFBF6] text-[#52605A] hover:text-[#1B2420]'
                  }`}
                >
                  ALL
                </button>
                {availableStates.map((st) => (
                  <button
                    key={st.code}
                    type="button"
                    title={`${st.name}: ${st.count != null ? st.count.toLocaleString('en-US') : '…'} listings`}
                    onClick={() => {
                      setStateFilter(st.code);
                      setRadiusMiles(0);
                      setZipInput('');
                      setGeoCoords(null);
                    }}
                    className={`rounded px-2 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                      stateFilter === st.code
                        ? 'bg-[#01696f] text-[#FDFBF6]'
                        : 'bg-[#FDFBF6] text-[#52605A] hover:bg-[#E7F2F2] hover:text-[#01696f]'
                    }`}
                  >
                    {st.code}
                  </button>
                ))}
              </div>
            </div>

            {/* Sortable Master Index Table */}
            <div className="overflow-hidden rounded-xl border border-[#E2DACB] bg-[#FDFBF6]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E2DACB] bg-[#F5F1E7]/85 text-[11px] font-semibold text-[#52605A]">
                      <th className="py-3 pl-5 pr-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('name')}
                          className="inline-flex items-center gap-1 hover:text-[#1B2420]"
                        >
                          Clinic / Health System
                          {renderSortIcon('name')}
                        </button>
                      </th>
                      <th className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('location')}
                          className="inline-flex items-center gap-1 hover:text-[#1B2420]"
                        >
                          City / State
                          {renderSortIcon('location')}
                        </button>
                      </th>
                      <th className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('costType')}
                          className="inline-flex items-center gap-1 hover:text-[#1B2420]"
                        >
                          Care Type
                          {renderSortIcon('costType')}
                        </button>
                      </th>
                      <th className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('fpl')}
                          className="inline-flex items-center gap-1 hover:text-[#1B2420]"
                        >
                          Max FPL
                          {renderSortIcon('fpl')}
                        </button>
                      </th>
                      <th className="px-3 py-3">Key Services</th>
                      <th className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('verified')}
                          className="inline-flex items-center gap-1 hover:text-[#1B2420]"
                        >
                          Verified
                          {renderSortIcon('verified')}
                        </button>
                      </th>
                      <th className="py-3 pl-3 pr-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DACB]/75 text-sm">
                    {pagedIndexClinics.map((clinic) => {
                      const isSaved = savedIds.includes(clinic.id);
                      const costLabel = kindLabel(clinic);

                      return (
                        <tr
                          key={clinic.id}
                          onClick={() => onOpenClinic(clinic)}
                          className="group cursor-pointer transition-colors hover:bg-[#F5F1E7]/75"
                        >
                          <td className="py-3.5 pl-5 pr-3 align-top">
                            <div className="font-editorial text-lg font-medium leading-snug text-[#1B2420] group-hover:text-[#01696f]">
                              {clinic.name}
                            </div>
                            <div className="mt-0.5 text-xs text-[#52605A]">
                              {clinic.phone}
                              {clinic.walkIn ? ' · Walk-in accepted' : ''}
                              {clinic.feeSchedule ? ' · Posted fee schedule' : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top text-xs text-[#1B2420] whitespace-nowrap">
                            <div>
                              {clinic.city}, <strong className="font-mono">{clinic.state}</strong>
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#52605A]">
                              {clinic.zip}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top text-xs whitespace-nowrap">
                            <span
                              className={`font-medium ${
                                clinic.costType === 'charity_care'
                                  ? 'text-[#A85C2A]'
                                  : 'text-[#01696f]'
                              }`}
                            >
                              {costLabel}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 align-top font-mono text-xs tabular-nums text-[#1B2420] whitespace-nowrap">
                            {clinic.slidingScaleMaxFpl > 0 ? `≤${clinic.slidingScaleMaxFpl}%` : 'Call'}
                          </td>
                          <td className="max-w-[230px] px-3 py-3.5 align-top text-xs text-[#52605A]">
                            <div className="truncate">{clinic.services.slice(0, 3).join(' · ')}</div>
                          </td>
                          <td className="px-3 py-3.5 align-top font-mono text-xs tabular-nums text-[#52605A] whitespace-nowrap">
                            {clinic.lastVerifiedAt || '—'}
                          </td>
                          <td className="py-3.5 pl-3 pr-5 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2.5">
                              <button
                                type="button"
                                aria-label={isSaved ? 'Remove saved clinic' : 'Save clinic'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleSave(clinic.id);
                                }}
                                className={
                                  isSaved
                                    ? 'text-[#01696f]'
                                    : 'text-[#52605A]/50 hover:text-[#01696f]'
                                }
                              >
                                <Bookmark
                                  className="h-4 w-4"
                                  fill={isSaved ? 'currentColor' : 'none'}
                                />
                              </button>
                              <span className="text-xs font-medium text-[#01696f] group-hover:underline">
                                Open →
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Index Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DACB] bg-[#F5F1E7]/65 px-5 py-3 text-xs text-[#52605A]">
                <span className="font-mono tabular-nums">
                  {showAllIndex
                    ? `Showing all ${sortedIndexClinics.length} records`
                    : `Showing ${(indexPage - 1) * PAGE_SIZE + 1}–${Math.min(
                        indexPage * PAGE_SIZE,
                        sortedIndexClinics.length
                      )} of ${sortedIndexClinics.length} records`}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {!showAllIndex && totalIndexPages > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={indexPage <= 1}
                        onClick={() => setIndexPage((p) => Math.max(1, p - 1))}
                        className="rounded-md border border-[#E2DACB] bg-[#FDFBF6] px-3 py-1.5 text-xs font-medium text-[#1B2420] disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <span className="px-1 font-mono tabular-nums">
                        Page {indexPage} / {totalIndexPages}
                      </span>
                      <button
                        type="button"
                        disabled={indexPage >= totalIndexPages}
                        onClick={() => setIndexPage((p) => Math.min(totalIndexPages, p + 1))}
                        className="rounded-md border border-[#E2DACB] bg-[#FDFBF6] px-3 py-1.5 text-xs font-medium text-[#1B2420] disabled:opacity-40"
                      >
                        Next
                      </button>
                    </>
                  )}
                  {sortedIndexClinics.length > PAGE_SIZE && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAllIndex((v) => !v);
                        setIndexPage(1);
                      }}
                      className="rounded-md border border-[#01696f]/40 bg-[#FDFBF6] px-3 py-1.5 text-xs font-medium text-[#01696f] hover:border-[#01696f]"
                    >
                      {showAllIndex ? 'Paginate (50/page)' : `Show All (${sortedIndexClinics.length})`}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Split Map / Listings Grid / Full Map Views */
          <div
            className={`mt-6 grid grid-cols-1 gap-6 ${
              viewMode === 'split' ? 'lg:grid-cols-12' : ''
            }`}
          >
            {viewMode !== 'map' && (
              <div className={viewMode === 'split' ? 'lg:col-span-6' : ''}>
                <div
                  className={
                    viewMode === 'split'
                      ? 'space-y-4 lg:max-h-[640px] lg:overflow-y-auto lg:pr-1'
                      : 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3'
                  }
                >
                  {visibleCardClinics.map((clinic) => {
                    const openStatus = isClinicOpenNow(clinic.hours);
                    const isSaved = savedIds.includes(clinic.id);
                    const costLabel = kindLabel(clinic);

                    return (
                      <article
                        key={clinic.id}
                        onMouseEnter={() => setHighlightedId(clinic.id)}
                        onClick={() => onOpenClinic(clinic)}
                        className={`group flex cursor-pointer flex-col justify-between rounded-xl border bg-[#FDFBF6] p-6 transition-transform duration-150 hover:-translate-y-0.5 ${
                          highlightedId === clinic.id
                            ? 'border-[#01696f]'
                            : 'border-[#E2DACB] hover:border-[#01696f]/60'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-[#52605A]">
                            <div className="truncate">
                              <span className="font-medium text-[#01696f]">{costLabel}</span>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {clinic.slidingScaleMaxFpl > 0 ? `≤${clinic.slidingScaleMaxFpl}% FPL` : 'Call'}
                              </span>
                              {clinic.feeSchedule && (
                                <>
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  <span className="font-medium text-[#1B2420]">Posted fees</span>
                                </>
                              )}
                              {typeof clinic.distanceMiles === 'number' && (
                                <>
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {clinic.approximateLocation ? '~' : ''}{clinic.distanceMiles} mi
                                  </span>
                                </>
                              )}
                            </div>
                            <button
                              type="button"
                              aria-label={isSaved ? 'Remove saved clinic' : 'Save clinic'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleSave(clinic.id);
                              }}
                              className={`shrink-0 p-1 ${
                                isSaved
                                  ? 'text-[#01696f]'
                                  : 'text-[#52605A]/50 hover:text-[#01696f]'
                              }`}
                            >
                              <Bookmark
                                className="h-4 w-4"
                                fill={isSaved ? 'currentColor' : 'none'}
                              />
                            </button>
                          </div>

                          <h2 className="mt-2 font-editorial text-2xl font-medium leading-snug text-[#1B2420] group-hover:text-[#01696f]">
                            {clinic.name}
                          </h2>

                          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#52605A]">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#01696f]" />
                            <span>
                              {clinic.address}, {clinic.city}, {clinic.state} {clinic.zip}
                            </span>
                          </p>

                          <p className="mt-3 text-sm leading-relaxed text-[#1B2420]/90">
                            {clinic.feeSummary}
                          </p>
                        </div>

                        <div className="mt-5 border-t border-[#E2DACB]/80 pt-3.5">
                          <div className="truncate text-xs text-[#52605A]">
                            {clinic.services.slice(0, 4).join(' · ')}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-xs">
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                openStatus.open ? 'text-[#01696f]' : 'text-[#A85C2A]'
                              }`}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              {openStatus.label}
                            </span>
                            <span className="font-medium text-[#01696f] group-hover:underline">
                              Open clinic page →
                            </span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {(remainingCount > 0 || hasMoreServerPages) && (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={loadMore}
                      disabled={loadingMore}
                      className="rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-4 py-2 text-xs font-medium text-[#1B2420] hover:border-[#01696f]"
                    >
                      {loadingMore ? (es ? 'Cargando…' : 'Loading…') : `${es ? 'Cargar más clínicas' : 'Load More Clinics'} (${remainingCount.toLocaleString('en-US')} ${es ? 'restantes' : 'remaining'})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('index')}
                      className="rounded-lg border border-[#01696f]/40 bg-[#FDFBF6] px-4 py-2 text-xs font-medium text-[#01696f] hover:border-[#01696f]"
                    >
                      Open Full Master Index Table
                    </button>
                  </div>
                )}
              </div>
            )}

            {viewMode !== 'grid' && (
              <div
                className={
                  viewMode === 'split' ? 'lg:col-span-6 lg:sticky lg:top-20 self-start' : ''
                }
              >
                <ClinicMap
                  clinics={filteredClinics}
                  selectedClinicId={highlightedId}
                  centerCoords={searchCenter}
                  onSelectClinic={onOpenClinic}
                  heightClass={viewMode === 'map' ? 'h-[620px]' : 'h-[580px]'}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

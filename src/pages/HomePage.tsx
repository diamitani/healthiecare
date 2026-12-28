import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  Clock,
  Crosshair,
  MapPin,
  Search,
} from 'lucide-react';
import { isClinicOpenNow } from '../lib/eligibility.ts';
import { sendForm } from '../lib/forms.ts';
import { FORMS_ENABLED } from '../lib/flags.ts';
import { kindLabel } from '../lib/labels.ts';
import type { Clinic } from '../types/healthie.ts';
import { fmtCount, useDirectoryStats } from '../lib/useDirectoryStats.ts';
import { safeJson } from '../lib/fetchJson.ts';
import type { Lang } from '../lib/i18n.ts';

const HERO_IMG = '/src/assets/images/hero_chicago_clinic_architecture_1797828292207.jpg';
const CONSULT_IMG = '/src/assets/images/care_navigation_consultation_1797828292604.jpg';
const EXTERIOR_IMG = '/src/assets/images/chicago_community_wellness_1797828294422.jpg';

export type PageRoute =
  | 'home'
  | 'clinics'
  | 'clinic_detail'
  | 'charity_care'
  | 'insurance'
  | 'states';

interface HomePageProps {
  lang?: Lang;
  clinics: Clinic[];
  savedIds: string[];
  onNavigate: (
    page: PageRoute,
    opts?: {
      zip?: string;
      clinicSlug?: string;
      stateCode?: string;
      viewMode?: 'split' | 'grid' | 'map' | 'index';
    }
  ) => void;
  onToggleSave: (clinicId: string) => void;
}

const HOME_FAQS = [
  {
    q: 'Do I need insurance or an account to use Healthie?',
    a: 'No. Every clinic listing, map pin, charity care guide, and insurance marketplace listing is completely free and anonymous. No login is required.',
  },
  {
    q: 'What is the difference between a Free Clinic, an FQHC, and Hospital Charity Care?',
    a: 'Free Clinics provide $0 care for uninsured neighbors meeting income limits (typically up to 200%–250% FPL). Federally Qualified Health Centers (FQHCs) offer sliding-scale fees based on family size and income—often $0–$25—and never turn patients away for inability to pay. Nonprofit and university hospitals offer 501(r) Charity Care that can forgive 50%–100% of emergency and inpatient bills.',
  },
  {
    q: 'How are clinic hours and eligibility rules kept up to date?',
    a: 'Listings come from public sources such as HRSA, the Indian Health Service, Title X and Ryan White directories, and show a source. Hours, fees and openings change, so call before you go.',
  },
];

export default function HomePage({
  lang = 'en',
  clinics,
  savedIds,
  onNavigate,
  onToggleSave,
}: HomePageProps) {
  const [heroZip, setHeroZip] = useState('');
  const [calc, setCalc] = useState({ householdSize: '2', annualIncomeUsd: '30000' });
  const [calcResult, setCalcResult] = useState<any>(null);
  const [calcState, setCalcState] = useState<'idle' | 'sending' | 'error'>('idle');
  const submitCalculator = async (e: React.FormEvent) => {
    e.preventDefault(); setCalcState('sending');
    try {
      const res = await fetch('/api/v1/calculator', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ householdSize: Number(calc.householdSize), annualIncomeUsd: Number(calc.annualIncomeUsd) }) });
      const data: any = await safeJson(res);
      if (res.ok && data?.band) { setCalcResult(data); setCalcState('idle'); } else setCalcState('error');
    } catch { setCalcState('error'); }
  };
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [waitlist, setWaitlist] = useState({ name: '', email: '', phone: '', interest: 'Finding affordable care', consent: false });
  const [waitlistState, setWaitlistState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const submitWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waitlist.consent || !waitlist.email.includes('@')) { setWaitlistState('error'); return; }
    setWaitlistState('sending');
    try {
      await sendForm('Healthie waitlist signup', {
        name: waitlist.name || 'not given', email: waitlist.email, phone: waitlist.phone || 'not given',
        interest: waitlist.interest, consent: 'yes',
      });
      setWaitlistState('done');
    } catch { setWaitlistState('error'); }
  };
  const [imgErr, setImgErr] = useState<Record<string, boolean>>({});
  const stats = useDirectoryStats();
  const es = lang === 'es';
  const L = es ? {
    kicker: 'Los 50 estados y DC · Directorio público de clínicas de bajo costo',
    h1: 'Encuentre atención médica gratuita y a bajo costo cerca de usted',
    sub: 'Healthie ayuda a cualquier persona a encontrar atención asequible en clínicas gratuitas, centros con escala móvil de tarifas y hospitales con ayuda financiera.',
    zipPh: 'Ingrese código postal o ciudad (ej. 60607, Atlanta)...',
    search: 'Buscar clínicas', fullIndex: 'Índice completo',
    calcH: 'Calculadora de pago: ¿cuánto pagaría realmente?',
    calcSub: 'Estime su nivel de tarifa según el tamaño del hogar y los ingresos. Gratis, sin cuenta, sin información de salud.',
    household: 'Tamaño del hogar', income: 'Ingreso anual (USD)', calcBtn: 'Estimar cuánto pagaría', calculating: 'Calculando...',
    listings: 'clínicas en todo el país', verified: 'listados con precios verificados publicados',
  } : {
    kicker: 'All 50 States & DC · Public Safety-Net Directory',
    h1: 'Find Free and affordable health care near you',
    sub: 'Healthie allows anyone to find affordable health care through its directory of free clinics, sliding-scale facilities, and Charity Care hospital systems.',
    zipPh: 'Enter ZIP or city (e.g. 60607, Atlanta, 90405)...',
    search: 'Search Clinics', fullIndex: 'Full Index',
    calcH: 'Pay calculator: what would you actually pay?',
    calcSub: 'Estimate your sliding-scale band from household size and income. Free, no account, no health information.',
    household: 'Household size', income: 'Annual income (USD)', calcBtn: 'Estimate what I would pay', calculating: 'Calculating...',
    listings: 'Clinic listings nationwide', verified: 'listings with verified posted prices',
  };
  const totalListings = stats?.totalListings;
  const verifiedPrice = stats?.byVerificationStatus?.['verified-price'];

  // Feature 6 diverse verified clinics (free clinics, FQHCs, and hospital charity care)
  const featuredClinics = clinics.slice(0, 6);

  function handleHeroSearch(e: React.FormEvent) {
    e.preventDefault();
    onNavigate('clinics', { zip: heroZip.trim() });
  }

  return (
    <div>
      {/* Velmoraine Editorial Hero */}
      <section className="border-b border-[#E2DACB] py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="text-xs font-medium text-[#01696f]">
                  {L.kicker}
                </p>
                <h1 className="mt-3 font-editorial text-5xl font-medium leading-[1.03] tracking-tight text-[#1B2420] sm:text-6xl">
                  {L.h1}
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-[#52605A]">
                  {L.sub}
                </p>
              </div>

              <form
                onSubmit={handleHeroSearch}
                className="mt-8 rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-3"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52605A]" />
                    <input
                      type="text"
                      value={heroZip}
                      onChange={(e) => setHeroZip(e.target.value)}
                      placeholder={L.zipPh}
                      aria-label="Search clinics by ZIP code"
                      className="min-h-[44px] w-full rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/70 pl-10 pr-3 font-mono text-sm tabular-nums text-[#1B2420] placeholder:font-sans placeholder:text-[#52605A]/70 focus:border-[#01696f] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('clinics', { viewMode: 'index' })}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3.5 text-xs font-medium text-[#1B2420] transition-colors hover:border-[#01696f] whitespace-nowrap"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-[#01696f]" />
                    {L.fullIndex}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#01696f] px-5 text-sm font-medium text-[#FDFBF6] transition-colors hover:bg-[#015156] whitespace-nowrap"
                  >
                    {L.search}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>

              {/* Pay calculator: calculator-first, above the fold */}
              <form id="pay-calculator" onSubmit={submitCalculator} className="mt-4 rounded-xl border-2 border-[#01696f]/50 bg-[#E7F2F2] p-4">
                <h2 className="font-editorial text-2xl font-medium text-[#1B2420]">{L.calcH}</h2>
                <p className="mt-1 text-sm text-[#52605A]">{L.calcSub}</p>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <label className="text-xs font-medium text-[#1B2420]">{L.household}
                    <input required type="number" min="1" max="20" inputMode="numeric" value={calc.householdSize} onChange={(e) => setCalc({ ...calc, householdSize: e.target.value })} className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2DACB] bg-white px-3 text-sm" /></label>
                  <label className="text-xs font-medium text-[#1B2420]">{L.income}
                    <input required type="number" min="0" inputMode="numeric" value={calc.annualIncomeUsd} onChange={(e) => setCalc({ ...calc, annualIncomeUsd: e.target.value })} className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2DACB] bg-white px-3 text-sm" /></label>
                </div>
                <button type="submit" disabled={calcState === 'sending'} className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#01696f] px-5 text-sm font-medium text-[#FDFBF6] hover:bg-[#015156] disabled:opacity-60">
                  {calcState === 'sending' ? L.calculating : L.calcBtn} <ArrowRight className="h-4 w-4" />
                </button>
                {calcState === 'error' && <p className="mt-2 text-xs text-red-700">Calculator unavailable right now. Search clinics above; sliding-scale clinics never turn you away for inability to pay.</p>}
                {calcResult && (
                  <div className="mt-3 rounded-lg bg-white/80 p-3 text-sm text-[#1B2420]" aria-live="polite">
                    <p className="font-medium">You are at {calcResult.percentFpl}% of the 2026 federal poverty guideline.</p>
                    <p className="mt-1">{calcResult.band}</p>
                    <p className="mt-2 text-xs text-[#52605A]">Bring: {(calcResult.documentsToBring || []).join(' · ')}</p>
                    <p className="mt-1 text-xs text-[#52605A]">{calcResult.disclaimer}</p>
                    <button type="button" onClick={() => onNavigate('clinics', { zip: heroZip.trim() || '60607' })} className="mt-2 text-xs font-semibold text-[#01696f] hover:underline">Find clinics near {heroZip.trim() || 'you'} →</button>
                  </div>
                )}
              </form>
            </div>

            <div className="flex flex-col lg:col-span-6">
              <div className="relative flex-1 overflow-hidden rounded-xl border border-[#E2DACB] bg-[#E8E1D3]">
                {!imgErr.hero ? (
                  <img
                    src={HERO_IMG}
                    alt="Sunlit modern community health center atrium with warm limestone walls, oak benches, and deep teal accents"
                    referrerPolicy="no-referrer"
                    onError={() => setImgErr((p) => ({ ...p, hero: true }))}
                    className="aspect-[16/10] w-full object-cover lg:h-full lg:aspect-auto"
                  />
                ) : (
                  <div className="flex aspect-[16/10] items-center justify-center bg-[#E7F2F2] p-8 text-center lg:h-full">
                    <span className="font-editorial text-2xl text-[#01696f]">
                      Healthie Community Care
                    </span>
                  </div>
                )}
              </div>
              <p className="mt-2.5 font-editorial text-xs italic text-[#52605A]">
                Fig. 1 — Free clinics, sliding-scale health centers, and academic hospital charity care in one nationwide guide.
              </p>
            </div>
          </div>

          {/* 4-Column Full-Width Editorial Metric Strip */}
          <div className="mt-12 grid grid-cols-2 divide-y divide-[#E2DACB] border-y border-[#E2DACB] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="py-5 sm:pr-6">
              <div className="font-mono text-2xl font-medium tabular-nums text-[#1B2420]" aria-live="polite">
                {totalListings == null ? <span role="status" aria-label="Loading clinic counts" className="inline-block h-7 w-28 animate-pulse rounded bg-[#E2DACB] align-middle" /> : fmtCount(totalListings)}
              </div>
              <div className="mt-1 text-xs text-[#52605A]">{L.listings} · {verifiedPrice == null ? <span role="status" aria-label="Loading verified price count" className="inline-block h-3 w-10 animate-pulse rounded bg-[#E2DACB] align-middle" /> : fmtCount(verifiedPrice)} {L.verified}</div>
            </div>
            <div className="py-5 sm:px-6">
              <div className="font-mono text-2xl font-medium tabular-nums text-[#01696f]">
                50 States + DC
              </div>
              <div className="mt-1 text-xs text-[#52605A]">A–Z clinic &amp; coverage index</div>
            </div>
            <div className="py-5 sm:px-6">
              <div className="font-mono text-2xl font-medium tabular-nums text-[#1B2420]">
                501(r) Care
              </div>
              <div className="mt-1 text-xs text-[#52605A]">University &amp; nonprofit hospital relief</div>
            </div>
            <div className="py-5 sm:pl-6">
              <div className="font-mono text-2xl font-medium tabular-nums text-[#1B2420]">
                Zero Login
              </div>
              <div className="mt-1 text-xs text-[#52605A]">Free OpenStreetMap &amp; anonymous search</div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Directory Listings (Velmoraine "Featured Properties" Showcase) */}
      <section className="border-b border-[#E2DACB] bg-[#FDFBF6] py-16 lg:py-22">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium text-[#01696f]">Featured Directory Listings</p>
              <h2 className="mt-1.5 font-editorial text-4xl font-medium text-[#1B2420] sm:text-5xl">
                Verified Chicago &amp; Illinois Clinics
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('clinics')}
              className="inline-flex items-center gap-2 self-start rounded-lg border border-[#1B2420] px-4 py-2.5 text-xs font-medium text-[#1B2420] transition-colors hover:bg-[#F5F1E7] sm:self-auto whitespace-nowrap"
            >
              Browse All {fmtCount(totalListings)} Listings &amp; Map
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featuredClinics.map((clinic) => {
              const openStatus = isClinicOpenNow(clinic.hours);
              const isSaved = savedIds.includes(clinic.id);
              const costLabel = kindLabel(clinic);

              return (
                <article
                  key={clinic.id}
                  onClick={() => onNavigate('clinic_detail', { clinicSlug: clinic.slug })}
                  className="group flex cursor-pointer flex-col justify-between rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6 transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#01696f]/60"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#52605A]">
                      <div className="truncate">
                        <span className="font-medium text-[#01696f]">{costLabel}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {clinic.slidingScaleMaxFpl > 0 ? `≤${clinic.slidingScaleMaxFpl}% FPL` : 'Call'}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={isSaved ? 'Remove saved clinic' : 'Save clinic'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSave(clinic.id);
                        }}
                        className={`shrink-0 p-1 ${
                          isSaved ? 'text-[#01696f]' : 'text-[#52605A]/50 hover:text-[#01696f]'
                        }`}
                      >
                        <Bookmark className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <h3 className="mt-2 font-editorial text-2xl font-medium leading-snug text-[#1B2420] group-hover:text-[#01696f]">
                      {clinic.name}
                    </h3>

                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#52605A]">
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
                        View listing →
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Velmoraine Care Pathways & Editorial Photography */}
      <section className="border-b border-[#E2DACB] bg-[#F5F1E7] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#01696f]">Explore Healthie Guides</p>
            <h2 className="mt-2 font-editorial text-4xl font-medium text-[#1B2420] sm:text-5xl">
              Every pathway to affordable care, organized in plain English.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="divide-y divide-[#E2DACB] border-y border-[#E2DACB] lg:col-span-5">
              <div className="py-7">
                <h3 className="font-editorial text-2xl font-medium text-[#1B2420]">
                  01. Hospital Charity Care &amp; University Systems
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#52605A]">
                  Learn how IRS Section 501(r) protects patients from crushing ER bills and browse eligible university and nonprofit hospital systems offering up to 100% bill forgiveness.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('charity_care')}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#01696f] hover:underline"
                >
                  Open Charity Care Guide <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="py-7">
                <h3 className="font-editorial text-2xl font-medium text-[#1B2420]">
                  02. Low-Cost Insurance Marketplace
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#52605A]">
                  Compare $0 Medicaid pathways, ACA Silver 94% / 87% Cost-Sharing Reduction plans, CHIP / All Kids, municipal safety-net cards, and wholesale prescription programs.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('insurance')}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#01696f] hover:underline"
                >
                  Browse Affordable Plans <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="py-7">
                <h3 className="font-editorial text-2xl font-medium text-[#1B2420]">
                  03. Full State-by-State A–Z Clinic Guide
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#52605A]">
                  Explore clinic networks, Medicaid expansion status, and state hospital discount protections across all 50 states and DC, starting with Chicago and Illinois.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('states')}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#01696f] hover:underline"
                >
                  Explore All 50 States A–Z <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-7">
              <figure className="flex flex-col">
                <div className="overflow-hidden rounded-xl border border-[#E2DACB] bg-[#E8E1D3]">
                  {!imgErr.exterior ? (
                    <img
                      src={EXTERIOR_IMG}
                      alt="Welcoming historic brick and sunlit glass neighborhood health clinic on a tree-lined Chicago street"
                      referrerPolicy="no-referrer"
                      onError={() => setImgErr((p) => ({ ...p, exterior: true }))}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center bg-[#E7F2F2] p-6 text-sm text-[#01696f]">
                      Verified Local Safety-Net Clinics
                    </div>
                  )}
                </div>
                <figcaption className="mt-2.5 font-editorial text-xs italic text-[#52605A]">
                  Fig. 2 — Starting with verified neighborhood clinics across Chicago and Illinois.
                </figcaption>
              </figure>

              <figure className="flex flex-col sm:mt-10">
                <div className="overflow-hidden rounded-xl border border-[#E2DACB] bg-[#E8E1D3]">
                  {!imgErr.consult ? (
                    <img
                      src={CONSULT_IMG}
                      alt="Calm oak consultation table with natural window light for reviewing patient care checklists"
                      referrerPolicy="no-referrer"
                      onError={() => setImgErr((p) => ({ ...p, consult: true }))}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center bg-[#E7F2F2] p-6 text-sm text-[#01696f]">
                      Plain-Language Patient Advocacy
                    </div>
                  )}
                </div>
                <figcaption className="mt-2.5 font-editorial text-xs italic text-[#52605A]">
                  Fig. 3 — Calm, practical tools for understanding bills, labs, and coverage rights.
                </figcaption>
              </figure>
            </div>
          </div>
        </div>
      </section>

      {/* Waitlist */}
      {FORMS_ENABLED && (
      <section className="border-b border-[#E2DACB] bg-[#FDFBF6] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="text-xs font-medium text-[#01696f]">Healthie updates</p>
              <h2 className="mt-2 font-editorial text-4xl font-medium text-[#1B2420] sm:text-5xl">Get notified as Healthie grows.</h2>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#52605A]">Join the waitlist for new verified clinics, price updates, and new tools. No health information, ever. Just contact details you choose to share.</p>
            </div>
            <div className="rounded-xl border border-[#E2DACB] bg-[#F5F1E7]/70 p-6 lg:col-span-6">
              {waitlistState === 'done' ? (
                <p className="text-sm font-medium text-[#1B2420]">You are on the list. We will only email Healthie updates.</p>
              ) : (
                <form onSubmit={submitWaitlist} className="grid gap-3">
                  <label className="text-xs font-medium text-[#1B2420]">Name<input value={waitlist.name} onChange={(e) => setWaitlist({ ...waitlist, name: e.target.value })} className="mt-1 w-full rounded-lg border border-[#E2DACB] bg-white px-3 py-2.5 text-sm" autoComplete="name" /></label>
                  <label className="text-xs font-medium text-[#1B2420]">Email<input required type="email" value={waitlist.email} onChange={(e) => setWaitlist({ ...waitlist, email: e.target.value })} className="mt-1 w-full rounded-lg border border-[#E2DACB] bg-white px-3 py-2.5 text-sm" autoComplete="email" /></label>
                  <label className="text-xs font-medium text-[#1B2420]">Phone (optional)<input type="tel" value={waitlist.phone} onChange={(e) => setWaitlist({ ...waitlist, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-[#E2DACB] bg-white px-3 py-2.5 text-sm" autoComplete="tel" /></label>
                  <label className="text-xs font-medium text-[#1B2420]">I am interested in<select value={waitlist.interest} onChange={(e) => setWaitlist({ ...waitlist, interest: e.target.value })} className="mt-1 w-full rounded-lg border border-[#E2DACB] bg-white px-3 py-2.5 text-sm"><option>Finding affordable care</option><option>Listing my clinic or practice</option><option>Partnering with Healthie</option><option>API / data access</option></select></label>
                  <label className="flex items-start gap-2 text-xs text-[#52605A]"><input required type="checkbox" checked={waitlist.consent} onChange={(e) => setWaitlist({ ...waitlist, consent: e.target.checked })} className="mt-0.5" />I agree to receive Healthie updates by email. No health information is collected.</label>
                  {waitlistState === 'error' && <p className="text-xs text-red-700">Something went wrong. Check your email and consent, then try again.</p>}
                  <button type="submit" disabled={waitlistState === 'sending'} className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#01696f] px-5 py-2.5 text-sm font-medium text-[#FDFBF6] disabled:opacity-60">{waitlistState === 'sending' ? 'Joining...' : 'Join the waitlist'}</button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
      )}

      {/* Editorial FAQ */}
      <section className="border-b border-[#E2DACB] bg-[#F5F1E7] py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-[#01696f]">Frequently Asked</p>
              <h2 className="mt-2 font-editorial text-4xl font-medium text-[#1B2420] sm:text-5xl">
                The essentials of navigating affordable care.
              </h2>
            </div>
            <div className="divide-y divide-[#E2DACB] border-y border-[#E2DACB] lg:col-span-7">
              {HOME_FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-5">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 text-left text-base font-medium text-[#1B2420]"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#52605A] transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-[#01696f]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#52605A]">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

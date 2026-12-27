import React, { useState } from 'react';
import { safeJson } from '../lib/fetchJson.ts';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  MapPin,
  Navigation,
  Phone,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import ClinicMap from '../components/ClinicMap.tsx';
import { FORMS_ENABLED } from '../lib/flags.ts';
import { kindLabel } from '../lib/labels.ts';
import HealthieLogo from '../components/HealthieLogo.tsx';
import { formatTime12h, isClinicOpenNow } from '../lib/eligibility.ts';
import type { Clinic, ClinicReport } from '../types/healthie.ts';

interface ClinicDetailPageProps {
  clinic: Clinic;
  nearbyClinics: Clinic[];
  nearbyLabel?: string;
  isSaved: boolean;
  onBack: () => void;
  onSearch?: (query: string) => void;
  onOpenClinic: (clinic: Clinic) => void;
  onToggleSave: (clinicId: string) => void;
  onOpenCharityCare: () => void;
  onReportSubmitted: (report: ClinicReport) => void;
}

const DAY_LABELS: Array<{ key: keyof Omit<Clinic['hours'], 'notes'>; label: string }> = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
];

export default function ClinicDetailPage({
  clinic,
  nearbyClinics,
  nearbyLabel,
  isSaved,
  onBack,
  onSearch,
  onOpenClinic,
  onToggleSave,
  onOpenCharityCare,
  onReportSubmitted,
}: ClinicDetailPageProps) {
  const [showReportForm, setShowReportForm] = useState(false);
  const [detailSearch, setDetailSearch] = useState('');
  const [reportKind, setReportKind] = useState<'outdated_info' | 'claim_clinic'>('outdated_info');
  const [issueType, setIssueType] = useState('Hours changed or clinic closed');
  const [details, setDetails] = useState('');
  const [submitterEmail, setSubmitterEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const openStatus = isClinicOpenNow(clinic.hours);
  const fullAddress = `${clinic.address}, ${clinic.city}, ${clinic.state} ${clinic.zip}`;
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullAddress)}`;
  const appleMapsUrl = `https://maps.apple.com/?daddr=${encodeURIComponent(fullAddress)}`;

  const safeWebsite = (() => {
    try {
      const u = new URL(clinic.website);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
    } catch {
      return null;
    }
  })();

  const safeSourceUrl = (() => {
    if (!clinic.sourceUrl) return null;
    try {
      const u = new URL(clinic.sourceUrl);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
    } catch {
      return null;
    }
  })();

  const costLabel = kindLabel(clinic);
  const hasHours = DAY_LABELS.some(({ key }) => clinic.hours[key]?.open);

  const clinicJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'MedicalClinic',
    name: clinic.name,
    telephone: clinic.phone,
    url: clinic.website,
    address: {
      '@type': 'PostalAddress',
      streetAddress: clinic.address,
      addressLocality: clinic.city,
      addressRegion: clinic.state,
      postalCode: clinic.zip,
      addressCountry: 'US',
    },
    ...(Number.isFinite(clinic.lat) && Number.isFinite(clinic.lng) && !clinic.approximateLocation
      ? { geo: { '@type': 'GeoCoordinates', latitude: clinic.lat, longitude: clinic.lng } }
      : {}),
  };

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setReportError(null);
    try {
      const res = await fetch('/api/clinics/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinicId: clinic.id,
          clinicName: clinic.name,
          reportKind,
          issueType,
          details,
          city: clinic.city,
          state: clinic.state,
          zip: clinic.zip,
          submitterEmail,
          companyWebsiteTrap: honeypot,
        }),
      });
      const data: any = (await safeJson(res)) || {};
      if (!res.ok) throw new Error(data.error || 'Could not submit update.');
      if (data.report) onReportSubmitted(data.report as ClinicReport);
      setReportSuccess(true);
      setDetails('');
      setSubmitterEmail('');
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to send update.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-[#F5F1E7] py-10 lg:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(clinicJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Print-only Healthie Brand Masthead */}
        <div className="mb-6 hidden items-center justify-between border-b border-[#E2DACB] pb-4 print:flex">
          <HealthieLogo size="sm" />
          <span className="font-mono text-[11px] text-[#52605A]">
            Verified Clinic Summary · Call ahead to confirm hours &amp; intake rules
          </span>
        </div>

        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2DACB] pb-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#52605A] hover:text-[#01696f]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to results{clinic.zip ? ` near ${clinic.zip}` : ''}
          </button>
          {onSearch && (
            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); onSearch(detailSearch.trim()); }}>
              <input value={detailSearch} onChange={(e) => setDetailSearch(e.target.value)} placeholder="Search another ZIP or clinic" aria-label="Search another ZIP or clinic" className="h-10 w-52 rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3 text-sm" />
              <button type="submit" className="h-10 rounded-lg bg-[#01696f] px-3 text-xs font-medium text-[#FDFBF6]">Search</button>
            </form>
          )}

          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => onToggleSave(clinic.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                isSaved
                  ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                  : 'border-[#E2DACB] bg-[#FDFBF6] text-[#1B2420] hover:border-[#01696f]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              {isSaved ? 'Saved' : 'Save Clinic'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#FDFBF6] px-3.5 py-2 text-xs font-medium text-[#1B2420] hover:border-[#01696f] whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Summary Card
            </button>
          </div>
        </div>

        {/* Velmoraine Property-Details Editorial Layout */}
        <div className="mt-8 grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          {/* Left Main Editorial Specification Column */}
          <div className="space-y-8 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#52605A]">
                <span className="font-medium text-[#01696f]">{costLabel}</span>
                {clinic.slidingScaleMaxFpl > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Sliding scale, ask about income limits</span>
                  </>
                )}
                {clinic.lastVerifiedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#01696f]" />
                      Checked <span className="font-mono tabular-nums">{clinic.lastVerifiedAt}</span>
                    </span>
                  </>
                )}
              </div>

              <h1 className="mt-2 font-editorial text-4xl font-medium leading-[1.06] text-[#1B2420] sm:text-5xl">
                {clinic.name}
              </h1>

              <p className="mt-3 flex items-start gap-2 text-sm text-[#52605A]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#01696f]" />
                <span>
                  {fullAddress}
                  {clinic.neighborhood ? ` — ${clinic.neighborhood}` : ''}
                </span>
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    openStatus.open ? 'text-[#01696f]' : 'text-[#A85C2A]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {openStatus.label}
                </span>
                {clinic.walkIn && (
                  <>
                    <span className="text-[#52605A]" aria-hidden="true">·</span>
                    <span className="font-medium text-[#1B2420]">Walk-ins accepted</span>
                  </>
                )}
                <span className="text-[#52605A]" aria-hidden="true">·</span>
                <span className="text-[#52605A]">Uninsured patients welcome</span>
              </div>
            </div>

            {/* Structured Accession Details */}
            <dl className="divide-y divide-[#E2DACB] rounded-xl border border-[#E2DACB] bg-[#FDFBF6] px-6">
              <div className="grid grid-cols-1 gap-1 py-5 sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-medium text-[#52605A]">Fees &amp; Sliding Scale</dt>
                <dd className="text-sm leading-relaxed text-[#1B2420] sm:col-span-2">
                  {clinic.feeSummary}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-5 sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-medium text-[#52605A]">What to Bring</dt>
                <dd className="text-sm leading-relaxed text-[#1B2420] sm:col-span-2">
                  {clinic.docsRequired}
                  <p className="mt-1.5 text-xs text-[#A85C2A]">
                    Eligibility reminder: Call ahead to confirm new-patient registration times and bring available proof of address or household income.
                  </p>
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-5 sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-medium text-[#52605A]">Services Offered</dt>
                <dd className="text-sm text-[#1B2420] sm:col-span-2">
                  {clinic.services.join(' · ')}
                </dd>
              </div>
              {clinic.languages.length > 0 && (
                <div className="grid grid-cols-1 gap-1 py-5 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-xs font-medium text-[#52605A]">Languages Spoken</dt>
                  <dd className="text-sm text-[#1B2420] sm:col-span-2">{clinic.languages.join(' · ')}</dd>
                </div>
              )}
              <div className="grid grid-cols-1 gap-1 py-5 sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-medium text-[#52605A]">Verification Source</dt>
                <dd className="text-sm text-[#1B2420] sm:col-span-2">
                  {clinic.sourceName}
                  {safeSourceUrl && (
                    <>
                      {' '}
                      ·{' '}
                      <a
                        href={safeSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#01696f] underline underline-offset-4"
                      >
                        Official source
                      </a>
                    </>
                  )}
                </dd>
              </div>
            </dl>

            {/* Verified Posted Sliding-Fee Schedule Table */}
            {clinic.feeSchedule && clinic.feeSchedule.tiers.length > 0 && (
              <div className="rounded-xl border border-[#01696f]/35 bg-[#FDFBF6] p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2DACB] pb-4">
                  <div>
                    <p className="text-xs font-medium text-[#01696f]">
                      Verified Posted Fee Schedule · Schedule {clinic.feeSchedule.scheduleYear}
                    </p>
                    <h2 className="mt-1 font-editorial text-2xl font-medium text-[#1B2420]">
                      Sliding-Fee Discount Schedule (USD)
                    </h2>
                  </div>
                  <div className="text-right text-xs text-[#52605A]">
                    <div className="font-mono tabular-nums">
                      Checked {clinic.feeSchedule.checkedDate}
                    </div>
                    {safeSourceUrl && (
                      <a
                        href={safeSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 font-medium text-[#01696f] hover:underline"
                      >
                        Official fee page <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2DACB] text-[11px] font-semibold text-[#52605A]">
                        <th className="py-2 pr-3">Service</th>
                        <th className="px-3 py-2">Household Income Band</th>
                        <th className="py-2 pl-3 text-right">Posted Fee</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2DACB]/70">
                      {clinic.feeSchedule.tiers.map((tier, idx) => (
                        <tr key={`${tier.service}-${tier.incomeBand}-${idx}`}>
                          <td className="py-2.5 pr-3 align-top font-medium text-[#1B2420]">
                            {tier.service}
                            {tier.notes && (
                              <div className="mt-0.5 font-normal text-[11px] text-[#52605A]">
                                {tier.notes}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top font-mono tabular-nums text-[#52605A]">
                            {tier.incomeBand}
                          </td>
                          <td className="py-2.5 pl-3 align-top text-right font-mono text-sm font-semibold tabular-nums text-[#01696f]">
                            {typeof tier.postedFeeUsd === 'number'
                              ? `$${tier.postedFeeUsd}`
                              : 'Call for quote'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Weekly Hours */}
            <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
              <h2 className="font-editorial text-2xl font-medium text-[#1B2420]">Operating Hours</h2>
              <div className="mt-4 divide-y divide-[#E2DACB]/80">
                {!hasHours && (
                  <p className="py-2.5 text-sm text-[#52605A]">Hours are not listed. Call before you go.</p>
                )}
                {hasHours && DAY_LABELS.map(({ key, label }) => {
                  const slot = clinic.hours[key];
                  const isClosed = !slot || slot.closed || !slot.open;
                  return (
                    <div key={key} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="text-[#52605A]">{label}</span>
                      <span className="font-mono text-xs tabular-nums text-[#1B2420]">
                        {isClosed
                          ? 'Closed'
                          : `${formatTime12h(slot.open)} – ${formatTime12h(slot.close)}`}
                      </span>
                    </div>
                  );
                })}
              </div>
              {hasHours && clinic.hours.notes && (
                <p className="mt-3 text-xs text-[#52605A]">{clinic.hours.notes}</p>
              )}
            </div>

            {/* Report Outdated Info / Claim Clinic */}
            {FORMS_ENABLED && (<div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6 no-print">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#1B2420]">
                    See outdated hours or represent this clinic?
                  </h2>
                  <p className="text-xs text-[#52605A]">
                    Flag corrections or claim this listing so patients always see accurate details.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowReportForm((v) => !v);
                    setReportSuccess(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3.5 py-2 text-xs font-medium text-[#1B2420] hover:border-[#A85C2A]"
                >
                  <Flag className="h-3.5 w-3.5 text-[#A85C2A]" />
                  {showReportForm ? 'Hide Form' : 'Report Update / Claim'}
                </button>
              </div>

              {reportSuccess && (
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-[#01696f]/30 bg-[#E7F2F2] p-3 text-sm text-[#01696f]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Thank you. Your update has been queued for review and saved locally.
                </div>
              )}

              {showReportForm && (
                <form onSubmit={handleSubmitReport} className="mt-4 space-y-3 border-t border-[#E2DACB] pt-4">
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    className="hidden"
                    aria-hidden="true"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setReportKind('outdated_info')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                        reportKind === 'outdated_info'
                          ? 'bg-[#1B2420] text-[#FDFBF6]'
                          : 'border border-[#E2DACB] bg-[#F5F1E7] text-[#52605A]'
                      }`}
                    >
                      Report Outdated Info
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportKind('claim_clinic')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                        reportKind === 'claim_clinic'
                          ? 'bg-[#1B2420] text-[#FDFBF6]'
                          : 'border border-[#E2DACB] bg-[#F5F1E7] text-[#52605A]'
                      }`}
                    >
                      Claim Clinic Listing
                    </button>
                  </div>
                  <select
                    value={issueType}
                    onChange={(e) => setIssueType(e.target.value)}
                    className="w-full rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3 py-2 text-sm text-[#1B2420]"
                  >
                    <option>Hours changed or clinic closed</option>
                    <option>Phone number or website broken</option>
                    <option>Eligibility or sliding-scale rule changed</option>
                    <option>Clinic staff claiming listing</option>
                  </select>
                  <textarea
                    required
                    rows={3}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Share corrected hours, phone, or intake rules..."
                    className="w-full rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3 py-2 text-sm text-[#1B2420]"
                  />
                  <input
                    type="email"
                    value={submitterEmail}
                    onChange={(e) => setSubmitterEmail(e.target.value)}
                    placeholder="Your email (optional)"
                    className="w-full rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3 py-2 text-sm text-[#1B2420]"
                  />
                  {reportError && <p className="text-xs text-[#A85C2A]">{reportError}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[#01696f] px-4 py-2 text-xs font-medium text-[#FDFBF6] hover:bg-[#015156]"
                  >
                    {submitting ? 'Submitting...' : 'Submit Verification Update'}
                  </button>
                </form>
              )}
            </div>)}
          </div>

          {/* Right Sticky Contact, Directions & Free OpenStreetMap Column */}
          <div className="space-y-6 lg:col-span-5 lg:sticky lg:top-20">
            <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
              <h2 className="font-editorial text-2xl font-medium text-[#1B2420]">
                Contact &amp; Directions
              </h2>
              <div className="mt-4 space-y-2.5">
                <a
                  href={`tel:${clinic.phone.replace(/[^0-9+]/g, '')}`}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#01696f] px-4 py-2.5 text-sm font-medium text-[#FDFBF6] transition-colors hover:bg-[#015156]"
                >
                  <Phone className="h-4 w-4" />
                  Call {clinic.phone}
                </a>
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#1B2420] px-4 py-2.5 text-sm font-medium text-[#1B2420] hover:bg-[#F5F1E7]"
                >
                  <Navigation className="h-4 w-4" />
                  Directions in Google Maps
                </a>
                {safeWebsite && (
                  <a
                    href={safeWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-4 py-2.5 text-sm font-medium text-[#1B2420] hover:border-[#01696f]"
                  >
                    <ExternalLink className="h-4 w-4 text-[#01696f]" />
                    Visit Official Website
                  </a>
                )}
              </div>
              <p className="mt-3 text-center text-xs text-[#52605A]">
                Using iOS?{' '}
                <a
                  href={appleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4 hover:text-[#01696f]"
                >
                  Open in Apple Maps
                </a>
              </p>
            </div>

            {/* Embedded Open-Source Location Map */}
            <ClinicMap
              clinics={[clinic]}
              selectedClinicId={clinic.id}
              centerCoords={Number.isFinite(clinic.lat) && Number.isFinite(clinic.lng)
                ? { lat: clinic.lat, lng: clinic.lng } : null}
              onSelectClinic={() => {}}
              heightClass="h-[300px]"
            />

            {/* Hospital Bill Relief Callout */}
            <div className="rounded-xl border border-[#01696f]/25 bg-[#E7F2F2]/60 p-5">
              <p className="text-xs font-semibold text-[#01696f]">Need Hospital Bill Forgiveness?</p>
              <p className="mt-1 text-xs leading-relaxed text-[#52605A]">
                See our step-by-step IRS 501(r) Charity Care guide and eligible university hospital systems in Illinois and nationwide.
              </p>
              <button
                type="button"
                onClick={onOpenCharityCare}
                className="mt-3 text-xs font-semibold text-[#01696f] underline underline-offset-4"
              >
                Open Hospital Charity Care Guide →
              </button>
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-[#A85C2A]/25 bg-[#F8EFE8] p-3.5 text-xs text-[#A85C2A]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Emergency Notice:</strong> For medical emergencies call <strong>911</strong> immediately. Healthie does not diagnose or triage symptoms.
              </span>
            </div>
          </div>
        </div>

        {/* Nearby / Related Listings */}
        {(
          <div className="mt-16 border-t border-[#E2DACB] pt-12 no-print">
            <h2 className="font-editorial text-3xl font-medium text-[#1B2420]">
              {nearbyLabel || `More clinics in ${clinic.city}, ${clinic.state}`}
            </h2>
            {nearbyClinics.length === 0 && (
              <p className="mt-4 text-sm text-[#52605A]">
                No other listings found near {clinic.zip || `${clinic.city}, ${clinic.state}`} yet. Use the search above to look by ZIP or clinic name.
              </p>
            )}
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
              {nearbyClinics.slice(0, 3).map((near) => (
                <article
                  key={near.id}
                  onClick={() => onOpenClinic(near)}
                  className="cursor-pointer rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-5 transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#01696f]/60"
                >
                  <div className="text-xs text-[#01696f]">
                    {near.city}, {near.state} {near.zip} · &le;{near.slidingScaleMaxFpl}% FPL
                  </div>
                  <h3 className="mt-1.5 font-editorial text-2xl font-medium text-[#1B2420]">
                    {near.name}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-xs text-[#52605A]">{near.feeSummary}</p>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

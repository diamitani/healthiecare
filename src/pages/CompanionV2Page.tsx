import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  FileText,
  Mail,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import HealthieLogo from '../components/HealthieLogo.tsx';

interface CompanionV2PageProps {
  onOpenClinics: () => void;
  onOpenCharityCare: () => void;
  onOpenInsurance: () => void;
}

type ExampleKey = 'er_bill' | 'lab_panel' | 'pre_visit';

const V2_EXAMPLES: Record<
  ExampleKey,
  {
    tabLabel: string;
    sourceType: string;
    rawSnippet: string;
    plainEnglish: string[];
    benefitRoutes: string[];
    draftTitle: string;
    draftBody: string;
  }
> = {
  er_bill: {
    tabLabel: 'Hospital ER Bill',
    sourceType: 'Sample Itemized Statement / EOB',
    rawSnippet:
      'CPT 99284-25 EMERGENCY DEPT VISIT LEVEL 4 — $2,840.00\nREV 0300 LABORATORY CHEMISTRY PANEL — $690.00\nREV 0352 CT SCAN HEAD W/O CONTRAST — $3,410.00\nPATIENT RESPONSIBILITY (UNINSURED SELF-PAY): $6,940.00 — DUE IN 30 DAYS',
    plainEnglish: [
      'You are being billed $6,940 at full chargemaster "sticker price" for a moderate-to-high complexity ER visit (Level 4), standard blood chemistry labs, and a head CT scan.',
      'Because this is a nonprofit hospital bill, you do not have to pay full sticker price—federal IRS Section 501(r) rules require the hospital to screen you for Charity Care before sending this account to collections.',
      'You also have the right to request a full CPT-coded itemized bill and ask for a 60-day billing hold while your financial assistance application is reviewed.',
    ],
    benefitRoutes: [
      '501(r) Hospital Charity Care: Potential 100% forgiveness if household income is <=200%–300% FPL (or steep sliding discount up to 400%–600% FPL in states like Illinois).',
      'Retroactive Medicaid: If your income was <=138% FPL during the month of the ER visit in an expansion state, Medicaid can backdate coverage up to 90 days.',
    ],
    draftTitle: 'Draft Letter to Hospital Patient Financial Services',
    draftBody: `Subject: Request for Financial Assistance (Charity Care) & Billing Hold — Account #[ACCOUNT_NUMBER]

Hello Patient Financial Services Team,

I recently received a statement for my emergency visit on [DATE_OF_SERVICE] totaling $6,940.00. Because I am currently uninsured and paying out of pocket, I am requesting:
1. A copy of your hospital's IRS Section 501(r) Financial Assistance Policy and Charity Care application.
2. A temporary billing and collections hold while my application is being reviewed.
3. A complete CPT-coded itemized statement for my records.

Please let me know the fastest portal or email address to submit my income verification documents. Thank you for your help.

Sincerely,
[YOUR_NAME]`,
  },
  lab_panel: {
    tabLabel: 'Lab Results Panel',
    sourceType: 'Sample Clinic Blood Work Report',
    rawSnippet:
      'HEMOGLOBIN A1C: 6.1% (FLAG: HIGH · Ref 4.8–5.6%)\nVITAMIN D, 25-HYDROXY: 16 ng/mL (FLAG: LOW · Ref 30–100 ng/mL)\nLDL CHOLESTEROL (CALC): 142 mg/dL (Ref <100 mg/dL)\nTSH: 2.14 mIU/L (NORMAL · Ref 0.45–4.50 mIU/L)',
    plainEnglish: [
      'Your A1C of 6.1% sits in the prediabetes range (5.7%–6.4%), which reflects your average blood sugar over the past 2–3 months—not a diabetes diagnosis, and often very responsive to early follow-up.',
      'Your Vitamin D (16 ng/mL) is low, which is very common in northern climates like Chicago and usually addressed with a simple over-the-counter or low-cost prescription supplement your clinician recommends.',
      'Your thyroid marker (TSH) is squarely in the normal range, while LDL cholesterol is mildly above the general target—worth discussing alongside your family history.',
    ],
    benefitRoutes: [
      'Sliding-Scale Primary Care Follow-Up: Any HRSA FQHC can review these labs and prescribe generic Vitamin D or preventive care for $0–$25 based on income.',
      'Wholesale Generic Medications: If a prescription is recommended, Cost Plus Drugs and FQHC 340B pharmacies often price common generics under $10 without insurance.',
    ],
    draftTitle: 'Pre-Visit Question Sheet to Bring to Your Clinician',
    draftBody: `Questions for My Upcoming Primary Care Visit

1. My A1C came back at 6.1% (prediabetes range). Which 1–2 realistic nutrition or activity steps matter most for me, and when should we recheck it?
2. My Vitamin D is 16 ng/mL. What exact daily or weekly dosage do you recommend, and is there a low-cost generic option?
3. Given my overall health and family history, does my LDL of 142 mg/dL call for lifestyle changes first or medication?
4. Can we send any needed prescriptions to a 340B sliding-scale pharmacy or wholesale pharmacy to keep my out-of-pocket cost low?`,
  },
  pre_visit: {
    tabLabel: 'Pre-Visit Provider Note',
    sourceType: 'Sample Patient Intake Notes & Referral',
    rawSnippet:
      'Patient notes: Ongoing lower back stiffness x 4 months, worse after standing shifts; tried ibuprofen 400mg intermittently. No insurance since Oct. Prior urgent care X-ray showed "mild L4-L5 disc space narrowing, no acute fracture."',
    plainEnglish: [
      'Your prior urgent care X-ray ruled out a bone fracture and noted mild wear-and-tear ("disc space narrowing") at the lower spine—a very common finding that does not automatically mean surgery.',
      'Bringing a concise 1-page timeline (when it started, what makes it better/worse, what you already tried, and your prior X-ray report) saves 10 minutes during a short clinic appointment and avoids paying for duplicate imaging.',
    ],
    benefitRoutes: [
      'FQHC Integrated Care: Many community health centers offer primary care plus sliding-scale physical therapy referrals without requiring commercial insurance.',
      'Sliding-Scale Intake Prep: Bringing 1 recent pay stub and a photo ID lets the front desk set your lowest discount tier before the exam.',
    ],
    draftTitle: 'One-Page Pre-Visit Summary to Send or Hand Your Provider',
    draftBody: `Pre-Visit Health Summary (For Clinician Review)

Main Reason for Visit:
• Lower back stiffness for ~4 months, mostly after long standing shifts.

Prior Imaging & Treatments Tried:
• Urgent care X-ray (copy attached): Noted mild L4-L5 disc space narrowing; no acute fracture.
• Over-the-counter ibuprofen 400 mg occasionally gives partial relief.

My Goals for Today's Appointment:
• Confirm safe daily stretches or physical therapy options I can afford out of pocket.
• Discuss safe pain-relief options that are easy on my stomach.
• Check whether any follow-up imaging is actually needed right now.`,
  },
};

export default function CompanionV2Page({
  onOpenClinics,
  onOpenCharityCare,
  onOpenInsurance,
}: CompanionV2PageProps) {
  const [activeTab, setActiveTab] = useState<ExampleKey>('er_bill');
  const [copied, setCopied] = useState(false);

  const current = V2_EXAMPLES[activeTab];

  async function handleCopyDraft() {
    try {
      await navigator.clipboard.writeText(current.draftBody);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="bg-[#F5F1E7] py-12 lg:py-16">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Editorial Intro */}
        <div className="max-w-3xl border-b border-[#E2DACB] pb-10">
          <div className="mb-4">
            <HealthieLogo size="sm" />
          </div>
          <p className="text-xs font-medium text-[#01696f]">
            Coming Next · Healthie V2 Document Companion
          </p>
          <h1 className="mt-2 font-editorial text-4xl font-medium leading-[1.06] text-[#1B2420] sm:text-5xl">
            Plain-English answers for your medical documents—and ready-to-send notes for your care team.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#52605A]">
            Right now, Healthie V1 focuses on getting you into verified free clinics, hospital charity care, and affordable coverage. In V2, we are building a calm semantic reading agent that reads your own bills, lab panels, EOBs, and visit summaries—explaining what is going on in everyday language and helping you prepare clear letters and questions ahead of time.
          </p>
        </div>

        {/* 3 Clear Pillars of the V2 Agent */}
        <section className="border-b border-[#E2DACB] py-12">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
              <FileText className="h-5 w-5 text-[#01696f]" />
              <h2 className="mt-3 font-editorial text-2xl font-medium text-[#1B2420]">
                1. Semantically reads your docs
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#52605A]">
                Drop in a hospital bill, Explanation of Benefits, lab report, or discharge note. V2 translates CPT codes, reference ranges, and insurance jargon into calm layman&apos;s terms—and answers your specific follow-up questions.
              </p>
            </div>

            <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
              <ShieldCheck className="h-5 w-5 text-[#01696f]" />
              <h2 className="mt-3 font-editorial text-2xl font-medium text-[#1B2420]">
                2. Surfaces benefits &amp; relief routes
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#52605A]">
                Automatically connects what is in your document to real financial options: 501(r) hospital charity care, sliding-scale clinics, retroactive Medicaid windows, or low-cost wholesale prescriptions.
              </p>
            </div>

            <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
              <Mail className="h-5 w-5 text-[#01696f]" />
              <h2 className="mt-3 font-editorial text-2xl font-medium text-[#1B2420]">
                3. Drafts provider-ready documents
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#52605A]">
                Helps you write calm charity-care request letters, billing dispute emails, one-page symptom timelines, and pre-visit question lists you can print and bring or message through your patient portal ahead of time.
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Before -> After Preview */}
        <section className="border-b border-[#E2DACB] py-12">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium text-[#01696f]">Interactive V2 Preview</p>
              <h2 className="mt-1 font-editorial text-3xl font-medium text-[#1B2420] sm:text-4xl">
                See how Healthie V2 turns dense jargon into clear next steps
              </h2>
            </div>

            <div className="inline-flex flex-wrap gap-1.5">
              {(Object.keys(V2_EXAMPLES) as ExampleKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setActiveTab(key);
                    setCopied(false);
                  }}
                  className={`rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === key
                      ? 'border-[#01696f] bg-[#01696f] text-[#FDFBF6]'
                      : 'border-[#E2DACB] bg-[#FDFBF6] text-[#52605A] hover:text-[#1B2420]'
                  }`}
                >
                  {V2_EXAMPLES[key].tabLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Original Document Snippet + Benefit Routes */}
            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
                <p className="text-xs font-medium text-[#52605A]">
                  What You Receive · {current.sourceType}
                </p>
                <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-[#E2DACB] bg-[#F5F1E7] p-4 font-mono text-xs leading-relaxed text-[#1B2420]">
                  {current.rawSnippet}
                </pre>
              </div>

              <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
                <p className="text-xs font-semibold text-[#01696f]">
                  Possible Benefits &amp; Routes Identified
                </p>
                <ul className="mt-3 space-y-3 text-sm leading-relaxed text-[#52605A]">
                  {current.benefitRoutes.map((route) => (
                    <li key={route} className="border-t border-[#E2DACB]/70 pt-3 first:border-t-0 first:pt-0">
                      {route}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right: Plain-English Translation + Copyable Provider Draft */}
            <div className="space-y-6 lg:col-span-7">
              <div className="rounded-xl border border-[#01696f]/35 bg-[#FDFBF6] p-6">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#01696f]">
                  <Stethoscope className="h-4 w-4" />
                  Healthie V2 Plain-English Explanation
                </div>
                <ul className="mt-3 space-y-3 text-sm leading-relaxed text-[#1B2420]">
                  {current.plainEnglish.map((line) => (
                    <li key={line} className="border-t border-[#E2DACB]/70 pt-3 first:border-t-0 first:pt-0">
                      {line}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#01696f]">Ready to Print or Send Ahead</p>
                    <h3 className="mt-0.5 font-editorial text-2xl font-medium text-[#1B2420]">
                      {current.draftTitle}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#F5F1E7] px-3 py-1.5 text-xs font-medium text-[#1B2420] hover:border-[#01696f]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#01696f]" />
                        Copied Template
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#01696f]" />
                        Copy Sample Draft
                      </>
                    )}
                  </button>
                </div>

                <pre className="mt-4 whitespace-pre-wrap rounded-lg border border-[#E2DACB] bg-[#F5F1E7]/70 p-4 font-sans text-xs leading-relaxed text-[#1B2420]">
                  {current.draftBody}
                </pre>
                <p className="mt-3 text-[11px] text-[#52605A]">
                  Non-clinical educational companion: Healthie V2 explains documents and helps prepare communication, never diagnoses conditions or replaces your doctor.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Available Right Now in Healthie V1 */}
        <section className="pt-12">
          <p className="text-xs font-medium text-[#01696f]">Available Today in Healthie</p>
          <h2 className="mt-1 font-editorial text-3xl font-medium text-[#1B2420]">
            Use our live care directories while V2 is being built
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            <button
              type="button"
              onClick={onOpenClinics}
              className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6 text-left transition-colors hover:border-[#01696f]"
            >
              <div className="font-editorial text-2xl font-medium text-[#1B2420]">
                Free &amp; Sliding-Scale Clinics
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#52605A]">
                Search verified Chicago &amp; Illinois clinics with free interactive OpenStreetMap pins and hours.
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#01696f]">
                Open Clinic Finder <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCharityCare}
              className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6 text-left transition-colors hover:border-[#01696f]"
            >
              <div className="font-editorial text-2xl font-medium text-[#1B2420]">
                Hospital Charity Care Guide
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#52605A]">
                Step-by-step 501(r) instructions, a copyable billing call script, and 15 university hospital systems.
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#01696f]">
                Open Charity Care <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenInsurance}
              className="rounded-xl border border-[#E2DACB] bg-[#FDFBF6] p-6 text-left transition-colors hover:border-[#01696f]"
            >
              <div className="font-editorial text-2xl font-medium text-[#1B2420]">
                Affordable Insurance Marketplace
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#52605A]">
                Compare Medicaid, ACA Silver CSR plans, CHIP / All Kids, county cards, and wholesale Rx.
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#01696f]">
                Browse Plans <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

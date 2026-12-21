import { GoogleGenAI } from '@google/genai';
import type { Clinic, MatchRequestPayload } from '../types/healthie.ts';
import { STATE_BY_CODE } from '../data/usStates.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Gemini API key is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface DocumentExtractionOutput {
  documentType: string;
  annualIncomeUsd: number;
  householdSize: number;
  state: string;
  zip: string;
  hasMedicalBill: boolean;
  hasChildren: boolean;
  extractedHighlights: string[];
  agentSummary: string;
  actionSteps: string[];
  checklist: string[];
  billReliefScript?: string;
}

export async function analyzeDocumentWithGemini(
  redactedText: string,
  payload: MatchRequestPayload
): Promise<DocumentExtractionOutput> {
  const ai = getAiClient();

  const promptText = `You are Healthie's Privacy-First Community Health Navigator.
Your job is to help uninsured, underinsured, and cost-burdened patients turn pay stubs, W-2s, 1040 summaries, Medicaid/Marketplace letters, or medical bills into clean eligibility facts and reassuring, 6th-grade reading level next steps.

RULES:
- NEVER diagnose medical conditions, recommend treatments, or provide clinical triage.
- NEVER invent SSNs or personal identifiers.
- If a numeric field (income, household size, state, ZIP) is explicitly found in the document, extract it accurately (convert biweekly/monthly pay to annualized gross USD). Otherwise keep the user's provided hint.
- Keep actionSteps concise, warm, practical, and easy to read.
- If hasMedicalBill is true or the document is a medical/hospital bill, include a brief, polite 2-sentence phone script (billReliefScript) asking hospital billing for an itemized bill and a 501(r) Financial Assistance / Charity Care application.

User-provided hints:
- Annual Income Hint: $${payload.annualIncomeUsd}
- Household Size Hint: ${payload.householdSize}
- State Hint: ${payload.state}
- ZIP Hint: ${payload.zip}
- Has Unpaid Medical Bill: ${payload.hasMedicalBill}
- Children Under 19 in Household: ${payload.hasChildren}

${redactedText ? `REDACTED DOCUMENT TEXT:\n${redactedText.slice(0, 12000)}` : 'No raw text pasted; inspect any attached file or use the provided household hints.'}`;

  const inputContent: Array<Record<string, unknown>> = [];

  if (payload.fileDataBase64 && payload.fileMimeType) {
    if (payload.fileMimeType.startsWith('image/')) {
      inputContent.push({
        type: 'image',
        mime_type: payload.fileMimeType,
        data: payload.fileDataBase64,
      });
    } else if (payload.fileMimeType === 'application/pdf') {
      inputContent.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: payload.fileDataBase64,
      });
    }
  }
  inputContent.push({ type: 'text', text: promptText });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: inputContent.length === 1 ? promptText : (inputContent as never),
    store: false,
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          documentType: { type: 'string' },
          annualIncomeUsd: { type: 'number' },
          householdSize: { type: 'integer' },
          state: { type: 'string' },
          zip: { type: 'string' },
          hasMedicalBill: { type: 'boolean' },
          hasChildren: { type: 'boolean' },
          extractedHighlights: {
            type: 'array',
            items: { type: 'string' },
          },
          agentSummary: { type: 'string' },
          actionSteps: {
            type: 'array',
            items: { type: 'string' },
          },
          checklist: {
            type: 'array',
            items: { type: 'string' },
          },
          billReliefScript: { type: 'string' },
        },
        required: [
          'documentType',
          'annualIncomeUsd',
          'householdSize',
          'state',
          'zip',
          'hasMedicalBill',
          'hasChildren',
          'extractedHighlights',
          'agentSummary',
          'actionSteps',
          'checklist',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as Partial<DocumentExtractionOutput>;

  return {
    documentType: parsed.documentType || (redactedText ? 'Uploaded Document' : 'Quick Intake'),
    annualIncomeUsd:
      typeof parsed.annualIncomeUsd === 'number' && !Number.isNaN(parsed.annualIncomeUsd)
        ? parsed.annualIncomeUsd
        : payload.annualIncomeUsd,
    householdSize:
      typeof parsed.householdSize === 'number' && parsed.householdSize >= 1
        ? Math.min(12, Math.round(parsed.householdSize))
        : payload.householdSize,
    state: (parsed.state || payload.state || 'IL').toUpperCase().slice(0, 2),
    zip: (parsed.zip || payload.zip || '60607').replace(/[^0-9]/g, '').slice(0, 5) || payload.zip,
    hasMedicalBill: Boolean(parsed.hasMedicalBill ?? payload.hasMedicalBill),
    hasChildren: Boolean(parsed.hasChildren ?? payload.hasChildren),
    extractedHighlights: Array.isArray(parsed.extractedHighlights) ? parsed.extractedHighlights.slice(0, 5) : [],
    agentSummary: parsed.agentSummary || 'We reviewed your eligibility details and matched verified low-cost clinics and coverage options below.',
    actionSteps:
      Array.isArray(parsed.actionSteps) && parsed.actionSteps.length > 0
        ? parsed.actionSteps.slice(0, 5)
        : [
            'Call the top-ranked clinic below to schedule a sliding-scale intake visit.',
            'Bring 30 days of income proof or ask for a signed self-attestation form.',
          ],
    checklist:
      Array.isArray(parsed.checklist) && parsed.checklist.length > 0
        ? parsed.checklist.slice(0, 6)
        : ['Photo ID', 'Last 30 days of pay stubs or latest tax summary', 'Proof of address (utility bill or lease)'],
    billReliefScript: parsed.billReliefScript || undefined,
  };
}

export interface ClinicDiscoveryOptions {
  cityQuery?: string;
  focus?: 'all' | 'free_clinics' | 'fqhc' | 'dental_mental' | 'charity_care';
  existingNames?: string[];
}

function sanitizeExternalUrl(raw?: string, fallback = 'https://findahealthcenter.hrsa.gov/'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

async function runMultiQueryExaSearch(
  stateName: string,
  stateCode: string,
  cityQuery: string,
  focus: ClinicDiscoveryOptions['focus']
): Promise<{ context: string; citations: Array<{ title?: string; url: string }> }> {
  const exaKey = process.env.EXA_API_KEY?.trim();
  if (!exaKey) {
    return { context: '', citations: [] };
  }

  const geoLabel = cityQuery ? `${cityQuery}, ${stateName} (${stateCode})` : `${stateName} (${stateCode})`;

  const queriesByFocus: Record<string, string[]> = {
    free_clinics: [
      `verified free clinic charitable health clinic uninsured ${geoLabel} address phone hours`,
      `NAFC free medical dental clinic ${geoLabel} eligibility services`,
    ],
    fqhc: [
      `HRSA FQHC federally qualified community health center sliding fee scale ${geoLabel} address phone`,
      `sliding scale low cost primary care health center ${geoLabel} walk in`,
    ],
    dental_mental: [
      `free and sliding scale dental clinic uninsured ${geoLabel} address phone`,
      `low cost community mental health behavioral clinic sliding scale ${geoLabel} address phone`,
    ],
    charity_care: [
      `nonprofit university hospital 501r financial assistance charity care policy ${geoLabel} FPL phone`,
      `public safety net hospital charity care application ${geoLabel} address phone`,
    ],
    all: [
      `verified free clinic and charitable medical dental clinic ${geoLabel} address phone hours`,
      `HRSA FQHC sliding scale community health center primary dental mental health ${geoLabel} address phone`,
      `nonprofit university hospital 501r financial assistance charity care ${geoLabel} FPL phone`,
    ],
  };

  const queries = queriesByFocus[focus || 'all'] || queriesByFocus.all;

  const responses = await Promise.all(
    queries.map(async (query) => {
      try {
        const res = await fetch('https://api.exa.ai/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': exaKey,
          },
          body: JSON.stringify({
            query,
            type: 'auto',
            numResults: 5,
            contents: {
              text: { maxCharacters: 1400 },
            },
          }),
        });
        if (!res.ok) return [];
        const data = (await res.json()) as {
          results?: Array<{ title?: string; url?: string; text?: string }>;
        };
        return data.results || [];
      } catch {
        return [];
      }
    })
  );

  const seenUrls = new Set<string>();
  const citations: Array<{ title?: string; url: string }> = [];
  const blocks: string[] = [];

  for (const list of responses) {
    for (const item of list) {
      const safeUrl = sanitizeExternalUrl(item.url, '');
      if (!safeUrl || seenUrls.has(safeUrl)) continue;
      seenUrls.add(safeUrl);
      citations.push({ title: item.title?.slice(0, 120), url: safeUrl });
      blocks.push(`SOURCE: ${item.title || 'Web Source'} (${safeUrl})\n${(item.text || '').slice(0, 1200)}`);
    }
  }

  return {
    context: blocks.join('\n\n').slice(0, 14000),
    citations: citations.slice(0, 12),
  };
}

export async function discoverClinicsForStateWithGemini(
  stateCode: string,
  options: ClinicDiscoveryOptions = {}
): Promise<{
  clinics: Clinic[];
  citations: Array<{ title?: string; url: string }>;
  sourceEngine: string;
}> {
  const ai = getAiClient();
  const meta = STATE_BY_CODE.get(stateCode.toUpperCase());
  if (!meta) {
    throw new Error(`Unknown US state code: ${stateCode}`);
  }

  const cityQuery = (options.cityQuery || '').trim().slice(0, 60);
  const focus = options.focus || 'all';
  const existingNames = (options.existingNames || []).slice(0, 25);

  // Step 1: Primary multi-query Exa AI neural search when EXA_API_KEY is configured
  const exaResult = await runMultiQueryExaSearch(meta.name, meta.code, cityQuery, focus);
  const usedExa = exaResult.context.length > 100;

  let rawFindings = exaResult.context;
  const citations: Array<{ title?: string; url: string }> = [...exaResult.citations];
  const seenUrls = new Set<string>(citations.map((c) => c.url));
  let sourceEngine = usedExa ? 'Exa AI Multi-Query Search' : 'Gemini Google Search Grounding';

  const focusLabel =
    focus === 'free_clinics'
      ? 'free and charitable ($0) clinics'
      : focus === 'fqhc'
        ? 'HRSA Federally Qualified Health Centers (FQHCs)'
        : focus === 'dental_mental'
          ? 'low-cost dental, vision, and mental health clinics'
          : focus === 'charity_care'
            ? 'nonprofit and university hospital 501(r) charity care programs'
            : 'free clinics, HRSA FQHCs, dental/mental health safety-net clinics, and nonprofit hospital 501(r) charity care programs';

  const excludeClause =
    existingNames.length > 0
      ? `\nDo NOT repeat these organizations that are already indexed (find different real clinics/sites): ${existingNames.join('; ')}.`
      : '';

  // Step 2: Automatic Gemini Google Search Grounding fallback when Exa key is absent or empty
  if (!usedExa) {
    const searchPrompt = `Find 8 real, currently operating ${focusLabel} in ${
      cityQuery ? `${cityQuery} and surrounding areas of ` : ''
    }${meta.name} (${meta.code}).${excludeClause}

For each real organization, gather:
- Official clinic or health center name
- Type: fqhc, free_clinic, or charity_care
- Street address, city, 2-letter state (${meta.code}), 5-digit ZIP
- Approximate latitude and longitude coordinates for that address/city
- Real main phone number and official website URL
- Sliding-scale FPL cap (e.g. 200, 250, 300, or 400) and plain-language fee summary
- Whether walk-ins are accepted (true/false)
- Services offered (chosen from: Primary Care, Dental, Mental Health, Vision, Pharmacy, Women's Health, Pediatrics, Lab Services)
- Languages spoken
- Required intake documents
- Typical weekday opening/closing hours (24h HH:MM)

Provide accurate, factual details grounded in official clinic websites, HRSA, NAFC, or hospital 501(r) pages.`;

    const groundedInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      input: searchPrompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    for (const step of groundedInteraction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                const safeUrl = sanitizeExternalUrl(ann.url, '');
                if (safeUrl && !seenUrls.has(safeUrl)) {
                  seenUrls.add(safeUrl);
                  citations.push({ title: ann.title?.slice(0, 120), url: safeUrl });
                }
              }
            }
          }
        }
      }
    }

    rawFindings = groundedInteraction.output_text || '';
  }

  // Step 3: Normalize Exa or Google Search findings into strict canonical Clinic JSON schema
  const normalizeInteraction = await ai.interactions.create({
    model: 'gemini-helium',
    input: `Convert these verified clinic search findings for ${
      cityQuery ? `${cityQuery}, ` : ''
    }${meta.name} (${meta.code}) into up to 10 clean, deduplicated structured clinic records.
Use state "${meta.code}" for all rows. Only include real healthcare organizations present in the findings.${excludeClause}
Ensure lat/lng are valid numeric coordinates near ${meta.name} (fallback near ${meta.lat}, ${meta.lng} if exact address coordinates were not stated).

FINDINGS:
${rawFindings.slice(0, 15000)}`,
    store: false,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          clinics: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                clinicType: { type: 'string', enum: ['fqhc', 'free_clinic', 'charity_care'] },
                costType: { type: 'string', enum: ['free', 'sliding_scale', 'charity_care'] },
                address: { type: 'string' },
                city: { type: 'string' },
                zip: { type: 'string' },
                lat: { type: 'number' },
                lng: { type: 'number' },
                phone: { type: 'string' },
                website: { type: 'string' },
                slidingScaleMaxFpl: { type: 'integer' },
                feeSummary: { type: 'string' },
                walkIn: { type: 'boolean' },
                services: { type: 'array', items: { type: 'string' } },
                languages: { type: 'array', items: { type: 'string' } },
                docsRequired: { type: 'string' },
                weekdayOpen: { type: 'string' },
                weekdayClose: { type: 'string' },
                saturdayOpen: { type: 'boolean' },
                sourceName: { type: 'string' },
              },
              required: [
                'name',
                'clinicType',
                'costType',
                'address',
                'city',
                'zip',
                'lat',
                'lng',
                'phone',
                'website',
                'slidingScaleMaxFpl',
                'feeSummary',
                'walkIn',
                'services',
                'languages',
                'docsRequired',
              ],
            },
          },
        },
        required: ['clinics'],
      },
    },
  });

  const normalizedRaw = normalizeInteraction.output_text?.trim() || '{"clinics":[]}';
  const parsed = JSON.parse(normalizedRaw) as {
    clinics?: Array<{
      name: string;
      clinicType: 'fqhc' | 'free_clinic' | 'charity_care';
      costType: 'free' | 'sliding_scale' | 'charity_care';
      address: string;
      city: string;
      zip: string;
      lat: number;
      lng: number;
      phone: string;
      website: string;
      slidingScaleMaxFpl: number;
      feeSummary: string;
      walkIn: boolean;
      services: string[];
      languages: string[];
      docsRequired: string;
      weekdayOpen?: string;
      weekdayClose?: string;
      saturdayOpen?: boolean;
      sourceName?: string;
    }>;
  };

  const today = new Date().toISOString().slice(0, 10);
  const clinics: Clinic[] = (parsed.clinics || [])
    .filter((item) => item.name && item.name.trim().length > 2)
    .slice(0, 10)
    .map((item, idx) => {
      const slugBase = `${meta.code.toLowerCase()}-${item.city || meta.majorCity}-${item.name}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 64);
      const open = /^\d{2}:\d{2}$/.test(item.weekdayOpen || '') ? item.weekdayOpen! : '08:00';
      const close = /^\d{2}:\d{2}$/.test(item.weekdayClose || '') ? item.weekdayClose! : '17:00';

      // Guard coordinates to reasonable US bounds
      const lat =
        typeof item.lat === 'number' && item.lat > 18 && item.lat < 72
          ? item.lat
          : meta.lat + (idx - 3) * 0.025;
      const lng =
        typeof item.lng === 'number' && item.lng < -65 && item.lng > -170
          ? item.lng
          : meta.lng + (idx - 3) * 0.025;

      const cleanWebsite = sanitizeExternalUrl(
        item.website,
        citations[idx]?.url || citations[0]?.url || 'https://findahealthcenter.hrsa.gov/'
      );

      return {
        id: `${slugBase}-${Date.now().toString(36).slice(-4)}-${idx + 1}`,
        slug: slugBase,
        name: item.name.trim().slice(0, 140),
        clinicType: item.clinicType || 'fqhc',
        costType: item.costType || (item.clinicType === 'free_clinic' ? 'free' : 'sliding_scale'),
        address: (item.address || '').trim().slice(0, 140) || `${meta.majorCity}, ${meta.code}`,
        city: (item.city || meta.majorCity).trim().slice(0, 80),
        state: meta.code,
        zip: (item.zip || '').replace(/[^0-9]/g, '').slice(0, 5) || '00000',
        lat,
        lng,
        phone: (item.phone || '').trim().slice(0, 32) || 'Call clinic website',
        website: cleanWebsite,
        slidingScaleMaxFpl: Math.max(100, Math.min(600, Number(item.slidingScaleMaxFpl) || 200)),
        feeSummary: (item.feeSummary || 'Sliding-scale or free care based on household income')
          .trim()
          .slice(0, 220),
        acceptsUninsured: true,
        walkIn: Boolean(item.walkIn),
        services:
          Array.isArray(item.services) && item.services.length > 0
            ? item.services.slice(0, 8)
            : ['Primary Care'],
        languages:
          Array.isArray(item.languages) && item.languages.length > 0
            ? item.languages.slice(0, 6)
            : ['English', 'Spanish'],
        docsRequired:
          (item.docsRequired || '').trim().slice(0, 220) ||
          'Photo ID and 30 days of income verification',
        hours: {
          mon: { open, close },
          tue: { open, close },
          wed: { open, close },
          thu: { open, close },
          fri: { open, close },
          sat: item.saturdayOpen
            ? { open: '09:00', close: '13:00' }
            : { open: '', close: '', closed: true },
          sun: { open: '', close: '', closed: true },
        },
        sourceName: item.sourceName || sourceEngine,
        sourceUrl: sanitizeExternalUrl(citations[idx]?.url, cleanWebsite),
        lastVerifiedAt: today,
      };
    });

  return { clinics, citations, sourceEngine };
}

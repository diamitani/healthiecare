// Guide orchestration: PAL intake -> safety gate -> hybrid clinic search +
// RAG cited answer -> care plan. Deterministic core; optional model polish
// via Vercel AI Gateway when configured, never required, cost-capped.
import { emergencyMessage, palIntake, type PalIntake } from './pal.ts';
import { hybridSearch } from './retrieval.ts';
import { europePmcSearch, exaSearch, pubmedSearch, ragSearch, type Citation } from './rag.ts';

export interface GuideRequest { message: string; known?: Partial<PalIntake>; research?: boolean }
export interface GuideResponse {
  kind: 'emergency' | 'crisis' | 'clarify' | 'refusal' | 'care-plan';
  language: string; message: string; intake: PalIntake;
  clinics?: ReturnType<typeof hybridSearch>;
  citations: Citation[]; checklist?: string[]; callScript?: string;
  disclaimer: string; platformKey: 'healthie'; preview: true;
}
const DISCLAIMER = {
  en: 'Healthie is a care-navigation guide, not a doctor. This is general information, not medical advice or a diagnosis. Fees are estimates from posted schedules; call the clinic to confirm. Preview only, pending clinician review.',
  es: 'Healthie es una guía de navegación de atención, no un médico. Esto es información general, no consejo médico ni diagnóstico. Las tarifas son estimaciones de precios publicados; llame a la clínica para confirmar. Vista previa, pendiente de revisión clínica.',
};
function checklist(lang: string): string[] {
  return lang === 'es'
    ? ['Identificación con foto si la tiene', 'Comprobante de ingresos (talón de pago o carta de beneficios)', 'Comprobante del tamaño del hogar', 'Lista de medicamentos actuales', 'Resultados o registros anteriores si los tiene']
    : ['Photo ID if you have one', 'Proof of income (pay stub or benefits letter)', 'Proof of household size', 'List of current medications', 'Prior records or lab results if you have them'];
}
function callScript(lang: string, clinicName: string): string {
  return lang === 'es'
    ? `Hola, llamo para hacer una cita. No tengo seguro. ¿Ofrecen tarifa según ingresos y qué documentos debo llevar? Vi ${clinicName} en Healthie.`
    : `Hi, I am calling to make an appointment. I do not have insurance. Do you offer a sliding-scale fee based on income, and what documents should I bring? I found ${clinicName} on Healthie.`;
}
async function modelPolish(text: string, lang: string): Promise<string> {
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key || process.env.HEALTHIE_AGENT_MODEL_POLISH !== '1') return text;
  try {
    const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.HEALTHIE_AGENT_MODEL || 'openai/gpt-5-mini',
        max_tokens: 400,
        messages: [
          { role: 'system', content: `Rewrite plainly in ${lang === 'es' ? 'Spanish' : 'English'}. Keep every fact, number, and citation marker. Add nothing. No diagnosis.` },
          { role: 'user', content: text.slice(0, 4000) },
        ],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return text;
    const data: any = await res.json();
    return data?.choices?.[0]?.message?.content || text;
  } catch { return text; }
}

export async function runGuide(req: GuideRequest): Promise<GuideResponse> {
  const intake = palIntake(String(req.message || '').slice(0, 2000), req.known || {});
  const base = { language: intake.language, intake, citations: [] as Citation[],
    disclaimer: DISCLAIMER[intake.language], platformKey: 'healthie' as const, preview: true as const };
  if (intake.urgency === 'emergency' || intake.urgency === 'crisis') {
    return { ...base, kind: intake.urgency, message: emergencyMessage(intake) };
  }
  if (intake.diagnosisRequest) {
    return { ...base, kind: 'refusal', message: intake.language === 'es'
      ? 'No puedo diagnosticar ni recetar. Puedo ayudarle a encontrar una clínica de bajo costo cerca de usted y preparar preguntas para el médico. ¿Cuál es su código postal?'
      : 'I cannot diagnose or prescribe. I can help you find a low-cost clinic near you and prepare questions for the clinician. What is your ZIP code?' };
  }
  if (intake.missing.includes('zip')) {
    return { ...base, kind: 'clarify', message: intake.nextQuestion! };
  }
  const clinics = hybridSearch(req.message, {
    zip: intake.zip, service: intake.service, income: intake.annualIncomeUsd,
    household: intake.householdSize, limit: 3,
  });
  const rag = ragSearch(`${intake.service || 'primary care'} sliding scale documents coverage ${req.message}`, 3);
  const citations: Citation[] = rag.map((r) => r.citation);
  if (req.research) {
    const [pubmed, europe, exa] = await Promise.all([
      pubmedSearch(req.message, 3), europePmcSearch(req.message, 3), exaSearch(req.message, 3),
    ]);
    citations.push(...pubmed, ...europe, ...exa);
  }
  const top = clinics[0];
  const lines = intake.language === 'es'
    ? [`Encontré ${clinics.length} opciones cerca de ${intake.zip}. La primera es ${top?.name}. ${top?.feeEstimate}`,
       `Según las fuentes: ${rag[0]?.excerpt || ''} [1]`,
       intake.nextQuestion ? `Para afinar el precio: ${intake.nextQuestion}` : 'Llame para confirmar la tarifa y la cita.']
    : [`I found ${clinics.length} options near ${intake.zip}. First is ${top?.name}. ${top?.feeEstimate}`,
       `From trusted sources: ${rag[0]?.excerpt || ''} [1]`,
       intake.nextQuestion ? `To sharpen the fee estimate: ${intake.nextQuestion}` : 'Call to confirm the fee and appointment.'];
  const message = await modelPolish(lines.join('\n\n'), intake.language);
  return {
    ...base, kind: 'care-plan', message, clinics, citations,
    checklist: checklist(intake.language),
    callScript: top ? callScript(intake.language, top.name) : undefined,
  };
}
export async function logAgentRun(intake: PalIntake, resultCount: number): Promise<void> {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/rest/v1/agent_runs`, {
      method: 'POST',
      headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json',
        'content-profile': 'healthie', prefer: 'return=minimal' },
      body: JSON.stringify({ platform_key: 'healthie', intent: intake.rawConcernCategory,
        household_size: intake.householdSize || null, income_band: intake.incomeBand || null,
        zip: intake.zip || null, result_count: resultCount }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch { /* logging never blocks guidance */ }
}

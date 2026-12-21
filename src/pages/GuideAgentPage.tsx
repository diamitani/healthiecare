import { useState } from 'react';
import { safeJson } from '../lib/fetchJson.ts';
import { AlertTriangle, Send } from 'lucide-react';

interface GuideResult {
  kind: string; message: string; disclaimer: string;
  clinics?: Array<{ name: string; address: string; phone: string; feeEstimate: string; verificationStatus: string; source?: string; checkedDate?: string }>;
  citations?: Array<{ title: string; url: string; source: string }>;
  checklist?: string[]; callScript?: string;
  intake?: Record<string, unknown>;
}
export default function GuideAgentPage() {
  const [input, setInput] = useState('I need a doctor near 60626, no insurance, household of 2, we make about $28,000 a year');
  const [known, setKnown] = useState<Record<string, unknown>>({});
  const [result, setResult] = useState<GuideResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function ask() {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/agent/guide', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: input, known }),
      });
      const data: any = (await safeJson(res)) || {};
      if (!res.ok) throw new Error(data.error || 'Guide unavailable');
      setResult(data);
      if (data.intake) setKnown(data.intake);
    } catch (e) { setError(e instanceof Error ? e.message : 'Guide unavailable'); }
    setBusy(false);
  }
  const emergency = result?.kind === 'emergency' || result?.kind === 'crisis';
  return (
    <div className="bg-[#F5F1E7] py-12">
      <div className="mx-auto max-w-3xl px-6">
        <p className="text-xs font-medium text-[#01696f]">Preview · Pending clinician review · Not medical advice</p>
        <h1 className="mt-2 font-editorial text-4xl font-medium text-[#1B2420]">Healthie Guide</h1>
        <p className="mt-3 text-[#52605A]">Tell me what care you need, your ZIP, household size, and rough income. I will find low-cost clinics, estimate the sliding-scale fee, and give you a call script. English or Spanish. Emergencies: call 911. Crisis: call or text 988.</p>
        <div className="mt-6 flex gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask()}
            className="flex-1 rounded-lg border border-[#E2DACB] bg-white px-4 py-3" aria-label="Your concern" />
          <button onClick={ask} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[#01696f] px-5 py-3 text-white disabled:opacity-50">
            <Send size={16} /> {busy ? 'Thinking' : 'Ask'}
          </button>
        </div>
        {error && <p className="mt-4 text-red-700">{error}</p>}
        {result && (
          <div className={`mt-6 rounded-xl border p-6 ${emergency ? 'border-red-300 bg-red-50' : 'border-[#E2DACB] bg-[#FDFBF6]'}`}>
            {emergency && <AlertTriangle className="mb-2 text-red-700" />}
            <p className="whitespace-pre-wrap leading-relaxed">{result.message}</p>
            {result.clinics?.map((c) => (
              <div key={c.name + c.address} className="mt-4 border-t border-[#E2DACB] pt-4">
                <p className="font-medium">{c.name} <span className="text-xs text-[#01696f]">{c.verificationStatus}</span></p>
                <p className="text-sm text-[#52605A]">{c.address} · {c.phone}</p>
                <p className="text-sm">{c.feeEstimate}</p>
                {c.source && <p className="text-xs text-[#52605A]">Source: {c.source} {c.checkedDate && `· checked ${c.checkedDate}`}</p>}
              </div>
            ))}
            {result.checklist && (<><h2 className="mt-5 font-medium">Bring</h2>
              <ul className="list-disc pl-5 text-sm">{result.checklist.map((x) => <li key={x}>{x}</li>)}</ul></>)}
            {result.callScript && (<><h2 className="mt-5 font-medium">Call script</h2>
              <p className="rounded bg-white p-3 text-sm italic">{result.callScript}</p></>)}
            {result.citations && result.citations.length > 0 && (<><h2 className="mt-5 font-medium">Sources</h2>
              <ol className="list-decimal pl-5 text-sm">{result.citations.map((c) => (
                <li key={c.url}><a className="text-[#01696f] underline" href={c.url} target="_blank" rel="noreferrer">{c.title}</a> · {c.source}</li>))}</ol></>)}
            <p className="mt-5 text-xs text-[#52605A]">{result.disclaimer}</p>
          </div>
        )}
      </div>
    </div>
  );
}

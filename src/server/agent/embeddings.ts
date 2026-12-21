// Embedding providers. Default zero-cost deterministic hashing embedding
// (1536-dim to match healthie.clinic_embeddings vector(1536)); production can
// switch to a hosted model via EMBEDDING_PROVIDER=gateway|gemini without
// schema change. Model name is stored per row, so mixed corpora stay honest.
export const EMBEDDING_DIM = 1536;
export const HASH_MODEL = 'healthie-hash-1536-v1';
const SYNONYMS: Record<string, string[]> = {
  dental: ['dentist', 'teeth', 'tooth', 'oral'], dentist: ['dental'],
  mental: ['therapy', 'behavioral', 'counseling'], therapy: ['mental'],
  vision: ['eye', 'optometry'], pharmacy: ['prescription', 'medication'],
  primary: ['medical', 'doctor', 'checkup'], doctor: ['primary', 'medical'],
  kids: ['pediatrics', 'children'], children: ['pediatrics'],
  pregnant: ['prenatal', 'obgyn'], spanish: ['espanol', 'bilingual'],
  free: ['sliding', 'uninsured'], cheap: ['sliding', 'affordable'],
  muela: ['dental'], medico: ['primary', 'medical'], clinica: ['clinic'],
};
function tokens(text: string): string[] {
  const base = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  const out = [...base];
  for (const t of base) for (const s of SYNONYMS[t] || []) out.push(s);
  for (let i = 0; i + 1 < base.length; i++) out.push(`${base[i]}_${base[i + 1]}`);
  return out;
}
function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function hashEmbed(text: string): number[] {
  const v = new Array(EMBEDDING_DIM).fill(0);
  for (const t of tokens(text)) {
    const h = hash32(t);
    v[h % EMBEDDING_DIM] += (h & 0x100) ? 1 : -1;
    v[(h >> 8) % EMBEDDING_DIM] += 0.5;
  }
  const norm = Math.sqrt(v.reduce((a, b) => a + b * b, 0)) || 1;
  return v.map((x) => x / norm);
}
export function cosine(a: number[], b: number[]): number {
  let d = 0; for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d;
}
export async function embedText(text: string): Promise<{ vector: number[]; model: string }> {
  const provider = process.env.EMBEDDING_PROVIDER || 'hash';
  if (provider === 'gateway' && process.env.AI_GATEWAY_API_KEY) {
    const model = process.env.EMBEDDING_MODEL || 'openai/text-embedding-3-small';
    const res = await fetch('https://ai-gateway.vercel.sh/v1/embeddings', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.AI_GATEWAY_API_KEY}` },
      body: JSON.stringify({ model, input: text.slice(0, 8000), dimensions: EMBEDDING_DIM }),
    });
    if (res.ok) {
      const data: any = await res.json();
      const vector = data?.data?.[0]?.embedding;
      if (Array.isArray(vector) && vector.length === EMBEDDING_DIM) return { vector, model };
    }
  }
  return { vector: hashEmbed(text), model: HASH_MODEL };
}

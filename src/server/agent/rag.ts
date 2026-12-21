// RAG guide retrieval + research tools. Source hierarchy: trusted corpus
// (CDC/NIH/HRSA) > journals (PubMed/Europe PMC) > Exa web. Every factual
// answer must carry citations; no citation means no claim.
import fs from 'fs';
import path from 'path';
import { cosine, hashEmbed } from './embeddings.ts';

export interface GuideDoc {
  slug: string; title: string; body: string; source_name: string;
  source_url: string; source_date?: string; license_note?: string;
}
export interface Citation { title: string; url: string; source: string; date?: string }

const FALLBACK: GuideDoc[] = [
  { slug: 'hrsa-sliding-fee', title: 'Sliding fee discounts at health centers',
    body: 'Federally funded health centers must offer a sliding fee discount based on household size and income, and cannot deny service because a patient cannot pay. People at or below the federal poverty guideline pay no more than a nominal charge; partial discounts apply up to 200 percent of the guideline. Bring proof of income and household size so the front desk can set your discount class.',
    source_name: 'HRSA', source_url: 'https://bphc.hrsa.gov/compliance/compliance-manual/chapter-4' },
  { slug: 'documents-to-bring', title: 'Documents to bring to a sliding-scale visit',
    body: 'Bring a photo ID if you have one, proof of income such as a recent pay stub or benefits letter, proof of household size, a list of current medications, and any prior records or lab results. If you lack a document, still go: many clinics can start care and complete paperwork with you.',
    source_name: 'Healthie guide', source_url: 'https://www.hrsa.gov/get-health-care' },
  { slug: 'crisis-988', title: 'Mental health crisis help',
    body: 'Call or text 988 in the United States for the Suicide and Crisis Lifeline, free and confidential, 24 hours a day, with Spanish available. Call 911 for immediate danger.',
    source_name: 'SAMHSA', source_url: 'https://988lifeline.org/' },
];
let corpusCache: Array<GuideDoc & { embedding: number[] }> | null = null;
export function loadCorpus() {
  if (corpusCache) return corpusCache;
  let docs: GuideDoc[] = FALLBACK;
  const file = path.join(process.cwd(), 'data', 'guide-corpus.json');
  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      const arr = Array.isArray(parsed) ? parsed : parsed.documents;
      if (Array.isArray(arr) && arr.length) docs = arr;
    } catch { /* keep fallback */ }
  }
  corpusCache = docs.map((d) => ({ ...d, embedding: hashEmbed(`${d.title} ${d.body}`) }));
  return corpusCache;
}
export function ragSearch(query: string, limit = 3) {
  const q = hashEmbed(query);
  return loadCorpus()
    .map((d) => ({ doc: d, score: cosine(q, d.embedding) }))
    .sort((a, b) => b.score - a.score).slice(0, limit)
    .map(({ doc, score }) => ({
      title: doc.title, excerpt: doc.body.slice(0, 420),
      citation: { title: doc.title, url: doc.source_url, source: doc.source_name, date: doc.source_date } as Citation,
      score: Math.round(score * 1000) / 1000,
    }));
}
export async function exaSearch(query: string, limit = 5): Promise<Citation[]> {
  const key = process.env.EXA_API_KEY || process.env.EXA_AI_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch('https://api.exa.ai/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'user-agent': 'HealthieBot/1.0' },
      body: JSON.stringify({ query, numResults: limit, type: 'auto' }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) return [];
    const data: any = await res.json();
    return (data.results || []).map((r: any) => ({
      title: r.title || r.url, url: r.url, source: 'Exa web search', date: r.publishedDate,
    }));
  } catch { return []; }
}
export async function pubmedSearch(query: string, limit = 5): Promise<Citation[]> {
  try {
    const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${limit}&tool=healthie&email=guide@healthie.example&term=${encodeURIComponent(query)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return [];
    const data: any = await res.json();
    const ids: string[] = data?.esearchresult?.idlist || [];
    return ids.map((id) => ({ title: `PubMed article ${id}`, url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`, source: 'PubMed' }));
  } catch { return []; }
}
export async function europePmcSearch(query: string, limit = 5): Promise<Citation[]> {
  try {
    const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&pageSize=${limit}&query=${encodeURIComponent(query)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return [];
    const data: any = await res.json();
    return (data?.resultList?.result || []).map((r: any) => ({
      title: r.title || 'Europe PMC article',
      url: r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/article/${r.source}/${r.id}`,
      source: 'Europe PMC', date: r.firstPublicationDate,
    }));
  } catch { return []; }
}

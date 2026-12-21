# I · Project Master Doc — Healthie v2 Agent

## 1. Overview
Healthie v2 is a conversational care-navigation agent for uninsured/underinsured people: PAL-format intake understands the concern, semantic+structured search finds affordable clinics, RAG + journal + Exa retrieval answers with citations, and the agent delivers a concrete care plan. Business case: dataset + API/MCP licensing, verified clinic listings, grants; patients never pay to search. One-Must-Act 100/0/1 in Artifact A.

## 2. Project Goals (KPIs & Reporting)
North star: resolved navigations/month. KPI tree, baselines, targets in Artifact C. Milestones: Phase 0 schema gate → 1-gate pilot (60626 EN/ES) → Chicago → national → partner API.

## 3. KPI Reporting Framework
Platforms: Supabase telemetry tables + eval dashboard in repo + monthly scorecard doc. Source: agent_sessions, api usage, eval harness. Display: owner dashboard (platform_key filtered). KPI types: outcome, safety, quality, cost, revenue-path. Cadence daily ops / weekly quality / monthly scorecard. **P&L ownership: Patrick Diamitani.**

## 4. Features (NPAO + 4Ds)
| Feature | NPAO | Phase |
|---|---|---|
| Schema-maximization gate verification | N | PreD/Phase 0 |
| PAL intake + red-flag screen | N | D1-D2 |
| pgvector hybrid clinic search | N | D2 |
| RAG trusted corpus + citations | N | D2 |
| PubMed/Europe PMC + Exa retrieval | A | D2 |
| Care plan, script, checklist | N | D2 |
| Spanish parity | N | D2-D3 |
| Eval suite + clinician gate | N | D2-D3 |
| API/MCP agent tools | A | D3 |
| Reminders, coverage guidance | P | D3 |
| Partner tiers, dataset licensing | O | D4+ |

## 5. End Users
Uninsured/underinsured adults (primary, mobile, low health-literacy, EN/ES), clinic staff claiming listings, partner developers/agents via API/MCP, Patrick as owner/operator.

## 6. Tech Stack
Production: Vercel AI SDK + AI Gateway (model routing, budget caps), master Supabase (Postgres 17, pgvector, RLS, platform_key), healthiecare repo, Exa search, PubMed E-utilities, Europe PMC, MedlinePlus. Cloudflare durable runtime/Rostr for long-running enrichment/eval jobs where fitting. Dev: preview deploys, eval CI.
**Key sheet (pointers only):** Exa key in Drive api-keys sheet row 'exa.ai' + Vercel EXA_AI_API_KEY; Supabase Management token in Secure Vault custom.supabase-management; GitHub/Vercel via connectors. No values in repo/docs.
**Data resources / RAG DAL findings:**
- Hybrid search: pgvector + full-text fused with Reciprocal Rank Fusion is the documented Supabase pattern; HNSW index, RLS applies through RPC. https://gamechangerlabs.io/blog/supabase-hybrid-search-rrf
- Medical RAG: guideline retrieval raised groundedness to 51-89% and cut hallucination 42%→4% in a 2026 benchmark; citation-enforced prompting improves source adherence. https://mdpi-res.com/d_attachment/diagnostics/diagnostics-16-02456/article_deploy/diagnostics-16-02456.pdf?version=1785816191
- Triage risk: top model 84.6% accuracy yet fabrication in 69.2% of explanations — accuracy alone is not safety; under/over-triage and faithfulness must be evaluated separately. https://vldb.org/2026/Workshops/VLDB-Workshops-2026/BioDMS/BioDMS26_6.pdf
- Dynamic red-teaming finds failures static benchmarks miss (privacy, bias, hallucination). https://arxiv.org/abs/2508.00923v1
- PubMed E-utilities free, 3 req/s (10 with key), tool+email params; Europe PMC free, no key, ~10 req/s, open-access full text. https://docs.consensus.app/api-comparison/pricing-and-privacy
- MedlinePlus Connect/Web Service free, no key, EN/ES plain-language topics, public-domain summaries with attribution, rate limits ~85-100/min. https://agentgid.com/resources/medlineplus-connect-web-service/

## 7. Build Plan
Phase 0 schema gate → D1 design (PAL schema, corpus, evals) → D2 develop (search, RAG, agent, UI) → D3 deploy (pilot, clinician gate) → D4 debug/scale. Detail: Artifact J.

## 8. Deployment Plan
Preview first, pilot ZIP-gated, feature flag, rollback to v1 finder, owner-only admin, API keys rate-limited, no public launch before brand clearance + clinician sign-off.

## 9. Testing Plan
Unit/integration; retrieval recall@k; citation accuracy sampling; red-flag suite (100% recall gate); refusal/adversarial red-team; Spanish parity; load/cost; Jev backend QA (secrets, RLS, auth gaps) BLOCK = not done; cross-model testing agent fresh-checkout pass required before PR/merge per Patrick rule.

## 10. Tools & Scripts
healthiecare repo scripts (import, refresh-hrsa), new scripts/agent/* (embed-clinics, ingest-corpus, eval-run), Exa API POST https://api.exa.ai/search x-api-key + real User-Agent, PubMed eutils, Europe PMC REST, MedlinePlus Connect.

## 11. Documentation Needed
This POP package; API/MCP docs + OpenAPI; dataset card; safety/clinician review doc; user help EN/ES; runbook. Owner: Patrick/Bet.

## 12. Next Steps
First Necessity: Phase 0 gate verification the moment schema maximization reports done (Artifact K checklist). Then D1 PAL schema + eval set.

## 13. Collaborators
Owner Patrick; builder Bet/agents; clinician reviewer TBD (Patrick decision); clinics as claimants; partners later.

## 14. PRD summary + risks
Full PRD Artifact E. Top risks: under-triage/hallucination (mitigate: rules-first red flags, citations, evals, clinician gate), stale prices (checked dates, verification queue), PHI/HIPAA creep (minimization, counsel gate before clinic integrations), cost blowout (Gateway caps, cache, model routing), licensing (public-domain corpus first), dependency on schema maximization (Phase 0 gate, no parallel schema forks).

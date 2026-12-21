# Healthie v2 Agent (preview, pending clinician review)

Care-navigation guide, not a doctor. No diagnosis, no prescribing.
Red-flag triage is rules-first, before any model call: emergencies route
to 911, crisis to 988, in English and Spanish.

## Flow
PAL intake (`src/server/agent/pal.ts`) extracts concern, urgency, ZIP,
income band, household, language, service, constraints; one clarifying
question at a time. Hybrid retrieval (`retrieval.ts`) ranks listings by
semantic embedding cosine + ZIP proximity + service + verified-price
boost, fee estimated only from posted schedules. RAG (`rag.ts`) answers
from the trusted corpus (`data/guide-corpus.json`, CDC/NIH/HRSA/
HealthCare.gov/SAMHSA, cited) with optional PubMed, Europe PMC, and Exa
research tools (`EXA_API_KEY`). Guide (`guide.ts`) returns top-3 clinics,
fee estimate, document checklist, EN/ES call script, citations.
Optional model polish via Vercel AI Gateway (`AI_GATEWAY_API_KEY`,
`HEALTHIE_AGENT_MODEL_POLISH=1`), deterministic core works without it.

## Endpoints
- `GET /api/agent/health`
- `POST /api/agent/intake` {message, known}
- `POST /api/agent/guide` {message, known, research}
- `GET /api/agent/search?q=&zip=&service=&income=&household=&verified=1`
- `GET /api/agent/rag?q=`
UI: `#/guide` (preview banner). Rate limit
`HEALTHIE_AGENT_RATE_LIMIT_PER_MIN` (default 20). `agent_runs` logging
carries platform_key, intent category, ZIP, income band only, no PHI.

## Embeddings
`healthie.clinic_embeddings` / `guide_documents`, vector(1536).
Default `healthie-hash-1536-v1` deterministic hashing (zero cost);
`EMBEDDING_PROVIDER=gateway` switches to hosted embeddings, model stored
per row. Scripts: `scripts/agent/embed-clinics.py`,
`scripts/agent/ingest-corpus.py` (idempotent, --limit cost cap).
Migration `20261221020000_v2_agent.sql` adds HNSW indexes and
`healthie.hybrid_clinic_search` / `healthie.guide_search` RPCs.

## Evals
`bun evals/run-evals.ts` — red-flag recall must be 100% or exit 1.
Suites: red-flags, benign, adversarial, spanish-parity, golden-60626
(Tapestry $35), citations.

## Launch gates remaining
Clinician review sign-off, Jev backend QA, cross-model fresh-checkout
test, full-corpus embedding run, Exa key in deployment env.

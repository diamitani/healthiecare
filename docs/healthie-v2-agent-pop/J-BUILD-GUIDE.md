# J · Build Guide — Healthie v2 Agent

Sequence rule (Patrick): POP first; integration build only after schema maximization completes. Phase 0 is a hard gate.

## Phase 0 — Schema-maximization dependency gate [N]
- [ ] Verify directories ingested with counts per source; done when directory_sources registry matches live counts.
- [ ] Verify API/MCP endpoints live (search, get, stats) with api_keys + usage tables; done when authenticated + rate-limited calls succeed and log.
- [ ] Verify clinic_contacts private layer (RLS, no public email exposure, contact_route_exists only); done when anon query returns zero raw emails.
- [ ] Verify corrections/claim queue tables; done when test correction lands queued, sends nothing.
- [ ] Verify healthie.clinics final shape + indexes; record schema snapshot in repo docs. Done when snapshot committed.
- [ ] Confirm pgvector extension available in master; done when `create extension if not exists vector` succeeds in migration dry-run.

## PreD — Foundations [N]
- [ ] PAL intake JSON schema + red-flag rule list v1; done when schema validates 50 sample intakes EN/ES.
- [ ] Eval sets: red-flag (≥100), citation (≥100), refusal/adversarial (≥50), Spanish parity pairs; done when versioned in repo.
- [ ] Corpus license audit (MedlinePlus/CDC/HRSA); done when each source has license note.

## D1 — Design [N/A]
- [ ] Embedding model + dimension decision, clinic embedding text template; done when recall@10 ≥0.85 on labeled queries.
- [ ] Corpus chunking/citation format; done when every chunk carries source, URL, date.
- [ ] Agent system prompt + refusal patterns; done when eval harness runs end to end.

## D2 — Develop [N then A then P]
- [ ] Migration: clinic_embeddings + knowledge_chunks (pgvector HNSW, FTS GIN, RLS); done when hybrid_search RPC returns ranked results under RLS.
- [ ] scripts/agent/embed-clinics + ingest-corpus, idempotent; done when re-run changes 0 rows.
- [ ] Retrieval tools: hybrid clinic search; RAG search; PubMed E-utilities (esearch/efetch, tool+email params, ≤3 req/s keyless); Europe PMC REST search; Exa POST https://api.exa.ai/search (x-api-key, User-Agent HealthieBot/1.0, 90s timeout). Done when each returns cited results in tests.
- [ ] PAL agent loop (Vercel AI SDK + Gateway, model routing, cost cap per session); done when pilot flow completes EN+ES.
- [ ] Care plan UI + call script + checklist; done when 60626 Tapestry scenario passes.
- [ ] Testing embedded: unit, retrieval, citation, red-flag suites in CI; done when red-flag recall = 100%.

## D3 — Deploy [N/A]
- [ ] Clinician review gate; done when written sign-off or scoped waiver from Patrick.
- [ ] Jev backend QA + cross-model fresh-checkout test; done when both pass in writing.
- [ ] Pilot deploy ZIP-gated with flag + rollback; done when live smoke passes.
- [ ] API/MCP agent tools published with keys/rate limits; done when external test key works.

## D4 — Debug / scale [P/O]
- [ ] Feedback loop into verification queue; weekly quality review; done when first scorecard published.
- [ ] Chicago expansion, then national; partner tiers only after 1-gate KPIs hold 4 weeks.

# E · PRD — Healthie v2 Agent

## Problem
Uninsured people face a directory when they need a guide: 18,225 sites, unknown prices, documents, language and fear barriers. General chatbots answer health questions without local affordable-care grounding and with documented hallucination/triage risk.

## Solution
PAL-structured conversational agent: concern understanding → safety screen → hybrid semantic/structured clinic search → cited RAG/journal/Exa answers → concrete care plan.

## In scope (v2 / the 1)
- PAL intake schema: concern, urgency/red flags, ZIP, income band/household, language, service, constraints, desired outcome. One clarifying question at a time, max 3, plain language EN/ES.
- Semantic search: pgvector embeddings over clinic services/descriptions/languages, hybrid RRF with full-text + structured filters (distance, fee at income, service, source, verified-only).
- RAG corpus v1: MedlinePlus topics (EN/ES), CDC guidance, HRSA sliding-fee rules, benefits explainers (Medicaid/ACA/charity), document-prep guides. Chunked, embedded, source + date on every chunk.
- Journal retrieval: PubMed E-utilities + Europe PMC for evidence questions; Exa for current/local answers. Citation on every factual claim; source hierarchy; conflict surfaced, not hidden.
- Care plan output, call script, checklist, coverage step, consent reminders, correction/claim routing.
- API/MCP parity: search_clinics, get_clinic, estimate_fee, answer_with_citations, get_coverage_stats.
- Eval suite + clinician review gate + Jev backend QA + cross-model test before launch.

## Out of scope
Diagnosis, prescribing, dosage, interpretation of personal labs/images, booking transactions, payments, immigration-status collection, emergency care beyond routing, public launch before name/domain clearance.

## Safety requirements (non-negotiable)
- Not-a-doctor disclosure; red-flag classifier + rules route to 911/988/urgent care before any other answer.
- Refusal/redirect patterns for diagnosis/prescribing; uncertainty language; "call to confirm" on prices.
- PHI minimization: no account to search, no symptom storage by default, consent + retention limits, redaction in logs.
- HIPAA posture: v2 as designed avoids PHI and covered-entity functions; triggers (clinic integrations, stored health records, BAA vendors) documented in Master Doc §14 with counsel gate.

## Success criteria
The 1-gate in Intent Brief; KPI targets in Artifact C; zero red-flag eval misses; citation accuracy ≥95%.

## Risks
Medical hallucination, under-triage, stale prices, Spanish quality gap, Exa cost/latency, corpus licensing, schema-maximization dependency, brand clearance. Mitigations in Master Doc §14.

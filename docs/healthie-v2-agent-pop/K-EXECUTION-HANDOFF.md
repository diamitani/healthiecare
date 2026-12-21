# K · Execution Handoff Script — Healthie v2 Agent

## Context
POP package complete Dec 21, 2026. Integration build fires only when schema maximization (directories/API/MCP/email enrichment) reports done. Repo diamitani/healthiecare; master Supabase healthie schema; platform_key='healthie'.

## Gate verification checklist (run first, report counts)
1. directory_sources counts match live tables. 2. API/MCP search+stats 200 with key, usage logged. 3. clinic_contacts RLS: anon sees no raw emails. 4. Corrections queue accepts test row. 5. clinics count + verified-price count recorded. 6. pgvector available. Any failure: stop, report exact gap, do not fork schema.

## Execution prompt (copy-paste)
"Build Healthie v2 agent per POP package in docs/healthie-v2-agent-pop/ (Artifacts A-K). Start with Phase 0 gate verification; if green, execute Build Guide PreD→D3 in NPAO order. PAL intake, red-flag rules first, pgvector hybrid search, RAG corpus with citations, PubMed/Europe PMC/Exa retrieval, care plan EN/ES, eval suites in CI, Jev backend QA and cross-model test before merge. Patients never pay; no PHI storage by default; prices only with source+date. Report counts and eval results exactly; never claim live without verification."

## Guardrails
Hard stops: expose secrets, destructive DB commands, send outreach, charge patients, diagnosis/prescribing features, public launch without clinician gate + brand clearance. Confirm first: production writes outside Build Guide, batch ops >10 records, new paid services. Autonomous: read APIs/docs, write repo files, run tests/evals, preview deploys per standing approval.

## Abort conditions
Red-flag eval miss, citation accuracy <95%, RLS leak, cost/session >2x cap, schema gate failure. Escalate to Patrick with evidence.

## Handoff chain
Patrick → Bet (POP) → integration builder agent → cross-model tester → Patrick pilot review.

# A · Intent Brief — Healthie v2 Agent (PAL)

**Date:** 2026-12-21 · **Owner:** Patrick Diamitani · **Platform key:** `healthie`
**Raw ask (Patrick, 01:21 CST):** "create a pop plan to build the v2 agent as well, using semantic search and pal format to understand user concern, rag + exa ai search or other search to find answers across the web and in journals etc and to be a true guide and resource for the user"
**Sequence update (Patrick):** "then integrate those features once you are done maximising the database schema" — POP plan first, integration build only after schema maximization (directories / API / MCP / email enrichment) reports done.

## PAL extraction
- **Primary intent:** Build a conversational care-navigation agent on top of Healthie v1 (free/sliding-scale clinic finder) that understands a user's concern in plain language, finds the right affordable care, and guides them end to end.
- **Domain:** Healthcare access navigation for uninsured/underinsured people. Not diagnosis, not treatment.
- **Subject:** Healthie v2 agent: PAL intake → semantic + structured clinic search → RAG over trusted corpus + Exa/journal retrieval → cited guidance + care plan.
- **Constraints:** Patients never pay to search. No account/PHI required to search (v1 rule carries). English/Spanish parity. Prices only with source + checked date. Master Supabase shared project (healthie schema) until Oracle migration. Patrick stack: Vercel AI SDK + Gateway, Supabase, Cloudflare durable runtime/Rostr where fitting, Exa.
- **Desired output:** This POP package (A/B/C/D/E/I/J/K), then a gated integration build.

## Assumptions stated instead of interview (Patrick pre-answered)
1. Outcome = resolved navigation (user reaches a real, affordable, appropriate clinic with a plan), not chat engagement.
2. Working model = chat-first guide inside Healthie site + same tools exposed via v1 API/MCP.
3. Tools = pgvector semantic search, RAG corpus (CDC/NIH/MedlinePlus/HRSA), PubMed/Europe PMC, Exa web search.
4. Knowledge we have = 18,225 HRSA sites in master Supabase, verified-price layer, directories/API/MCP/email enrichment in flight.
5. Gaps researched in RAG DAL brief inside Master Doc §6/§14: pgvector hybrid search, medical RAG safety evals, journal APIs, MedlinePlus.

## One-Must-Act pre-pass
- **100:** 10,000 resolved navigations/month with ≥95% citation accuracy and 100% red-flag escalation recall on eval set, Spanish parity within 5 points, cost ≤ $0.50/resolved session. Exit math: API/MCP licensing + verified clinic listings + grants; patients free forever.
- **0 (measured):** v1 finder live in preview, 18,225 sites loaded to master, 106 verified-price sites, 0 agent sessions, 0 resolved navigations, name/domain unverified, schema maximization in flight.
- **1 (smallest whole unit):** One ZIP (60626), English+Spanish, PAL intake → top-3 clinic matches with verified/at-income price → call script + document checklist → cited answer, passing red-flag + citation evals and clinician review. Nothing multiplies until the 1 passes all five gates (works / safe / watchable / proves demand / takes money path defined).

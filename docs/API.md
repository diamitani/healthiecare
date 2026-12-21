# Healthie Official API + MCP

Base: same host as the Healthie site. OpenAPI: `/api/v1/openapi.json`
(repo: docs/openapi.json). Dataset card: docs/DATASET-CARD.md.

## REST v1
- `GET /api/v1/clinics?zip=60626&verifiedPriceOnly=true`
  params: q, zip, state, city, service, source, verifiedPriceOnly,
  maxFeeUsd, limit (max 200), offset
- `GET /api/v1/clinics/:id`
- `GET /api/v1/stats` coverage by source + verification status
- `GET /api/v1/directories` registry incl. link-out sources + licenses
- `POST /api/v1/calculator` {householdSize, annualIncomeUsd} -> %FPL band
- `POST /api/v1/corrections` queue correction/claim; sends nothing

## MCP
`POST /mcp` streamable HTTP JSON-RPC: initialize, tools/list, tools/call.
Tools: search_clinics, get_clinic, estimate_sliding_fee,
get_coverage_stats, list_directories, submit_correction.

## Auth, tiers, rate limits
Optional `X-API-Key`. Anonymous free: 60 req/min/IP. Free key: 120,
pro: 600, partner: 3000. Keys tied to platform_key='healthie'
(healthie.api_keys, hashed storage, healthie.api_usage logging).
Pricing not enabled; Patrick pricing decision pending. No charges.

## Guardrails
No PHI accepted. Emergency: call 911. Prices are sourced posted
schedules, not quotes; call to confirm. Raw contact emails never
exposed; only contact_route_exists. Eligibility-restricted listings
labeled (VA veterans, Ryan White HIV, Title X, dental schools verify).

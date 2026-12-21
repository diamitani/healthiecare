# Healthie Dataset Card

Free and sliding-scale clinic directory for uninsured people.
Platform key: `healthie` (Diamitani Industries associate key).
Canonical site: https://healthie.longlivemonarch.com
API: https://healthie.longlivemonarch.com/api/v1 · MCP: https://healthie.longlivemonarch.com/mcp
System of record: master Supabase project, `healthie` schema
(shared until Oracle migration; plain Postgres, portable).

## Is it valuable?
Yes, with honest limits. The HRSA base alone is public and copyable.
The value is the joined layer: verified posted sliding-fee schedules
with source + checked date, UDS service lines, multi-directory
coverage (Ryan White, Title X, dental schools), dedupe across
directories, private contact layer, and an official API/MCP endpoint.
That combination does not exist as one open dataset today. It is
valuable to agents/apps answering "where can I afford care", to
clinics wanting verified listings, and as a distribution surface.
It is not a medical-advice or eligibility-determination dataset.

## Coverage (2026-12-21)
- HRSA health centers: 18,225 sites; 106 verified-price, 44 services-only,
  8,552 UDS service-line sites.
- Ryan White: 2,196 rows, 1,869 net-new after dedupe.
- Title X: 2,859 service sites, 2,520 net-new. IHS: 1,107 facilities, 1,046 net-new (AI/AN eligible only). Total 24,059.
- Dental/hygiene schools (IPEDS): 401, 399 net-new.
- Link-out/partner-pending: NAFC, SAMHSA FindTreatment, IHS, VA,
  SBHA, ADEA/CODA, NeedyMeds, Open Path, CDC NPIN, 211, findhelp.
  See data/directories-registry.json for license + blocked reason.

## Schema
healthie.clinics, org_profiles, directory_sources, directory_listings,
all_listings (view), clinic_contacts (private, RLS, never public),
enrichment_facts, api_keys, api_usage, corrections,
clinic_embeddings + guide_documents (pgvector, agent-ready),
agent_runs (no PHI columns).

## Licenses
Federal sources public domain / public download (HRSA CC0, OPA
directory, NCES IPEDS cite). Verified prices checked on clinic-owned
pages with source URL + date. Link-out directories are not copied.
Contact emails: private layer only; public API exposes
contact_route_exists boolean, never raw emails.

## Refresh
HRSA daily, Title X monthly, Ryan White/IPEDS annual, enrichment
batches scheduled. Self-update workflow in repo; secrets by name:
SUPABASE_ACCESS_TOKEN, EXA_API_KEY.

## Known limits
- Prices only where posted; most listings price-not-posted, call to confirm.
- Title X PDF parse: wrapped names/addresses occasionally truncated.
- IPEDS proves program exists, not a public clinic or fees.
- Ryan White source dated Dec 2024 (annual).
- Eligibility-restricted sources labeled (VA veterans, Ryan White HIV,
  IHS eligible populations, Open Path income cap + $65 membership).

## Versioning
Dataset version = checked_date per source in registry. Changelog in
git history; schema migrations in supabase/migrations/.
Kaggle/Hugging Face package: prepared locally only, not published
without Patrick's tap. Public-safe sample: data/directories/*.csv
(no emails; contacts never exported).

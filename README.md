# Healthie — Free Clinic Finder & Directory

Healthie helps uninsured people find a doctor who charges what they can
actually pay: free and sliding-scale clinics with verified posted prices
where clinics publish them.

Canonical site: https://healthie.longlivemonarch.com
API: `https://healthie.longlivemonarch.com/api/v1` · MCP: `https://healthie.longlivemonarch.com/mcp` · Agent (preview): `https://healthie.longlivemonarch.com/api/agent/health`
See docs/API.md.

## Data: all 18,225 sites

`data/parts/healthie-sites-*.csv` (6 parts, assembled by the import
script; split for GitHub push size limits) is the full directory: 18,225 HRSA
clinic sites (17,329 FQHC + 896 Look-Alike, 59 states/territories, HRSA
dataset 2026-12-20) with Healthie enrichment on every row:

- 106 sites at 8 organizations with **verified posted sliding-scale prices**
  (checked on each clinic's own page, with source and checked date)
- 44 sites at 2 organizations, services verified, price not posted
  (call to confirm; no dollar figure is ever invented)
- 8,434 sites with HRSA UDS 2025 reported service lines
- 9,641 sites not yet enriched (blank enrichment fields, honestly labeled)

## Database: master Supabase, `healthie` schema

Healthie shares Patrick's master Supabase project
(ref `zuhacughnenhongixfre`, "Supabase - Master Github") with his other
apps until the Oracle migration. Following the established pattern,
Healthie lives in its own **`healthie` schema**, never `public`:

- `healthie.clinics` — one row per site, all 27 CSV columns preserved,
  typed where safe, GIN indexes on service lists, RLS public read
- `healthie.org_profiles` — canonical per-organization verified profiles
  (the 10 enriched orgs)
- `healthie.import_runs` — audit log with reconciled counts per load

Schema: `supabase/migrations/20261221010900_healthie_schema.sql`
(additive, idempotent). The older `supabase/schema.sql` describes the
app's original `public.*` tables and is left untouched.

Oracle portability: plain PostgreSQL throughout. The only
Supabase-specific pieces are the RLS policies and anon/authenticated
grants at the bottom of the migration; drop those on Oracle and keep
tables, indexes, and data. The import script's `--database-url` mode
loads any Postgres directly.

For the Supabase REST API to serve this schema, add `healthie` to the
project's exposed schemas (Dashboard > Settings > API > Exposed
schemas). Direct SQL and server-side access work without that.

## Loading / refreshing the data

```bash
# Parse + count only, no writes
python3 scripts/import-healthie-sites.py --dry-run

# Write a SQL bundle for the Supabase dashboard SQL editor
python3 scripts/import-healthie-sites.py --sql-out /tmp/healthie-import.sql

# Load via the Management API (token scoped to the master project's org)
SUPABASE_ACCESS_TOKEN=... python3 scripts/import-healthie-sites.py

# Load any Postgres directly (Oracle-migration path)
python3 scripts/import-healthie-sites.py --database-url "$DATABASE_URL"
```

The import upserts on a deterministic hash of each source row, so
re-running it is idempotent: the count stays exactly 18,225 and updated
enrichment overwrites in place. It verifies loaded counts by
verification status before reporting success.

No secrets live in this repo. Tokens come from the environment only.

## The repo updates itself

`.github/workflows/healthie-self-update.yml` runs daily: fetch the latest
HRSA sites file, regenerate the CSV parts (enrichment preserved, never
overwritten by the base refresh), verify counts, idempotently upsert into
the master `healthie` schema, and commit the refreshed data back. Count
anomalies (under 15,000 sites or a >5% swing) fail the run and write
nothing. A monthly run reports verified prices older than 180 days for
re-verification (UDS service lines refresh on that cadence).

One manual step: add the repo secret **`SUPABASE_ACCESS_TOKEN`**
(Settings > Secrets and variables > Actions) with a personal access
token scoped to the master project's org. Until then the workflow fails
loudly at the load step by design.

## Platform associate keys (all Diamitani Industries projects)

Master is shared, so every project has a `platform_key` and every user
is tagged to their platform(s), hidden and filterable:

- `master.platforms` — registry (`healthie`, `letsvibeai`, `civicpie`,
  `markus`, `memantra`, `pundet`, `salesgency`, `skillco`)
- `master.user_platforms` — user_id + platform_key + role (many-to-many)
- Signup trigger: apps pass `platform_key` in signup metadata; the
  trigger validates it, writes the hidden server-side tag to
  `auth.users.raw_app_meta_data.platform_key`, and inserts the mapping.
  Healthie signups pass `platform_key='healthie'`. Never authorize from
  `user_metadata` (user-editable).
- `master.users_by_platform` — per-platform user counts;
  `master.has_platform('healthie')` — RLS membership helper.
- User-owned tables carry `platform_key` (e.g.
  `healthie.clinic_reports.platform_key` defaults to `'healthie'`).

Migration: `supabase/migrations/20261221011600_platform_associate_keys.sql`.
New project on master = one registry row + its own schema + signup
metadata. Same pattern ports to Oracle (adapt the auth FK/RLS pieces).

-- Healthie clinic directory in the shared master Supabase project.
-- Project ref: zuhacughnenhongixfre ("Supabase - Master Github"), shared
-- across Patrick's apps until the Oracle migration. Healthie lives in its
-- own `healthie` schema (same pattern as civicpie/govserv/master), never in
-- `public`, so it cannot collide with other apps sharing the project.
--
-- Oracle portability: plain PostgreSQL only. The only Supabase-specific
-- pieces are the RLS policies and the anon/authenticated grants at the
-- bottom; drop those on Oracle and keep the tables, indexes, and data.
--
-- Additive and idempotent: safe to re-run. Data load is handled by
-- scripts/import-healthie-sites.py (upsert on source_key).

CREATE SCHEMA IF NOT EXISTS healthie;

-- One row per HRSA clinic site (18,225 rows in the 2026-12-20 dataset).
-- All 27 columns of data/healthie-all-18225-sites.csv are preserved;
-- typed where the source is reliably typed, text where it is free-form
-- (e.g. source_date_effective is prose like "Effective February 16, 2026").
CREATE TABLE IF NOT EXISTS healthie.clinics (
  -- Stable import key: sha256 of the full source row, plus an occurrence
  -- ordinal for the 7 byte-identical duplicate rows in the source CSV.
  -- Deterministic across re-imports of the same file, so upserts are
  -- idempotent and the row count stays exactly 18,225.
  source_key TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  clinic_site TEXT NOT NULL,
  organization TEXT NOT NULL,
  grant_number TEXT NOT NULL,
  address TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zip TEXT,
  county TEXT,
  phone TEXT,
  website TEXT,
  center_type TEXT,
  setting TEXT,
  location_type TEXT,
  hours_per_week NUMERIC,
  distance_miles NUMERIC,
  verification_status TEXT NOT NULL CHECK (verification_status IN (
    'verified-price', 'services-only', 'uds-services-only', 'unverified'
  )),
  -- Organization-level enrichment, as posted/verified. Raw text preserved
  -- verbatim; *_list is the same value split on ';' for filtering.
  verified_services TEXT,
  verified_service_list TEXT[] NOT NULL DEFAULT '{}',
  uds_services TEXT,
  uds_service_list TEXT[] NOT NULL DEFAULT '{}',
  uds_reporting_year INTEGER,
  languages TEXT,
  sliding_schedule TEXT,
  fee_includes TEXT,
  fee_excludes TEXT,
  sources TEXT,
  source_date_effective TEXT,
  checked_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_healthie_clinics_state_city
  ON healthie.clinics (state, city);
CREATE INDEX IF NOT EXISTS idx_healthie_clinics_zip
  ON healthie.clinics (zip);
CREATE INDEX IF NOT EXISTS idx_healthie_clinics_grant
  ON healthie.clinics (grant_number);
CREATE INDEX IF NOT EXISTS idx_healthie_clinics_verification
  ON healthie.clinics (verification_status);
CREATE INDEX IF NOT EXISTS idx_healthie_clinics_organization
  ON healthie.clinics (organization);
CREATE INDEX IF NOT EXISTS idx_healthie_clinics_verified_services
  ON healthie.clinics USING GIN (verified_service_list);
CREATE INDEX IF NOT EXISTS idx_healthie_clinics_uds_services
  ON healthie.clinics USING GIN (uds_service_list);

-- Organization-level verified profiles (the 10 enriched orgs: 8 with posted
-- prices, 2 services-only). The same enrichment is denormalized onto each
-- clinic row above for one-query reads; this table is the canonical
-- per-organization record to edit when a price is re-verified.
CREATE TABLE IF NOT EXISTS healthie.org_profiles (
  grant_number TEXT NOT NULL,
  organization TEXT NOT NULL,
  verification_status TEXT NOT NULL CHECK (verification_status IN (
    'verified-price', 'services-only'
  )),
  verified_services TEXT,
  languages TEXT,
  sliding_schedule TEXT,
  fee_includes TEXT,
  fee_excludes TEXT,
  sources TEXT,
  source_date_effective TEXT,
  checked_date DATE,
  notes TEXT,
  site_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (grant_number, organization)
);

-- Audit log of import runs with reconciled counts.
CREATE TABLE IF NOT EXISTS healthie.import_runs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_file TEXT NOT NULL,
  source_rows INTEGER NOT NULL,
  loaded_rows INTEGER NOT NULL,
  verified_price_sites INTEGER NOT NULL DEFAULT 0,
  services_only_sites INTEGER NOT NULL DEFAULT 0,
  uds_services_only_sites INTEGER NOT NULL DEFAULT 0,
  unverified_sites INTEGER NOT NULL DEFAULT 0,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row Level Security: directory is public-read, zero PHI. Writes happen
-- only through the service role / Management API import, never anon.
ALTER TABLE healthie.clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE healthie.org_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE healthie.import_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read healthie clinics" ON healthie.clinics;
CREATE POLICY "Public read healthie clinics"
  ON healthie.clinics FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read healthie org profiles" ON healthie.org_profiles;
CREATE POLICY "Public read healthie org profiles"
  ON healthie.org_profiles FOR SELECT USING (true);

-- import_runs intentionally has no public policy: service-role only.

-- Grants for PostgREST roles when they exist (Supabase). Guarded so the
-- same file runs on plain Postgres / Oracle-target staging without them.
-- NOTE: for the REST API to serve this schema, `healthie` must also be
-- added to the project's exposed schemas (Dashboard > Settings > API >
-- Exposed schemas). Direct SQL and server-side access work without that.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA healthie TO anon';
    EXECUTE 'GRANT SELECT ON healthie.clinics, healthie.org_profiles TO anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA healthie TO authenticated';
    EXECUTE 'GRANT SELECT ON healthie.clinics, healthie.org_profiles TO authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA healthie TO service_role';
    EXECUTE 'GRANT ALL ON ALL TABLES IN SCHEMA healthie TO service_role';
    EXECUTE 'GRANT ALL ON ALL SEQUENCES IN SCHEMA healthie TO service_role';
  END IF;
END $$;

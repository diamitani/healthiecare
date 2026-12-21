-- Healthie directories + official API/MCP support.
-- Shared master Supabase project (ref zuhacughnenhongixfre), healthie schema.
-- Additive + idempotent. Plain Postgres (Oracle-portable); RLS/grants at bottom
-- are the only Supabase-specific pieces.
-- Every row carries platform_key='healthie' (Diamitani Industries associate key).

CREATE SCHEMA IF NOT EXISTS healthie;

-- Registry of every directory evaluated, ingested or not.
CREATE TABLE IF NOT EXISTS healthie.directory_sources (
  source_key TEXT PRIMARY KEY,            -- e.g. 'hrsa-health-centers'
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  url TEXT NOT NULL,
  access_method TEXT NOT NULL,            -- bulk-csv | bulk-pdf | api | link-out
  license_note TEXT NOT NULL,
  refresh_cadence TEXT NOT NULL,          -- daily | weekly | monthly | annual
  status TEXT NOT NULL CHECK (status IN ('ingested','link-out','blocked','partner-pending')),
  row_count INTEGER NOT NULL DEFAULT 0,   -- rows in source at last ingest
  net_new_count INTEGER NOT NULL DEFAULT 0,
  deduped_count INTEGER NOT NULL DEFAULT 0,
  eligibility_note TEXT,
  blocked_reason TEXT,
  last_checked DATE,
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Listings from directories beyond the HRSA health-center base
-- (healthie.clinics). Dedupe against clinics happens at ingest:
-- rows matching an existing clinic (normalized name+zip or address+zip)
-- are recorded with dedupe_of set and excluded from net-new counts/views.
CREATE TABLE IF NOT EXISTS healthie.directory_listings (
  source_key TEXT PRIMARY KEY,            -- sha256(source_directory|name|address|zip)
  source_directory TEXT NOT NULL REFERENCES healthie.directory_sources(source_key),
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  name TEXT NOT NULL,
  organization TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  zip TEXT,
  county TEXT,
  phone TEXT,
  website TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  services TEXT[] NOT NULL DEFAULT '{}',
  eligibility TEXT,                       -- e.g. 'Veterans only', 'People living with HIV'
  fee_note TEXT,                          -- only sourced text; never invented prices
  source_url TEXT NOT NULL,
  checked_date DATE NOT NULL,
  dedupe_of TEXT,                         -- healthie.clinics.source_key when duplicate
  raw JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_dir_listings_source ON healthie.directory_listings (source_directory);
CREATE INDEX IF NOT EXISTS idx_dir_listings_state_city ON healthie.directory_listings (state, city);
CREATE INDEX IF NOT EXISTS idx_dir_listings_zip ON healthie.directory_listings (zip);
CREATE INDEX IF NOT EXISTS idx_dir_listings_services ON healthie.directory_listings USING GIN (services);

-- Unified read view: HRSA base + net-new directory listings.
CREATE OR REPLACE VIEW healthie.all_listings AS
SELECT source_key AS id, 'hrsa-health-centers' AS source_directory,
       'healthie' AS platform_key, clinic_site AS name, organization,
       address, city, state, zip, county, phone, website,
       NULL::double precision AS lat, NULL::double precision AS lng,
       verification_status, sliding_schedule, sources AS source_url,
       checked_date
FROM healthie.clinics
UNION ALL
SELECT source_key, source_directory, platform_key, name, organization,
       address, city, state, zip, county, phone, website, lat, lng,
       'directory-listing' AS verification_status, fee_note AS sliding_schedule,
       source_url, checked_date
FROM healthie.directory_listings
WHERE dedupe_of IS NULL;

-- API keys tied to the platform associate key. Keys stored hashed only.
CREATE TABLE IF NOT EXISTS healthie.api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash TEXT NOT NULL UNIQUE,          -- sha256 of the presented key
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  owner_label TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free','pro','partner')),
  rate_limit_per_min INTEGER NOT NULL DEFAULT 60,
  daily_quota INTEGER NOT NULL DEFAULT 5000,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS healthie.api_usage (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  api_key_id UUID REFERENCES healthie.api_keys(id),
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  endpoint TEXT NOT NULL,
  status INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_usage_key_time ON healthie.api_usage (api_key_id, created_at);

-- Correction/claim queue (API + MCP submit_correction). Sends nothing.
CREATE TABLE IF NOT EXISTS healthie.corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  clinic_id TEXT,
  clinic_name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('wrong-price','wrong-service','outdated-info','claim-listing','new-listing')),
  details TEXT NOT NULL,
  contact_email TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewed','resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE healthie.directory_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE healthie.directory_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE healthie.api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE healthie.api_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE healthie.corrections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read directory_sources" ON healthie.directory_sources;
CREATE POLICY "Public read directory_sources" ON healthie.directory_sources FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public read directory_listings" ON healthie.directory_listings;
CREATE POLICY "Public read directory_listings" ON healthie.directory_listings FOR SELECT USING (true);
-- api_keys/api_usage/corrections: no public policies (service role only).

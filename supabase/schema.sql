-- Healthie Free Clinic Finder & Directory — Supabase PostgreSQL Schema
-- Compatible with Vercel + Supabase integration (PostgreSQL 15+ with optional PostGIS)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
-- Optional spatial extension (enable in Supabase Dashboard -> Database -> Extensions -> postgis):
-- CREATE EXTENSION IF NOT EXISTS "postgis";

CREATE TABLE IF NOT EXISTS public.clinics (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  clinic_type TEXT NOT NULL CHECK (clinic_type IN ('fqhc', 'free_clinic', 'charity_care')),
  cost_type TEXT NOT NULL CHECK (cost_type IN ('free', 'sliding_scale', 'charity_care')),
  address TEXT NOT NULL,
  neighborhood TEXT DEFAULT '',
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zip TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  phone TEXT NOT NULL,
  website TEXT NOT NULL,
  sliding_scale_max_fpl INTEGER NOT NULL DEFAULT 200,
  fee_summary TEXT NOT NULL,
  accepts_uninsured BOOLEAN NOT NULL DEFAULT TRUE,
  walk_in BOOLEAN NOT NULL DEFAULT FALSE,
  services JSONB NOT NULL DEFAULT '[]'::jsonb,
  languages JSONB NOT NULL DEFAULT '["English"]'::jsonb,
  docs_required TEXT NOT NULL,
  hours_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_name TEXT NOT NULL,
  source_url TEXT DEFAULT '',
  last_verified_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clinics_state_city ON public.clinics (state, city);
CREATE INDEX IF NOT EXISTS idx_clinics_zip ON public.clinics (zip);
CREATE INDEX IF NOT EXISTS idx_clinics_type ON public.clinics (clinic_type, cost_type);

CREATE TABLE IF NOT EXISTS public.insurance_programs (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  program_type TEXT NOT NULL CHECK (program_type IN ('medicaid', 'aca_csr', 'chip', 'local_coverage')),
  state TEXT NOT NULL DEFAULT 'ALL',
  medicaid_expansion_required BOOLEAN NOT NULL DEFAULT FALSE,
  min_fpl INTEGER NOT NULL DEFAULT 0,
  max_fpl INTEGER NOT NULL DEFAULT 250,
  cost_summary TEXT NOT NULL,
  docs_required TEXT NOT NULL,
  apply_url TEXT NOT NULL,
  last_verified_at DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS public.clinic_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id TEXT,
  clinic_name TEXT NOT NULL,
  report_kind TEXT NOT NULL CHECK (report_kind IN ('outdated_info', 'claim_clinic', 'new_submission')),
  issue_type TEXT NOT NULL,
  details TEXT NOT NULL,
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  zip TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  website TEXT DEFAULT '',
  submitter_email TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seeding_runs (
  state_code TEXT PRIMARY KEY,
  state_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'seeded')),
  clinics_count INTEGER NOT NULL DEFAULT 0,
  source_engine TEXT NOT NULL DEFAULT 'Seed',
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_seeded_at TIMESTAMPTZ
);

-- Row Level Security (Zero-PHI public read on directory; controlled writes)
ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.insurance_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seeding_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read clinics" ON public.clinics;
CREATE POLICY "Public read clinics" ON public.clinics FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read insurance_programs" ON public.insurance_programs;
CREATE POLICY "Public read insurance_programs" ON public.insurance_programs FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read seeding_runs" ON public.seeding_runs;
CREATE POLICY "Public read seeding_runs" ON public.seeding_runs FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert clinic_reports" ON public.clinic_reports;
CREATE POLICY "Public insert clinic_reports" ON public.clinic_reports FOR INSERT WITH CHECK (true);

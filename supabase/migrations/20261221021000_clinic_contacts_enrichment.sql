-- Private contact layer + enrichment queue. Emails are NEVER public:
-- RLS on, no public policies (service-role/admin only). Public API/MCP
-- expose only contact_route_exists boolean. No outreach sends from here;
-- Patrick's email-verification gate applies before any future send.
CREATE TABLE IF NOT EXISTS healthie.clinic_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  organization TEXT NOT NULL,
  grant_number TEXT,
  clinic_source_key TEXT,
  email TEXT NOT NULL,
  email_kind TEXT NOT NULL DEFAULT 'role' CHECK (email_kind IN ('role','named','inferred-unverified')),
  source_url TEXT NOT NULL,          -- org's own page where found
  found_via TEXT NOT NULL DEFAULT 'exa-search+own-site',
  found_date DATE NOT NULL,
  confidence TEXT NOT NULL DEFAULT 'medium' CHECK (confidence IN ('high','medium','low')),
  verification_status TEXT NOT NULL DEFAULT 'syntax-ok'
    CHECK (verification_status IN ('syntax-ok','mx-ok','mx-fail','verified','bounced')),
  mx_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization, email)
);
CREATE INDEX IF NOT EXISTS idx_clinic_contacts_org ON healthie.clinic_contacts (organization);
ALTER TABLE healthie.clinic_contacts ENABLE ROW LEVEL SECURITY;
-- No public policies by design.

-- Sourced enrichment facts (languages/hours/services/sliding page URL)
-- feeding the verified-price queue. Never overwrites verified data.
CREATE TABLE IF NOT EXISTS healthie.enrichment_facts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  organization TEXT NOT NULL,
  fact_kind TEXT NOT NULL CHECK (fact_kind IN ('languages','hours','services','sliding-scale-url','contact-page-url')),
  fact_value TEXT NOT NULL,
  source_url TEXT NOT NULL,
  found_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending-review'
    CHECK (status IN ('pending-review','accepted','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization, fact_kind, fact_value)
);
ALTER TABLE healthie.enrichment_facts ENABLE ROW LEVEL SECURITY;

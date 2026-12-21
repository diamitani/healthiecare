-- Diamitani Industries platform associate keys on the shared master
-- Supabase project (ref zuhacughnenhongixfre).
--
-- Every project sharing master gets a platform_key ('healthie',
-- 'letsvibeai', 'civicpie', ...). Every auth user is mapped to the
-- platform(s) they belong to in master.user_platforms and carries a
-- hidden server-side tag in auth app_metadata.platform_key, so all
-- Diamitani Industries projects are filterable by platform even though
-- they share one auth schema and one database until the Oracle migration.
--
-- Rules:
--   * app_metadata is server-side only (not user-editable). Never use
--     user_metadata for authorization; it is user-editable.
--   * Additive only. Existing users/apps are untouched; backfill tags
--     only where platform membership is evidenced, never guessed.
--   * Oracle-portable: plain tables/views/functions. The auth.users FK
--     and RLS policies are the Supabase-specific pieces to adapt.

CREATE SCHEMA IF NOT EXISTS master;

-- Registry of platforms sharing this database.
CREATE TABLE IF NOT EXISTS master.platforms (
  platform_key TEXT PRIMARY KEY
    CHECK (platform_key ~ '^[a-z][a-z0-9_]*$'),
  name TEXT NOT NULL,
  schema_name TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'planned', 'retired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seeded from schemas/projects evidenced in master on 2026-12-21.
INSERT INTO master.platforms (platform_key, name, schema_name) VALUES
  ('healthie',   'Healthie',   'healthie'),
  ('letsvibeai', 'LetsVibeAI', 'public'),
  ('civicpie',   'CivicPie',   'civicpie'),
  ('markus',     'Markus',     'markus'),
  ('memantra',   'MeMantra',   'memantra'),
  ('pundet',     'Pundet',     'pundet'),
  ('salesgency', 'Salesgency', 'salesgency'),
  ('skillco',    'Skillco',    'skillco')
ON CONFLICT (platform_key) DO UPDATE
  SET name = EXCLUDED.name, schema_name = EXCLUDED.schema_name;

-- One auth user can belong to many platforms; every mapping is one row.
CREATE TABLE IF NOT EXISTS master.user_platforms (
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  platform_key TEXT NOT NULL REFERENCES master.platforms (platform_key),
  role TEXT NOT NULL DEFAULT 'member',
  source TEXT NOT NULL DEFAULT 'signup',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, platform_key)
);
CREATE INDEX IF NOT EXISTS idx_user_platforms_platform
  ON master.user_platforms (platform_key);

-- Membership helper for RLS policies in any platform schema:
--   USING (master.has_platform('healthie'))
CREATE OR REPLACE FUNCTION master.has_platform(p_platform_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = master, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM master.user_platforms
    WHERE user_id = auth.uid() AND platform_key = p_platform_key
  );
$$;

-- Filter surface: counts per platform (service-role / dashboard use).
CREATE OR REPLACE VIEW master.users_by_platform AS
SELECT p.platform_key, p.name, p.schema_name,
       COUNT(up.user_id) AS user_count
FROM master.platforms p
LEFT JOIN master.user_platforms up USING (platform_key)
GROUP BY p.platform_key, p.name, p.schema_name
ORDER BY p.platform_key;

-- Hidden tag on signup: the app passes platform_key in signup metadata
-- (options.data.platform_key); the trigger validates it against the
-- registry, writes it to app_metadata (server-side, hidden from the
-- user), and inserts the mapping row. Unknown/absent keys tag nothing:
-- the user stays untagged rather than guessed into a platform.
-- Healthie signups pass platform_key='healthie'.
CREATE OR REPLACE FUNCTION master.tag_user_platform()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = master, public
AS $$
DECLARE
  v_key TEXT := NEW.raw_user_meta_data ->> 'platform_key';
BEGIN
  IF v_key IS NOT NULL AND EXISTS (
       SELECT 1 FROM master.platforms WHERE platform_key = v_key) THEN
    -- AFTER INSERT: the auth.users row exists, so the FK holds and the
    -- hidden tag is written server-side in the same transaction.
    UPDATE auth.users
       SET raw_app_meta_data =
             COALESCE(raw_app_meta_data, '{}'::jsonb)
             || jsonb_build_object('platform_key', v_key)
     WHERE id = NEW.id;
    INSERT INTO master.user_platforms (user_id, platform_key, source)
    VALUES (NEW.id, v_key, 'signup-trigger')
    ON CONFLICT (user_id, platform_key) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tag_user_platform ON auth.users;
CREATE TRIGGER trg_tag_user_platform
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION master.tag_user_platform();

-- RLS: users read only their own mappings; registry is public-read
-- (platform names are not secret); writes are service-role only.
ALTER TABLE master.platforms ENABLE ROW LEVEL SECURITY;
ALTER TABLE master.user_platforms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read platforms" ON master.platforms;
CREATE POLICY "Public read platforms"
  ON master.platforms FOR SELECT USING (true);

DROP POLICY IF EXISTS "Read own platform mappings" ON master.user_platforms;
CREATE POLICY "Read own platform mappings"
  ON master.user_platforms FOR SELECT USING (user_id = auth.uid());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA master TO anon';
    EXECUTE 'GRANT SELECT ON master.platforms TO anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA master TO authenticated';
    EXECUTE 'GRANT SELECT ON master.platforms, master.user_platforms '
            'TO authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION master.has_platform(TEXT) '
            'TO authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA master TO service_role';
    EXECUTE 'GRANT ALL ON ALL TABLES IN SCHEMA master TO service_role';
    EXECUTE 'GRANT SELECT ON master.users_by_platform TO service_role';
  END IF;
END $$;

-- Healthie user-owned tables carry the associate key. clinic_reports is
-- the app table from supabase/schema.sql; create the healthie-schema
-- version only if absent so this migration stays additive.
CREATE TABLE IF NOT EXISTS healthie.clinic_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key TEXT NOT NULL DEFAULT 'healthie'
    REFERENCES master.platforms (platform_key),
  user_id UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  clinic_source_key TEXT,
  clinic_name TEXT NOT NULL,
  report_kind TEXT NOT NULL CHECK (report_kind IN (
    'outdated_info', 'claim_clinic', 'new_submission')),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'reviewed', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_healthie_reports_platform
  ON healthie.clinic_reports (platform_key, status);
ALTER TABLE healthie.clinic_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public insert healthie reports"
  ON healthie.clinic_reports;
CREATE POLICY "Public insert healthie reports"
  ON healthie.clinic_reports FOR INSERT
  WITH CHECK (platform_key = 'healthie');

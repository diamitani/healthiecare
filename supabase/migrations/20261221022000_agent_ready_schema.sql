-- Agent-ready schema maximization (v2 PAL/semantic/RAG builds on this).
-- pgvector embeddings for clinic semantic search, agent run log,
-- guide documents for RAG. Additive, idempotent.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS healthie.clinic_embeddings (
  listing_id TEXT PRIMARY KEY,          -- healthie.all_listings.id
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  embedding vector(1536),               -- model recorded below; resize via new table if model changes
  embedding_model TEXT NOT NULL DEFAULT 'pending',
  source_text_hash TEXT NOT NULL,       -- re-embed only when text changes
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_clinic_embeddings_vec
  ON healthie.clinic_embeddings USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

CREATE TABLE IF NOT EXISTS healthie.guide_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  source_url TEXT,
  embedding vector(1536),
  embedding_model TEXT NOT NULL DEFAULT 'pending',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- PAL intake / agent runs: no PHI columns by design.
CREATE TABLE IF NOT EXISTS healthie.agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key TEXT NOT NULL DEFAULT 'healthie',
  user_id UUID,                          -- auth.users id when signed in
  intent TEXT NOT NULL,                  -- e.g. find-care, estimate-fee, claim-listing
  household_size INTEGER,
  income_band TEXT,                      -- band label, not exact income
  zip TEXT,
  result_count INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE healthie.clinic_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE healthie.guide_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE healthie.agent_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read guide_documents" ON healthie.guide_documents;
CREATE POLICY "Public read guide_documents" ON healthie.guide_documents
  FOR SELECT USING (true);
-- embeddings/agent_runs: service-role only (search via API/MCP).

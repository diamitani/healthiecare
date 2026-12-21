-- Healthie v2 agent: hybrid semantic search + RAG guide (additive).
-- Preview/internal until clinician review sign-off.
create extension if not exists vector;

create unique index if not exists guide_documents_slug_key
  on healthie.guide_documents (slug);
create index if not exists clinic_embeddings_hnsw
  on healthie.clinic_embeddings using hnsw (embedding vector_cosine_ops);
create index if not exists guide_documents_hnsw
  on healthie.guide_documents using hnsw (embedding vector_cosine_ops);

-- Hybrid clinic search over embeddings joined to listings.
-- Structured boosts: ZIP prefix, verified-price status. RLS: security
-- invoker, public read policies on underlying tables apply.
create or replace function healthie.hybrid_clinic_search(
  query_embedding vector(1536),
  zip_prefix text default null,
  verified_only boolean default false,
  match_count int default 10
) returns table (
  listing_id text, name text, organization text, city text, state text,
  zip text, verification_status text, sliding_schedule text, score double precision
) language sql stable security invoker as $$
  select e.listing_id, l.name, l.organization, l.city, l.state, l.zip,
         l.verification_status, l.sliding_schedule,
         (1 - (e.embedding <=> query_embedding))
         + case when zip_prefix is not null and l.zip like zip_prefix || '%' then 0.35 else 0 end
         + case when l.verification_status = 'verified-price' then 0.15 else 0 end
  from healthie.clinic_embeddings e
  join healthie.all_listings l on l.id = e.listing_id
  where e.platform_key = 'healthie'
    and (not verified_only or l.verification_status = 'verified-price')
  order by 9 desc
  limit match_count;
$$;

create or replace function healthie.guide_search(
  query_embedding vector(1536), match_count int default 5
) returns table (slug text, title text, body text, source_url text, score double precision)
language sql stable security invoker as $$
  select slug, title, body, source_url, 1 - (embedding <=> query_embedding)
  from healthie.guide_documents
  where platform_key = 'healthie' and embedding is not null
  order by embedding <=> query_embedding
  limit match_count;
$$;

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('upload', 'seeded', 'external')),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  checksum TEXT NOT NULL UNIQUE,
  language TEXT,
  status TEXT NOT NULL CHECK (status IN ('uploaded', 'processing', 'indexed', 'failed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  token_count INTEGER NOT NULL,
  char_start INTEGER NOT NULL,
  char_end INTEGER NOT NULL,
  page_from INTEGER,
  page_to INTEGER,
  section_title TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(384),
  embedding_model TEXT,
  embedding_created_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (document_id, chunk_index)
);

ALTER TABLE document_chunks
  ADD COLUMN IF NOT EXISTS embedding_model TEXT;

ALTER TABLE document_chunks
  ADD COLUMN IF NOT EXISTS embedding_created_at TIMESTAMPTZ;

ALTER TABLE document_chunks
  ADD COLUMN IF NOT EXISTS qdrant_synced BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE document_chunks
  ADD COLUMN IF NOT EXISTS qdrant_synced_at TIMESTAMPTZ;

ALTER TABLE document_chunks
  ADD COLUMN IF NOT EXISTS content_tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED;

CREATE TABLE IF NOT EXISTS ingestion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  error_message TEXT,
  configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS query_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  query_text TEXT NOT NULL,
  query_type TEXT NOT NULL CHECK (query_type IN ('search', 'qa')),
  embedding_model TEXT,
  generation_model TEXT,
  top_k INTEGER,
  similarity_metric TEXT,
  latency_ms INTEGER,
  retrieval_latency_ms INTEGER,
  generation_latency_ms INTEGER,
  total_latency_ms INTEGER,
  answer_text TEXT,
  status TEXT NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS query_sources (
  id BIGSERIAL PRIMARY KEY,
  query_log_id UUID NOT NULL REFERENCES query_logs(id) ON DELETE CASCADE,
  chunk_id UUID NOT NULL REFERENCES document_chunks(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL,
  similarity_score DOUBLE PRECISION,
  included_in_prompt BOOLEAN NOT NULL DEFAULT false,
  cited_in_answer BOOLEAN NOT NULL DEFAULT false
);

ALTER TABLE query_logs
  ADD COLUMN IF NOT EXISTS generation_model TEXT;

ALTER TABLE query_logs
  ADD COLUMN IF NOT EXISTS answer_text TEXT;

ALTER TABLE query_logs
  ADD COLUMN IF NOT EXISTS vector_backend TEXT;

ALTER TABLE query_logs
  ADD COLUMN IF NOT EXISTS retrieval_latency_ms INTEGER;

ALTER TABLE query_logs
  ADD COLUMN IF NOT EXISTS generation_latency_ms INTEGER;

ALTER TABLE query_logs
  ADD COLUMN IF NOT EXISTS total_latency_ms INTEGER;

ALTER TABLE query_logs
  ADD COLUMN IF NOT EXISTS retrieval_mode TEXT;

ALTER TABLE query_sources
  ADD COLUMN IF NOT EXISTS included_in_prompt BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE query_sources
  ADD COLUMN IF NOT EXISTS cited_in_answer BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS evaluation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  comparison_group UUID,
  experiment_kind TEXT,
  indexing_time_ms INTEGER,
  storage_size_mb DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE evaluation_runs
  ADD COLUMN IF NOT EXISTS comparison_group UUID;

ALTER TABLE evaluation_runs
  ADD COLUMN IF NOT EXISTS experiment_kind TEXT;

ALTER TABLE evaluation_runs
  ADD COLUMN IF NOT EXISTS indexing_time_ms INTEGER;

ALTER TABLE evaluation_runs
  ADD COLUMN IF NOT EXISTS storage_size_mb DOUBLE PRECISION;

CREATE INDEX IF NOT EXISTS idx_evaluation_runs_comparison_group
  ON evaluation_runs(comparison_group)
  WHERE comparison_group IS NOT NULL;

CREATE TABLE IF NOT EXISTS evaluation_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  expected_answer TEXT,
  expected_document_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_chunk_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  split TEXT NOT NULL DEFAULT 'dev',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS evaluation_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_run_id UUID NOT NULL REFERENCES evaluation_runs(id) ON DELETE CASCADE,
  evaluation_case_id UUID NOT NULL REFERENCES evaluation_cases(id) ON DELETE CASCADE,
  retrieved_chunk_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  generated_answer TEXT,
  generation_model TEXT,
  query_log_id UUID REFERENCES query_logs(id) ON DELETE SET NULL,
  recall_at_k DOUBLE PRECISION,
  mrr DOUBLE PRECISION,
  ndcg_at_3 DOUBLE PRECISION,
  ndcg_at_5 DOUBLE PRECISION,
  semantic_answer_similarity DOUBLE PRECISION,
  token_overlap_f1 DOUBLE PRECISION,
  groundedness_score DOUBLE PRECISION,
  citation_accuracy_score DOUBLE PRECISION,
  retrieval_latency_ms INTEGER,
  generation_latency_ms INTEGER,
  total_latency_ms INTEGER,
  notes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS generated_answer TEXT;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS generation_model TEXT;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS query_log_id UUID REFERENCES query_logs(id) ON DELETE SET NULL;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS ndcg_at_3 DOUBLE PRECISION;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS ndcg_at_5 DOUBLE PRECISION;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS semantic_answer_similarity DOUBLE PRECISION;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS token_overlap_f1 DOUBLE PRECISION;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS retrieval_latency_ms INTEGER;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS generation_latency_ms INTEGER;

ALTER TABLE evaluation_results
  ADD COLUMN IF NOT EXISTS total_latency_ms INTEGER;

-- Rename: answer_correctness_score is now semantic_answer_similarity; the old
-- column is dropped (data is being wiped as part of this corpus rebuild).
ALTER TABLE evaluation_results
  DROP COLUMN IF EXISTS answer_correctness_score;

-- Latency is now split three ways (retrieval / generation / total). Drop the
-- single column form.
ALTER TABLE evaluation_results
  DROP COLUMN IF EXISTS latency_ms;

CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);
CREATE INDEX IF NOT EXISTS idx_documents_source_type ON documents(source_type);
CREATE INDEX IF NOT EXISTS idx_document_chunks_document_id ON document_chunks(document_id);
-- Three HNSW indexes (one per pgvector operator class) so the similarity-metric
-- experiment compares each metric on a production-grade index, not on ANN for
-- cosine and brute force for the others. Storage cost is ~3x the embedding
-- column; acceptable for a thesis corpus on the order of 10^4 chunks.
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_cosine
  ON document_chunks USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_ip
  ON document_chunks USING hnsw (embedding vector_ip_ops)
  WHERE embedding IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_l2
  ON document_chunks USING hnsw (embedding vector_l2_ops)
  WHERE embedding IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_document_chunks_content_tsv
  ON document_chunks USING gin (content_tsv);
CREATE INDEX IF NOT EXISTS idx_document_chunks_qdrant_unsynced
  ON document_chunks(id)
  WHERE qdrant_synced = false AND embedding IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ingestion_jobs_document_id ON ingestion_jobs(document_id);
CREATE INDEX IF NOT EXISTS idx_query_sources_query_log_id ON query_sources(query_log_id);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS documents_set_updated_at ON documents;
CREATE TRIGGER documents_set_updated_at
BEFORE UPDATE ON documents
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

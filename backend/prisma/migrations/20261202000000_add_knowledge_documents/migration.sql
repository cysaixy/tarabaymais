-- Admin-uploaded source files for the RAG knowledge base.
-- Only adds things: existing knowledge_chunks rows, the "embedding" vector column
-- and its HNSW index are not touched. Runs after the pgvector extension
-- (20260913154500) and the knowledge_chunks table (20260913154600).

CREATE TYPE "knowledge_doc_status" AS ENUM ('pending', 'processing', 'review', 'active', 'failed');

CREATE TABLE "knowledge_documents" (
  "id" VARCHAR(64) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "source_agency" VARCHAR(255) NOT NULL,
  "doc_type" VARCHAR(50) NOT NULL,
  "source_url" VARCHAR(500),
  "published_at" DATE,
  "file_url" VARCHAR(500) NOT NULL,
  "file_name" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "file_size" INTEGER NOT NULL,
  "content_hash" VARCHAR(64) NOT NULL,
  "status" "knowledge_doc_status" NOT NULL DEFAULT 'pending',
  "stage" VARCHAR(20),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "error" TEXT,
  "uploaded_by" VARCHAR(128) NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "knowledge_documents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "knowledge_documents_content_hash_key" ON "knowledge_documents"("content_hash");
CREATE INDEX "idx_knowledge_documents_status_created_at" ON "knowledge_documents"("status", "created_at");
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_uploaded_by_fkey"
  FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Same protection as knowledge_chunks: no access through Supabase's public Data API.
-- The backend connects with a role that bypasses RLS.
ALTER TABLE "knowledge_documents" ENABLE ROW LEVEL SECURITY;

-- Link chunks to their document. Nullable, so existing rows stay valid.
ALTER TABLE "knowledge_chunks"
  ADD COLUMN "document_id" VARCHAR(64),
  ADD COLUMN "chunk_index" INTEGER,
  ADD COLUMN "section" TEXT,
  ADD COLUMN "metadata" JSONB;
CREATE UNIQUE INDEX "knowledge_chunks_document_id_chunk_index_key" ON "knowledge_chunks"("document_id", "chunk_index");
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_document_id_fkey"
  FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

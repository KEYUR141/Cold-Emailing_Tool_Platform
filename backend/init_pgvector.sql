-- Enable pgvector extension in PostgreSQL for 384-dim BAAI/bge-small-en-v1.5 embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- Add native pgvector columns if tables already exist
ALTER TABLE IF EXISTS founders
    ADD COLUMN IF NOT EXISTS embedding vector(384);

ALTER TABLE IF EXISTS user_profiles
    ADD COLUMN IF NOT EXISTS embedding vector(384);

-- Create HNSW cosine similarity index on founder embeddings for fast ANN retrieval
CREATE INDEX IF NOT EXISTS idx_founders_embedding_hnsw
    ON founders USING hnsw (embedding vector_cosine_ops);

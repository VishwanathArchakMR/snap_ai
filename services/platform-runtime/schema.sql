CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS workspaces (
 id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS documents (
 workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 id uuid NOT NULL, title text NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
 PRIMARY KEY(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS chunks (
 workspace_id uuid NOT NULL, document_id uuid NOT NULL, ordinal integer NOT NULL CHECK(ordinal>=0),
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 lexical tsvector GENERATED ALWAYS AS (to_tsvector('simple',body)) STORED,
 embedding vector(1536) NOT NULL,
 PRIMARY KEY(workspace_id,document_id,ordinal),
 FOREIGN KEY(workspace_id,document_id) REFERENCES documents(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS chunks_lexical ON chunks USING gin(lexical);
CREATE INDEX IF NOT EXISTS chunks_vector ON chunks USING hnsw(embedding vector_cosine_ops);
CREATE TABLE IF NOT EXISTS jobs (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 request_key text NOT NULL, fingerprint text NOT NULL, kind text NOT NULL CHECK(kind='index-document'),
 payload jsonb NOT NULL, status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','done','failed','cancelled')),
 attempts integer NOT NULL DEFAULT 0, lease uuid, lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 UNIQUE(workspace_id,request_key)
);
CREATE INDEX IF NOT EXISTS jobs_claim ON jobs(status,created_at);
CREATE TABLE IF NOT EXISTS billing_events (
 event_id text PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 event_type text NOT NULL, received_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS subscriptions (
 workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
 subscription_id text UNIQUE NOT NULL, status text NOT NULL, price_id text NOT NULL,
 event_created bigint NOT NULL
);

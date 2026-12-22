# Platform runtime — staged architecture

The existing web/mobile product remains on its encrypted single-writer SQLite repository. The new `services/platform-runtime` is an independently runnable asynchronous infrastructure runtime with a separate database, session issuer and API. It is **not** a transparent migration of existing accounts or features. Do not copy real customer data to this stack until lifecycle integration, encryption, identity mapping, access policies and retention are reviewed.

## Implemented

- PostgreSQL 16 with pgvector: normalized workspace, document, chunk, job, billing-event and subscription tables, parameterized tenant-scoped operations. pgvector stores 1536-dimensional vectors; PostgreSQL full-text ranking and cosine similarity combine using reciprocal ranks. The present query scores the bounded workspace corpus; no ANN speed claim. Client vectors must use the same embedding model for meaningful results; dimension validation cannot prove provenance.
- Optional explicit-consent OpenAI embedding endpoint uses fixed text-embedding-3-small, up to 16 texts per call. No live credentials configured, no silent fallback. Use synthetic inputs in staging. Background workers never execute paid calls.
- Redis session issuance by trusted operator, hashed bearer-token lookup, eight-hour TTL, workspace revocation generations, fixed-window request limit. These are runtime sessions, not the current application's login sessions. Redis requires persistence and protected access; a restored old snapshot can affect revocation.
- Durable indexing jobs: idempotent enqueue, one new document ID per submission, SQL row leases and SKIP LOCKED claims, lease expiration/recovery, three attempts maximum, cancellation, transactional result publication. Worker can be replicated within tested database capacity. Payload cleared on completion/cancel/terminal failure. No general-purpose external-action queue or exactly-once provider delivery.
- Stripe test-only hosted subscription checkout, fixed server-owned price, idempotency key, timestamped HMAC webhook verification, duplicate-event guard, older-event rejection. The prototype tracks one subscription per workspace; no checkout UI, customer portal, entitlement enforcement, reconciliation, refunds, tax or live payments. Do not enable real payment credentials. Equal-timestamp event ordering and replacement subscriptions need provider-state reconciliation.
- Prometheus runtime metrics and alert rules; no account IDs, text or secrets in metric labels. No external alert delivery configured. Existing backend private JSON metrics include provider token counters and persistent monthly aggregate estimates using operator-verified prices. These are not provider invoices, do not include all fees and cannot account for unreported or failed requests.
- Private Docker Compose stack and CI for real PostgreSQL/Redis integration and HTTP worker smoke checks.

## Run on a protected staging host

Set URL-safe random `PLATFORM_DB_PASSWORD`, `PLATFORM_REDIS_PASSWORD` and a distinct 32+ character `PLATFORM_OPERATOR_TOKEN` in protected environment variables (never commit or paste secrets). From the repository root:

```sh
docker compose -f deploy/platform/compose.yaml up -d --build --wait
```

The API is published on host loopback port 8010 and Prometheus on host loopback 9090. PostgreSQL and Redis have no published host ports. Do not expose either service or the runtime API directly to the internet. Use the existing private pilot separately; this stack does not replace its backend. No cloud server, managed database, TLS certificate, hosted payment account or public endpoint is provisioned by this configuration.

### Runtime API contract

Operator bearer token: POST /operator/workspaces creates a workspace; POST /operator/sessions with workspace UUID issues a short-lived member token; /operator/revoke and /operator/delete revoke or delete workspace data. Protect issued tokens. Member bearer token: POST /embeddings with texts and consent; POST /jobs/index with requestKey and document {id,title,chunks:[{text,embedding}]}; GET /jobs; POST /jobs/cancel with id; POST /search with query and embedding; POST /logout. Optional test billing: POST /billing/test/checkout with requestKey, GET /billing/test/status, POST /billing/test/webhook with raw signed test event. Ready and metrics are internal operational endpoints. No end-user signup UI.

Optional embedding key `SNAP_EMBEDDING_OPENAI_KEY`; optional test Stripe variables `STRIPE_TEST_SECRET_KEY`, `STRIPE_TEST_PRICE_ID`, `STRIPE_TEST_WEBHOOK_SECRET`, `SNAP_BILLING_RETURN_ORIGIN`. All billing variables must be set together or left empty. The return origin requires a separately implemented HTTPS billing page; staging does not provide that page. No real checkout performed by CI; HTTP calls mocked in billing tests.

## Before integration/public release

The database contains plaintext document text/lexical indexes and vectors; use synthetic data only until managed volume encryption, encrypted backups, tenant security review, deletion and retention tests are implemented. Application-level encryption of searchable content is a separate design decision. Use least-privilege database credentials and managed TLS in real deployment rather than the staging bootstrap role. Pin dependency lockfiles and image digests, run vulnerability scans and load tests. Migrate existing account/domain data with count/content reconciliation and rollback; connect authentication and revocation atomically; implement UI integration and cross-store deletion. Introduce a controlled rollout and real device/browser checks. For commercial launch, review legal/financial requirements, add subscription lifecycle reconciliation and support/refunds, verify live provider costs, obtain approval before any live charging. The existing closed beta remains the release target, and public launch remains blocked.

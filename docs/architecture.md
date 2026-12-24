# SNAP.AI architecture — implemented baseline

## Decision: modular monolith for the first controlled beta

Use the existing Node.js backend, Next.js web gateway and Flutter Android client. Do not split into independently deployed microservices before workload measurements, stable contracts and a shared transactional database justify that complexity. The old speculative scaffold is not the running product.

```
Web browser / Flutter Android
    | private HTTPS gateway (operator-managed TLS / restricted ingress)
Next.js bridge (fixed backend destination, path allowlist, origin/size checks)
    | loopback only
HTTP composition: server.mjs
    | request budget, JSON validation, session and storage readiness
    +-- authentication, recovery and health/metrics
    +-- routes/index.mjs
          +-- account / registration / conversations / history
          +-- hub / vision / analysis-import / discovery
          +-- assistant / library / learning / progress
          +-- wellness / community
    | account write limits / execution leases
Domain services (accounts, knowledge, learning, tasks, social, wellness)
    +-- local extraction/OCR/model workers (bounded processes)
    +-- OpenAI / Gemini / Claude adapters (explicit consent, no fallback)
    +-- encrypted SQLite state repository (single writer)
```

The 14 authenticated domain handlers are independently navigable source modules, not independent deployment units. All existing API routes and storage schema are preserved. Public login and recovery remain at the composition root. Domain rules remain in their existing service modules; do not duplicate authorization in clients.

## Resource and consistency model

- Account identity comes only from the validated session, not from a body field. Authenticated body parsing rechecks the original session and repository readiness before work. New requests fail closed if the SQLite revision is stale.
- A 16 MiB input reservation budget reserves each route's maximum JSON bytes while parsing and releases on completion/error. This is not a full heap bound; parsed objects and model response memory add overhead. HTTP timeouts, body limits and the container memory limit remain necessary.
- One expensive operation per principal, all guest sessions sharing one principal. A fixed capacity of 1–4 across the process is enforced with non-queued leases; default 1. Leases release in finally. Rejected work does not use an analysis quota. Quotas count admitted attempts, not actual token expenditure. Phase 24 persists admissions in the configured account repository. Logout rejects late chat/vision results; it cannot undo a provider request already sent. Password rotation, recovery and account removal conservatively refuse while any expensive operation is active. Same-account conversation deletion refuses while that account holds work.
- Six fixed write-limit buckets (assistant, library, learning, progress, community, wellness) use the account ID rather than session ID. Rolling windows are process-local and reset on restart. No distributed counters.
- Encrypted SQLite retains a single revisioned JSON payload and compare-and-swap writes. Domain mutations are synchronous, read fresh process-local state and commit atomically. No multi-writer or multi-replica guarantee. Keep one backend instance.
- Private /metrics aggregates by fixed route group, work class and request-body reservation, never exposes account IDs or text. Request IDs propagate through the gateway. Metrics not publicly proxied. No external monitoring service yet.

## Future architecture evolution (not implemented)

| Trigger | Change | Acceptance gate |
| --- | --- | --- |
| State row and copy latency exceed measured budget | Normalized relational storage behind repository interfaces, PostgreSQL when multi-writer needed | Offline migration, exact record reconciliation, rollback and recovery tests |
| Multiple backend replicas needed | Shared session and rate-limit stores, database transactions, idempotency and revocation | Concurrent integration and failover tests |
| Long-running jobs exceed interactive timeout | Durable queue with leases, retries, explicit cancellation and result receipts | No duplicate external effects; restart recovery |
| Document corpus grows | Separate ingestion workers, content index and tested hybrid lexical/vector retrieval | Recall/latency/privacy evaluation |
| Public deployment | Real gateway, identity verification, TLS, secrets management, operational SLOs and abuse controls | Load, penetration, accessibility and device tests; privacy review |
| Provider spend grows | Persistent usage ledger and cost-aware quotas, explicit model policies | Reconciliation with billing and provider contracts |

Do not enable multiple replicas or increase concurrency simply to claim scalability. The current pilot remains limited to 20 accounts/10 sessions; no production throughput or latency benchmark has been performed. Existing encrypted backups remain compatible. Measure memory, tail latency, store write amplification and provider costs with synthetic data before changing capacity.

## Phase 23: persistence repository boundary

`src/repository.mjs` provides the same synchronous snapshot/commit/readiness/close contract for in-memory, legacy JSON, legacy SQLite and opt-in partitioned SQLite. The partitioned format writes changed account records rather than all account ciphertext on each commit. It preserves shared domain state, order and unknown top-level fields in an encrypted manifest, whose revision and ciphertext digests are checked on open. Account row keys remain visible; contents are authenticated with record-specific associated data. The manifest and changed/deleted account rows commit in one SQLite transaction; revision compare-and-swap rejects stale writers. A complete older database snapshot can still be replayed; external monotonic integrity/rollback protection is not implemented. The service still reconstructs the full state in memory and clones it for domain mutations; this is not fully normalized relational storage, multi-writer support or PostgreSQL. Shared social data remains in the manifest. Keep one backend and measure actual resource usage. [Migration guide](storage-migration.md).

## Phase 24: durable admission and crash recovery

The in-process work coordinator now obtains an admission ID from the persistent execution ledger before launching expensive work. A transaction records the operation class, principal and timestamp, and a second write settles the record when the lease ends. If ledger writes fail, new expensive operations fail closed until operator restart/recovery. Startup under the single-writer deployment contract marks outstanding admissions interrupted; it never recreates prompts or automatically repeats provider calls. Account deletion removes the principal link while retaining the global admission count for the rolling hour. Account operations history is owner-scoped and the private metrics aggregate only counts. Memory mode is nonpersistent; legacy JSON mode is for local development only. Expired entries are pruned during ledger mutations/startup, not on a timer. Quotas use host wall time, not a distributed clock. This adds two persistence commits per admitted operation; measure overhead before raising capacity. It is not a durable queue, exactly-once delivery, billing ledger or distributed worker system. [Execution reliability](execution-reliability.md).

## Phase 26: asynchronous platform boundary

[Platform runtime](platform-runtime.md) is an opt-in separate PostgreSQL/Redis service with normalized document/index/job/subscription tables and durable local indexing jobs. Existing product persistence and authentication remain on the established SQLite backend. The product's router now recommends the lowest estimated priced configured provider when all candidate prices are available, while preserving user selection and consent. Provider usage is normalized and monthly totals persisted in the existing repository; estimates do not reconcile billing. The separate runtime provides test-mode subscription processing and Prometheus scraping. No public hosting or cross-store identity migration is implied.

## Phase 27: first cross-service intelligence integration

The existing library calls the platform's transient PostgreSQL cosine ranking API with a separate least-privilege ranking credential. Embeddings are generated only after explicit user approval, and raw source text never enters the platform database. Exact excerpts are reconstructed in the existing backend and source digests protect answer/card previews against deletion or edits. Local retrieval remains the default. The new optional Docker network connects the ranker and pilot on one private host without exposing the databases or broad operator credentials. See [platform runtime integration](platform-runtime.md). Full account/authentication migration remains outstanding.

## Phase 28: account infrastructure and provider reliability

See [account infrastructure](account-infrastructure.md). The async encrypted PostgreSQL migration repository preserves account metadata and splits ordered domain records; imports/restores reconcile exact state. Existing serving persistence remains SQLite. Optional Redis-backed pilot authentication is connected to the existing backend; transient UI state and rate limits remain process-local. Persistent account usage, estimated-spend thresholds and per-provider circuit breakers are implemented, not live billing or distributed execution.

## Phase 29: serving PostgreSQL pilot

The existing domain services can opt into PostgreSQL via a synchronous compatibility adapter backed by a dedicated worker and exclusive advisory lock. It preserves durable commit-before-response behavior and the original encryption format of the PostgreSQL snapshot repository. The bridge blocks during database transactions and rewrites snapshot records, so it remains single-writer and is not suitable for unrestricted production scaling. Shared Redis domain rate limits, configurable evidence-based provider recommendations and verified encrypted snapshot backups are added. [Account infrastructure guide](account-infrastructure.md).

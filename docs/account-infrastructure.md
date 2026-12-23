# Account persistence, shared authentication and AI cost controls

## Encrypted PostgreSQL migration repository

Phase 28 adds a separate asynchronous repository under services/platform-runtime/account-repository.mjs. It splits existing SQLite account snapshots into encrypted account metadata and individual ordered conversation, document, card, progress, note, task, receipt and wellness-day records. Shared fields, credentials, recovery hashes, unknown fields and empty/missing collections are preserved. Each ciphertext is bound to its snapshot and record identity; an authenticated manifest records ciphertext digests and revision. PostgreSQL transactions and compare-and-swap revision checks prevent stale updates. Reopening and exact decoded-state comparison verify imports and updates. The current implementation replaces the snapshot's record rows on update; it is a migration repository, **not** the serving application's PostgreSQL backend or a multi-instance guarantee.

Stop the SQLite writer, protect a backup, configure DATABASE_URL and separate SNAP_DATA_KEY (SQLite source/restore key) and SNAP_POSTGRES_DATA_KEY (snapshot key) in your protected environment. Install the platform runtime dependencies. Use a newly generated snapshot UUID and run from repository root:

```sh
node services/platform-runtime/tool/migrate-accounts.mjs import SNAPSHOT_UUID /protected/stopped-source
node services/platform-runtime/tool/migrate-accounts.mjs verify SNAPSHOT_UUID /protected/stopped-source
node services/platform-runtime/tool/migrate-accounts.mjs restore SNAPSHOT_UUID /protected/new-restore
```

The tool reads the source without modifying it, never prints decrypted records, and restores to a fresh encrypted partitioned SQLite directory. Existing snapshots cannot be overwritten by import. No actual user data is migrated in CI. Never use an old snapshot to overwrite newer live state. Keep database volume and backup encryption, private network, role separation, key retention and restore drills in place. Full relational production cutover still requires asynchronous domain transactions and concurrency tests.

## Redis-backed existing application authentication

Optional SNAP_SHARED_AUTH_TOKEN (at least 32 characters, distinct from operator and ranking credentials) enables shared session identity for the existing application's login/logout/account recovery. On a host-run backend, the private service lives at loopback 8010. With both private network overlays, SNAP_PLATFORM_AUTH_TRANSPORT=private-compose selects the private ranker host; the pilot overlay passes the auth token. The existing pilot store remains authoritative for identity and password validation. Redis stores hashed token keys, credential epochs and identity with eight-hour TTL; a Lua script enforces the existing 10-session limit and atomic replacement. Every authenticated request and post-body check revalidates the session, and long AI operations check again before saving. Password rotation or deletion invalidates credentials even if remote revocation fails. No fallback to local authentication on service outage. Temporary plans, previews and history remain process-local and disappear on restart. Existing sessions are not migrated when switching modes; sign in again. Use a dedicated Redis instance per deployment; the pilot session namespace is shared within that instance. Redis AOF can retain metadata; protect and expire backups. This is not full multi-instance support: the SQLite domain writer, login throttles, write limits and temporary session state remain local. Private service HTTP is limited to a trusted same-host network. Do not expose it publicly.

## AI provider controls

The running backend now records account-specific monthly token counts and price estimates in the encrypted account store, as well as anonymous global aggregates. GET /api/v1/account/usage returns only the owner's current month; export includes their historical aggregates (up to 12 months) and account deletion removes them. Circuit breakers open after three transient failures for one provider, then permit one probe after 60 seconds. No automatic fallback or retries. Private metrics contain provider availability and observed successful-response latency. Routing remains capability/cost-based; latency/quality-aware ranking is not implemented.

Optional SNAP_MONTHLY_BUDGET_MICRO_USD and SNAP_ACCOUNT_BUDGET_MICRO_USD gate future provider calls when the current month's recorded estimated spend reaches the configured threshold. They require operator-supplied model prices and block if usage/pricing for the month is incomplete. This is **not** a hard dollar ceiling: requests already admitted can exceed the threshold; failed/unreported provider charges and cached-token pricing may differ from estimates. No real payments or live provider verification. No end-user billing plans or credits are enabled.

## Acceptance boundaries

CI uses disposable keys and synthetic data. No public deployment or production account data migration has been performed. Next steps: serving database integration, distributed rate limits, scoped durable jobs, billing reconciliation, release and legal gates.

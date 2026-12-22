# Execution reliability

## What runs now

The modular backend handles vision, chat, cloud planning, document extraction and grounded-answer synthesis through a bounded execution coordinator. Each admitted operation gets a random ID and an hourly admission record before work begins. Capacity and same-account exclusion are checked first; rejected work does not consume a new admission. The ledger persists in the configured state repository and is encrypted when that repository uses an encryption key.

The record stores operation class, principal, start/end time and status only. No prompt, binary, source excerpt, model reply, credentials, session ID or provider request body is recorded. The record status is `running`, `settled` (execution ended, including errors), or `interrupted` (unfinished record found on startup). It does not attest that a requested task succeeded. Never use a status as evidence that an external action completed.

## Crash, restart and privacy behavior

Run exactly one backend writer. On startup existing running records are marked interrupted. Their admission still counts until its rolling-hour window expires. No automatic replay, fallback, resubmission or job reconstruction occurs; a provider might have processed a request before a crash and may still charge for it. The user may explicitly choose to retry, subject to remaining quota. There is no exactly-once guarantee. Admission/settlement failures stop new expensive work until storage is verified and the backend restarted. If a response was already sent, a settlement failure cannot change it; the record may remain running until recovery. Account deletion removes the principal link but preserves anonymous global admission counts until expiry. Guest requests share one principal.

The ledger is bounded by configured hourly limits plus outstanding work, not a long-term activity archive. Entries outside the last hour are excluded from user reads and pruned on a subsequent ledger mutation or startup, not by a timed cleanup job. Old backups can retain old metadata. A host clock rollback can extend a quota window. The single-writer requirement and encryption key management remain unchanged.

## Operator verification

Use the private backend metrics (not forwarded to public web clients):
- `execution.available`: false means ledger failure; investigate storage and restart safely.
- `usageLedger`: aggregate admitted/running/settled/interrupted counts.
- `storage`: repository format and available write counters.

Authenticated persistent accounts can GET `/api/v1/account/operations` (web bridge also permits this route) for recent operation IDs, class, timestamps and status; guests cannot view the endpoint. Export includes only the owner's recent records. No dedicated client screen yet. The counts are request attempts, not token usage or monetary cost. Both SQLite formats are exercised by restart tests and Docker smoke checks; use synthetic content and disposable keys. No live provider or public load test is claimed.

## Future migration

Durable background queues need payload-specific retention, cancellation, idempotency, transactional result publication, worker leases, and external-effect reconciliation. A real billing ledger requires provider-specific usage fields and reconciliation with invoices. Neither is introduced by these admission records. Redis or PostgreSQL distributed execution requires a separate consistency and migration design; do not scale replicas on the current store.

## Phase 25: chat request idempotency

Chat accepts an optional client-generated `requestId` of 16–64 URL-safe characters. Web and Android reuse the ID for an unchanged draft while it remains in memory. Before provider dispatch the server persists a conversation-scoped claim and a SHA-256 fingerprint of normalized message, provider and optional image encoding; no image bytes are retained in the claim. Completion marks the claim and saves the message pair in one transaction. Reusing a completed ID with matching input returns the current saved conversation without calling a provider; changing the payload is rejected. An unfinished ID is never retried automatically, even after restart. The user can explicitly start a fresh request after considering possible repeat provider charges. Claims are bounded to 64 per conversation and removed with the conversation/account; they are internal metadata, not returned in exports. Persistent storage is required for restart safety. Legacy API clients that omit request IDs retain their previous behavior. Client draft keys do not survive browser reload/app termination, and exactly-once external delivery is not guaranteed. Refresh the saved conversation before initiating a new request after an ambiguous failure.

# Launch requirements and release gate

## Release decision

SNAP.AI is a single-host private pilot, not yet a public service. The first release target is a small, trusted closed beta, not unrestricted signups or an app-store launch. Maximum 20 persistent accounts and 10 simultaneous sessions remain. Do not expose the HTTP ports to the internet. The native Android client still uses local ADB forwarding.

## Implemented release controls

- Optional AES-256-GCM authenticated encryption of the SQLite state payload, random nonce per write, fail-closed missing/wrong key. SQLite metadata is not encrypted; process memory, exports, earlier plaintext data and backups remain separate risks.
- Offline migration/backup to a new encrypted SQLite directory, re-open and compare state, separate restore test. Never migrate in place. Source must be stopped; preserve keys separately. A copy is not a scheduled backup service.
- Password rotation with current-password verification, all account sessions revoked, account export with password and explicit unencrypted-copy confirmation. Web export includes own profile, stored private data, authored posts and sent messages, not received messages or security credentials. Existing account deletion remains available. Exports may contain conversation content and sensitive details; protect them.
- Offline moderation queue and remove/dismiss operations for reported content. Operator-only CLI, not reachable through a member API. Dismiss keeps reporter's hide preference. Review outputs include reported text; do not publish/log them. Operator should handle reports promptly; no staffed service exists.
- Emergency API feature switches for social and wellness. Rolling global and per-account analysis-attempt caps, persisted in Phase 24 when using persistent storage; these are request limits, not dollar-denominated billing controls.
- Closed-beta configuration gate refuses unsupported public mode and requires SQLite, data key, explicit access code, and disabled social/wellness APIs. Does not enable public networking.

## Safe local beta configuration

Use a fresh protected volume or offline migrate existing data. Generate two independent random secrets locally with a trusted cryptographic generator; do not paste them into chat or commit them. In the ignored deploy/pilot/.env set SNAP_ACCESS_CODE (at least 32 characters), SNAP_DATA_KEY (64 hex characters), SNAP_RELEASE_MODE=closed-beta, SNAP_DISABLE_COMMUNITY=1, SNAP_DISABLE_WELLNESS=1, SNAP_HOURLY_LIMIT=30, SNAP_ACCOUNT_HOURLY_LIMIT=5. Configure only the desired AI providers. The backend remains loopback-only and web is published on host loopback. Run the existing private Compose stack. A remote trusted tester may use a separately managed SSH tunnel; never distribute the shared code publicly.

### Backup and restore

Stop the application before copying or migrating. Use the host CLI, from repository root, with SNAP_DATA_KEY set in a protected environment and SNAP_SOURCE_DATA_KEY set only if source is encrypted:

```sh
node services/ai-service/tool/migrate-encrypted.mjs /protected/stopped-source /protected/new-encrypted-backup
```

To restore or rotate the key, run the same command with backup as source, correct source key and a fresh destination/key. Test the restored application on an isolated host/volume before changing the live data directory. Do not delete the old store or backup until verification; historical plaintext copies require separate secure handling. This CLI works with directories accessible on the host; for a stopped Docker volume copy it into a protected host directory first. Losing the encryption key means losing access to encrypted data. No automatic key recovery.

### Moderation

Stop the writer first. In a protected terminal with SNAP_DATA_DIR, SNAP_STORAGE and SNAP_DATA_KEY set for the actual store:
```sh
node services/ai-service/tool/moderation.mjs queue
node services/ai-service/tool/moderation.mjs review REPORT_ID dismiss
node services/ai-service/tool/moderation.mjs review REPORT_ID remove
```
Use only one decision per report. Restart after review. Keep queue content private. For the initial closed beta the social API stays disabled.

## Remaining acceptance checklist (do not mark passed without evidence)

| Area | Before public launch | Current state |
| --- | --- | --- |
| Authentication | Verified email, recovery, per-IP and account throttling, secure HTTPS cookies, abuse protection | local accounts, password change, global login throttle only |
| Hosting | domain, TLS termination, public-safe proxy, network isolation, secrets vault, environment separation, incident response | loopback-only Docker; public exposure unsupported |
| Persistence | normalized schema, concurrency, migration rollback, scheduled encrypted backups, retention and restore drills | single encrypted state row, offline verified copy; operator drill required |
| Privacy | privacy notice, terms, consent/age policy, data inventory, jurisdiction-specific review, support and deletion SLA | local controls; legal text not approved |
| Social | staffed report review, abuse controls, appeals, moderation, privacy/age protections | offline review, kill switch; groups/challenges/achievements deferred |
| Wellness | reviewed safety policy, consent, encryption, no diagnosis, device data safeguards | self-reported journal; disabled in closed beta |
| AI | live test each configured provider, latency/error budgets, provider retention disclosure, rate/cost budgets, groundedness/safety evaluations | mocked provider contracts; rolling attempt limits only |
| Documents | sandbox untrusted parsers, Android file import, scanned PDF OCR, retrieval benchmarks | trusted local files, lexical BM25 only |
| Mobile | HTTPS production endpoint, physical-device QA, accessibility, release signing, store submission | debug APK and emulator-independent API tests only |
| Web | browser/device QA, accessibility, dependency lockfile/security review, performance testing | Next production build and API integration tests |
| Business | billing, subscription cancellation/refunds, tax compliance and monitoring | no payment integration |
| Automation | connector scopes, explicit user approvals, idempotency, audit, revocation, n8n/notifications | bounded local tools only |
| Growth | semantic search, personalized recommendations, internationalization, iOS, capacity benchmarks | deferred until core release verified |

## Operator sign-off

Before inviting even trusted beta testers: verify the exact release commit CI, configure encrypted storage, restore a backup with the real deployment key in an isolated environment, verify chosen provider live without real user content, test login/logout/password change/export/deletion on real devices, document support and incident contacts, review consent/privacy language, keep optional risky features disabled, and set a small invite cap. No public deployment, signed release, live provider test, legal approval or real-device test has been performed by this code change.

## Invite-only onboarding and recovery

Closed-beta registration requires a username-bound, single-use invitation issued offline by the operator. The shared workspace code alone is insufficient to register. The code expires in 24 hours; replacing or revoking it invalidates the old one. Stop the writer, configure `SNAP_DATA_DIR` and `SNAP_DATA_KEY`, then run `node services/ai-service/tool/invitations.mjs issue USERNAME` or `revoke USERNAME`. Send the code privately; never commit it or log it. Restart before the tester registers. Existing pilot-mode registration remains unchanged. Invitees still need private network access and the shared workspace code. Web and Android support invitations and password-confirmed recovery-code generation. Save the single-use recovery code in a password manager: rotating the password, using the code or issuing a new one invalidates the old code. There is no email recovery or identity-verification service; losing both password and recovery code means the account cannot be recovered through this interface.

## Optional private HTTPS gateway

The web proxy supports `SNAP_WEB_HTTPS_ORIGIN=https://YOUR-PRIVATE-BETA-HOST` as an exact canonical origin. In this mode normal bridge requests require its Host, and POST requests require the matching Origin. Browser session cookies, including logout, carry Secure in addition to HttpOnly and SameSite=Strict. The internal cookie-free health probe remains available over loopback. Incoming forwarded-origin headers are not used for authentication. Keep port 3000 bound to loopback, backend port 8002 unpublished, and use a separately configured, firewall/VPN-restricted TLS gateway with a valid certificate and matching host. An illustrative nginx configuration is in `deploy/pilot/private-https.nginx.conf`; replace placeholders, validate with `nginx -t`, verify TLS on the real host, and test cookie behavior in a real browser. This is not a provisioned TLS endpoint or public deployment. The native Android client still uses local ADB forwarding. CI simulates the gateway's upstream HTTP request; it cannot verify a real certificate or network ACL.

## Android private beta release

The client can use a fixed HTTPS origin compiled into its binary via `--dart-define=SNAP_HTTPS_ORIGIN=https://YOUR-BETA-HOST`. It sends POST Origin to the private web bridge, accepts Secure session cookies only in remote mode, never follows redirects, and relies on platform certificate validation (no TLS bypass). Release entrypoint refuses missing or invalid HTTPS origin; cleartext is allowed only by the debug manifest for ADB development. Keep the gateway private/VPN-restricted and configure the same exact HTTPS origin on the web service.

Generate/retain your own upload or distribution keystore outside the repo. Set `SNAP_HTTPS_ORIGIN`, `SNAP_KEYSTORE` (absolute path), `SNAP_STORE_PASSWORD`, `SNAP_KEY_ALIAS`, `SNAP_KEY_PASSWORD` in a protected local environment. From repo root run `python apps/snap-ai-mobile/tool/build_release.py` (Flutter 3.35.7, JDK 17, Android SDK required). The script generates the platform project, runs analysis/tests, builds a signed AAB, verifies the embedded certificate against your keystore, writes a SHA-256 manifest under ignored `snap-release/` and never uploads. The generated release Gradle variant no longer uses the debug signing key. CI uses a disposable synthetic signing key, verifies its bundle, and discards it; never distribute that build. No real release certificate or app store account is provisioned. Physical-device testing of the actual HTTPS gateway remains mandatory. An AAB is for store/internal-track distribution, not direct APK installation.

## Architecture release notes

The backend now separates fourteen authenticated route modules from HTTP composition. The existing API paths and encrypted data format remain unchanged. Session validity and storage readiness are checked after reading authenticated request bodies. Account-scoped write limits survive switching login sessions within the running process. `SNAP_WORK_CONCURRENCY` (1–4, default 1) controls expensive operations; a single account or the shared guest principal can hold only one lease. Account write limits and active execution leases are in-memory; Phase 24 persists hourly admission quotas. None of these are distributed quotas. Keep concurrency at 1 until capacity is measured. See [architecture](architecture.md) for actual boundaries and next scaling decisions.

## Optional partitioned storage

The opt-in `SNAP_STORAGE=sqlite-partitioned` mode is accepted in closed beta with an encryption key. Use a fresh or explicitly migrated data directory; startup rejects mismatched store formats rather than silently creating an empty replacement. The existing offline backup command also supports reversible migration and key rotation via `SNAP_TARGET_STORAGE=sqlite-partitioned` or `sqlite`. Keep the original volume intact until the replacement is independently verified. [Storage migration guide](storage-migration.md).

## Persistent execution controls

A durable admission ledger records metadata before expensive operations and marks any outstanding records interrupted at startup. No automatic provider retry or resumed job is triggered. If a ledger write fails, new expensive operations are disabled until the operator verifies storage and restarts the single writer. The private `/metrics` endpoint reports aggregate counts and execution availability; `/api/v1/account/operations` returns only the signed-in owner's last-hour metadata, also included in account export. Requests may still be charged by providers after disconnection or process interruption. See [execution reliability](execution-reliability.md).

## Platform staging status

See [platform runtime](platform-runtime.md). The optional staging stack adds tested-by-CI database and queue infrastructure, Redis session APIs, pgvector retrieval and Stripe test-mode processing, but does not migrate or replace existing app data or authentication. Use synthetic data only and retain the private beta deployment. Live commercial launch, billing integration, managed TLS/cloud provisioning, full operational/security review and data migration remain blockers.

## Account infrastructure progress

See [account infrastructure](account-infrastructure.md) for the new PostgreSQL migration repository, optional Redis session identity and provider spend thresholds. Full database cutover, public auth, distributed rate limiting, actual deployment, live payment and legal acceptance remain blocked. Do not mark the entire release checklist complete.

## Phase 29 release boundary

An optional PostgreSQL serving pilot now exists; production closed-beta configuration continues using encrypted SQLite. The new PostgreSQL mode needs measured latency/memory, migration/restore drills on the actual deployment and a native asynchronous domain repository before multi-instance serving. Redis domain write limits and provider routing policies are opt-in. The backup command verifies a consistent account snapshot; no scheduled off-host backup or managed disaster recovery is configured. Actual cloud infrastructure, device tests, legal policies and commercial payment approval remain release blockers.

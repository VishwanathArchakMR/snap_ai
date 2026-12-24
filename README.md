# Snap.AI — Local vision, conversation and discovery workspace

**Snap. Ask. Understand.**

Snap AI is an AI-powered image understanding and communication platform in development. The original repository established a broad microservices architecture, but nearly all source files were empty. This milestone implements the first end-to-end vertical slice without claiming the rest is operational.

## Run locally

Node.js 22 or newer. No package installation needed for the pilot.

```sh
node services/ai-service/server.mjs
```

Open http://127.0.0.1:8002 and enter the access code printed in your terminal. Set SNAP_ACCESS_CODE to a private code of at least 24 characters if you need a stable code across restarts. Select a PNG or JPEG (up to 5 MB), optionally ask a question, and analyze it. Default mode checks image header dimensions and size; it does not perform semantic recognition. No image is saved by the application. Optional session history retains result text, questions and metadata in memory only (up to 20 entries); clear it or sign out to delete it. Sessions expire after eight hours, and restart clears all sessions.

## Next.js workspace (Phase 5)

Keep the backend running on port 8002. In another terminal:

```sh
cd apps/snap-ai-web
npm install
npm run dev
```

Open http://127.0.0.1:3000. The new responsive workspace provides Vision, Conversations, Discover, History and Settings. All API calls use a same-origin, allowlisted local proxy; the server-side AI key stays in the backend. The original browser pilot remains available at port 8002. For a production-mode **local** build use `npm run build` then `npm start`. Direct dependencies are pinned; the npm lockfile still needs to be generated and committed for reproducibility. Do not expose either service to the internet.

## Android mobile client (Phase 6)

A Flutter development client implements camera/gallery input, vision, conversations, discovery, history and settings against the same local API. See [Android setup](apps/snap-ai-mobile/README.md). Use USB/ADB port forwarding; do not expose the backend on a public network. The Android platform is generated from a clean Flutter template by the preparation script; iOS and release builds are not implemented.

## Local community (Phase 7)

The Next.js Community tab supports opt-in profiles, text posts, likes, direct messages, unread counts, blocking, sender/author deletion and reports. It refreshes every three seconds while the tab is open; no WebSocket or push notifications yet. All data stays in the same local account store, unencrypted at rest. Community is disabled by default; disabling hides profile and content but retains it. Deleting an account removes its community content and messages. Reports hide content for the reporter and are retained in the local JSON store for operator review; no automatic moderation or admin dashboard is implemented. No AI chat or image is shared automatically. Community is for trusted local accounts only; mobile and legacy browser community UI are not implemented yet.

## Experimental edge intelligence (Phase 8)

The Next.js Vision tab includes a separate local shape lab. The browser decodes a selected PNG/JPEG into a 96×96 sample, extracts a normalized 16×16 foreground mask and classifies it using a trained nearest-centroid model. No image is transmitted for this operation, and no API key is needed. This model is limited to single dark, upright circles, squares and triangles on a light background; photographs, arbitrary objects and OCR are unsupported. The model can abstain; its distance and margin are not calibrated confidence probabilities. Native image decoding can allocate more memory than the resized output; use trusted local files. The existing explicit-consent cloud vision path remains separate. This is browser-local inference, not a mobile-native model or an offline-installable PWA.

Train and reproduce the artifact: `cd apps/snap-ai-web` then `npm run train:edge` and `npm run test:edge`. See [model card](docs/edge-model-card.md).

## Private Docker deployment (Phase 9)

Run the implemented backend and web application in two non-root containers using [the private deployment guide](deploy/pilot/README.md). SQLite is optional for the host runtime and the default in the Docker stack. Existing JSON data can be migrated on first SQLite open; the source file is retained. The deployment binds the web port to host loopback and does not publish the backend API or database. Readiness, privacy-minimized structured request logs and internal aggregate metrics are included. This is a private single-host pilot, not public production infrastructure or an actual cloud deployment.

## Optional local pretrained intelligence (Phase 10)

Next.js and Android Vision now expose explicit metadata, English OCR, MobileNetV2 classification and consent-controlled cloud vision modes. Install the optional host-local CPU engines using [the local intelligence guide](docs/local-intelligence.md). Model provisioning verifies the published weight checksum. No automatic cloud fallback. The existing private Docker stack does not yet include the optional engines.

## Local task assistant and visual-context conversations (Phase 11)

The Next.js and Android Assistant tabs execute bounded local commands: `Note: ...`, `Tasks: first; second`, `Guide: ...`, and `Word count: ...`. A server-generated plan expires after five minutes and requires explicit approval. Notes, checklists and up to 20 execution receipts are saved privately in the account store. The tools perform actual local writes or retrieval/counting; no shell, arbitrary URLs or external app actions. Optional consent-gated LLM planning proposes validated local tools; it never executes automatically. Delete notes/tasks and their related receipts, or clear receipts separately. In Vision, signed-in users can explicitly save the latest session analysis into a new conversation, then send its text evidence and recent messages to a configured cloud model with per-turn consent. Follow-up chat supports an optional new image attachment with explicit consent; image bytes are not retained locally. See [assistant guide](docs/task-assistant.md).

## Persistent accounts and chat

Unlock using the terminal access code, create a local account, sign out, then sign in using the username and password. Passwords are salted and hashed with scrypt. Accounts and saved text conversations persist in `.snap-ai/accounts.json` (override the directory with `SNAP_DATA_DIR`). The JSON store is local, not encrypted at rest, and intended for one server process only. Do not share the data directory. It is excluded from Git. Delete individual conversations or delete the account in the UI; backups and filesystem remnants are outside application deletion control.

Set `SNAP_CHAT_MODEL` (or reuse `SNAP_VISION_MODEL`) and `OPENAI_API_KEY` for chat. Each turn requires consent to send recent context (up to 12 previous messages) to the provider and persist the user/assistant pair. No image is retained or passed into text chat. Without a configured model, chat returns an explicit unavailable error. Existing guest image analysis still works. Up to 20 accounts, 20 conversations per account and 20 turns per conversation are supported. The local request quota is shared by vision and chat.

## Local discovery and recommendations

The discovery panel retrieves practical next steps from 12 original English-language editorial guides across technology, learning, food, shopping and everyday tasks. Ranking uses deterministic keyword/title matching and abstains on insufficient overlap. Account preferences only break relevance ties; guests can search without saving preferences. Each result includes matched terms, the original guide text, actionable steps and a local source record. This is a small curated prototype, not a trained recommender, live search, or externally verified knowledge base. Queries are not persisted or sent to a model. The image context button only copies text into an editable query; it does not analyze the image again.

- Catalogue: `ai-ml/knowledge-base/databases/context/pilot-guides.json`.
- Retrieval and preference validation: `services/ai-service/src/recommendations.mjs`.
- Reproduce the authored fixture evaluation: `node services/ai-service/test/evaluate-recommendations.mjs`.
- Fixtures are synthetic and authored alongside the catalogue; they check expected top results and abstention, not independent real-world accuracy.

### Optional real AI vision

Set OPENAI_API_KEY and SNAP_VISION_MODEL to your own server-side key and an image-input-capable Responses API model (see provider documentation). For local environment files, use Node's `--env-file=.env` flag. Do not commit keys. The browser must explicitly opt in before an image is transmitted. Provider processing and billing may apply; local no-storage behavior does not guarantee provider retention rules.

```sh
node --env-file=.env services/ai-service/server.mjs
```

The server binds only to loopback; do not deploy it publicly until production-grade authentication, distributed quotas, abuse controls, TLS and privacy review are implemented. The local access gate is not production account authentication. Five failed logins per minute and 30 analysis attempts per rolling hour are limited globally per server process.

## Test

```sh
node --test services/ai-service/test/*.test.mjs
```

Tests use a mocked provider and do not spend API credits. The real provider has not been live-tested.

## Architecture

Browser image picker → same-origin HTTP API → bounded payload and image-header validation → metadata-only mode OR explicitly consented vision request → result and uncertainty notice.

- `services/ai-service/src/analysis/vision.mjs`: metadata validation and optional vision adapter.
- `services/ai-service/server.mjs`: local HTTP server, static UI and health route.
- `apps/snap-ai-web/mvp/`: responsive browser pilot, not the planned Next.js app.
- `services/ai-service/test/pilot.test.mjs`: automated contract and HTTP tests.
- [Original architecture](docs/original-architecture.md): prior roadmap, not verified capabilities.
- [Original CI design](docs/planned-ci.yml): archived until the planned services are implemented. The active workflow runs real pilot tests.

## Product direction

[SNAP.AI product vision and implementation roadmap](docs/product-vision.md): the Home experience connects AI, vision, personal progress, community, everyday productivity and discovery. The default home is implemented in web and Android, with account-scoped daily overview and persistent private habit check-ins. Local intent rules propose a capability; they do not send data or execute actions automatically.

## Multi-provider AI

Select OpenAI, Gemini or Claude for cloud chat and vision in web or Android. Configure backend keys and compatible model IDs using [the multi-provider guide](docs/multi-provider.md). No automatic fallback or paid call on startup. The cloud planner still uses OpenAI.

## SNAP Knowledge

Private text documents, OCR/analysis import, exact source retrieval and consent-bound cited cloud synthesis in web and Android. [Knowledge guide](docs/knowledge.md).

## Development sequence

1. Image analysis vertical slice (previous CI passed).
2. Local access code, expiring sessions, request quotas and opt-in in-memory history (CI passed).
3. Persistent local accounts, isolated text conversations, consent and deletion controls (CI passed).
4. Local evidence-linked recommendation retrieval, preferences and fixture evaluation (CI passed).
5. Next.js local workspace and API proxy (production build and integration CI passed).
6. Flutter Android development client (APK and integration CI passed).
7. Local community, direct messages and polling-based updates (backend and frontend CI passed).
8. Experimental trained browser-local shape classifier (training, evaluation and build CI passed).
9. Private Docker stack, SQLite migration and observability (container build/restart CI passed).
10. Optional local pretrained classification and English OCR (web/mobile/deployment CI passed; OCR smoke test misread one character; character-error-rate evaluation added).
11. Local task execution and visual-context conversations (all five CI jobs passed).
12. Dependency-aware AI planning, workspace search/export, Android assistant and multimodal conversations (CI passed after Android dialog fix).
13. Task scheduling, editing, pinned notes, offline arithmetic, summaries and batch completion (CI passed).
14. Unified product home, local intent routing, personal progress and Android community (all five CI jobs passed).
15. Multi-provider cloud chat and vision, explicit provider consent and provenance (all five CI jobs passed).
16. Private knowledge library and source-grounded answers (all five CI jobs passed).
17. BM25 retrieval, private document import and organization, source-linked flashcards and spaced reviews (all six CI jobs passed).
18. Private wellness journal, activity goals and weekly self-reported summaries in web and Android (all six CI jobs passed).
19. Launch safeguards: encrypted SQLite, account security/export, offline moderation, backup verification and closed-beta configuration gate (all six CI jobs passed).
20. Single-use beta invitations, one-time recovery codes, web/Android onboarding and opt-in private HTTPS gateway controls (five jobs passed; gateway integration test failed).
21. Fixed-host HTTPS Android client, gateway test correction and local signed release bundle tooling (all six CI jobs passed).
22. Modular domain routing, shared request/session protection, bounded execution and account-level rate limiting (all six CI jobs passed).
23. Pluggable persistence repository, encrypted per-account SQLite partitions and reversible migration (all seven CI jobs passed).
24. Persistent admission quotas, interrupted-work recovery and account-scoped operational history (all seven CI jobs passed).
25. Durable chat request claims and retry-safe web/Android submission (all seven CI jobs passed).
26. Asynchronous PostgreSQL/Redis platform runtime, leased indexing jobs, hybrid search, provider usage accounting, monitoring and test billing (all eight CI jobs passed; separate staging runtime).
27. Consent-gated semantic library integration with transient PostgreSQL ranking, web/Android UI and cross-service tests (all eight CI jobs passed).
28. Encrypted PostgreSQL migration repository, optional Redis-backed pilot authentication, provider circuit breakers and per-account cost thresholds (all eight CI jobs passed).
29. Opt-in PostgreSQL serving, shared Redis domain write limits, evidence-aware model suggestions and verified encrypted backup tooling (CI pending).

Most scaffold files, model checkpoints, remaining mobile platform code, microservices and infrastructure remain unimplemented. Use the dedicated deploy/pilot/compose.yaml rather than the old full-stack Makefile or Compose commands. The small synthetic shape classifier is trained; no general-purpose model has been trained or scale-tested.

### SNAP Learning and document ingestion
Web supports local PDF/DOCX text extraction and review; Android supports pasted/OCR documents, organization and flashcards. The private Docker backend includes Python and Poppler. Host-local execution requires `SNAP_DOCUMENT_PYTHON` pointing to Python and `pdftotext` on PATH. See [knowledge guide](docs/knowledge.md).

### SNAP Health & Fitness
Private activity and sleep minutes and meal notes, optional user-chosen activity goal, seven-day summaries and editable daily records. No clinical assessment, dietary prescription, automatic calorie calculation, wearable integration or external AI transmission. See [wellness guide](docs/wellness.md).

## Launch readiness

[Release requirements and operator runbook](docs/launch-readiness.md). Initial closed beta requires encrypted storage and disabled social/wellness APIs. Public launch is not supported by the current networking/authentication design. Configure secrets and verify deployment before inviting users.

## Main architecture

[Implemented architecture and scaling boundaries](docs/architecture.md). The private backend is a modular monolith with fourteen authenticated domain handlers, centralized request validation, account-scoped write budgets, bounded execution leases and encrypted single-writer storage. The default expensive-work concurrency remains one. No public service or horizontal scaling is implied.

### Storage architecture

The optional `sqlite-partitioned` mode encrypts each account separately and atomically updates a shared authenticated manifest. Existing `sqlite` installations remain the default and require explicit offline migration into a new directory before switching. [Storage migration guide](docs/storage-migration.md).

### Execution reliability

Expensive operations now reserve a persisted hourly admission before starting and settle it on completion or error. Startup marks unfinished work interrupted without reissuing external requests. The account operations endpoint and private metrics expose recent metadata, not payloads. See [execution reliability](docs/execution-reliability.md). Persistent quotas require a persistent store; the service remains single-writer.

## Platform infrastructure staging

[Platform runtime guide](docs/platform-runtime.md) documents the new asynchronous PostgreSQL/Redis/pgvector runtime, worker, monitoring and test billing. This is a separate staging stack, not a migrated version of the current mobile/web app. Keep real user data out until migration/security acceptance passes.

[Account infrastructure and migration guide](docs/account-infrastructure.md) — opt-in shared authentication and reversible PostgreSQL snapshot migration, not a serving database cutover.

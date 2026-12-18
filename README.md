# Snap.AI — Vision pilot

**Snap. Ask. Understand.**

Snap AI is an AI-powered image understanding and communication platform in development. The original repository established a broad microservices architecture, but nearly all source files were empty. This milestone implements the first end-to-end vertical slice without claiming the rest is operational.

## Run locally

Node.js 22 or newer. No package installation needed for the pilot.

```sh
node services/ai-service/server.mjs
```

Open http://127.0.0.1:8002. Select a PNG or JPEG (up to 5 MB), optionally ask a question, and analyze it. Default mode checks image header dimensions and size; it does not perform semantic recognition. No image is saved by the application.

### Optional real AI vision

Set OPENAI_API_KEY and SNAP_VISION_MODEL to your own server-side key and an image-input-capable Responses API model (see provider documentation). For local environment files, use Node's `--env-file=.env` flag. Do not commit keys. The browser must explicitly opt in before an image is transmitted. Provider processing and billing may apply; local no-storage behavior does not guarantee provider retention rules.

```sh
node --env-file=.env services/ai-service/server.mjs
```

The server binds only to loopback; do not deploy it publicly until authentication, quotas, abuse controls, TLS and privacy review are implemented.

## Test

```sh
node --test services/ai-service/test/pilot.test.mjs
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

## Development sequence

1. Image analysis vertical slice (implemented here; CI verification pending).
2. Add authentication, quotas and secure upload handling.
3. Connect an authenticated conversation/session service with opt-in persistence.
4. Add evidence-grounded recommendations and evaluation.
5. Integrate the planned Next.js and Flutter clients.
6. Only then activate multi-service Docker, deployment and monitoring workflows.

Most scaffold files, model checkpoints, mobile code, microservices and infrastructure remain unimplemented. Do not run the old full-stack Makefile or Compose commands expecting a working deployment. No model has been trained or scale-tested.

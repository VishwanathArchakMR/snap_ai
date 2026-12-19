# Phase 9 — Private single-host deployment

This stack replaces **only the implemented pilot runtime**, not the legacy empty infrastructure. Docker Engine with Compose v2 and Node 22.13+ for host SQLite use are required. It is not a public production service.

## Start

From the repository root, copy `deploy/pilot/.env.example` to `deploy/pilot/.env`, generate a private access code using `node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"`, and enter it in the file. Keep this file private. Optional provider credentials are sent only to the backend container. Local Docker administrators can inspect container environments; do not treat env variables as a managed secret vault.

```sh
docker compose --env-file deploy/pilot/.env -f deploy/pilot/compose.yaml up -d --build --wait
```

Open http://127.0.0.1:3000. Only port 3000 is published on host loopback. The web container shares the backend network namespace so its proxy can reach the API at 127.0.0.1:8002. Do not connect unrelated containers to this project network. The mobile client still uses the original host-run backend and ADB forwarding, not this container stack. To use the private stack on a remote trusted machine, use an SSH local port forward (e.g. `ssh -N -L 3000:127.0.0.1:3000 user@host`), not public HTTP exposure. No cloud account is provisioned.

## SQLite migration and backups

The container defaults to SQLite, in named volume snap-data. The store uses one versioned JSON state row in SQLite, with atomic updates and optimistic revision checks. This is a migration step, not normalized relational tables or multi-process support. Accounts, chats, community data and preferences persist; sessions and history intentionally reset. Data is unencrypted at rest.

For existing host JSON data, stop the old process, make a protected backup of the complete data directory, and run `SNAP_STORAGE=sqlite node services/ai-service/server.mjs` on Unix (PowerShell: `$env:SNAP_STORAGE='sqlite'; node services/ai-service/server.mjs`). The first SQLite open imports existing accounts.json in the same directory. It leaves the legacy file unchanged; further opens use SQLite. JSON mode refuses to start if the SQLite file exists. Do not delete the database to roll back, as it may contain newer writes. The Docker volume starts empty unless you explicitly import data.

To import a legacy JSON file into a **new empty** Docker volume on Linux/macOS, build the images first, stop the old server, back up the original and run this from repository root before starting the stack:
```sh
docker compose --env-file deploy/pilot/.env -f deploy/pilot/compose.yaml run --rm --no-deps --user 0 -v "$PWD/.snap-ai:/migration:ro" backend sh -ec 'test ! -e /data/accounts.sqlite && test ! -e /data/accounts.json; cp /migration/accounts.json /data/accounts.json; chown 1000:1000 /data/accounts.json; chmod 600 /data/accounts.json'
```
This command aborts if the target already contains data. The legacy JSON copy contains sensitive data and remains in the volume. Protect it and any backups.

To back up the container data, stop both services first, use `docker compose --env-file deploy/pilot/.env -f deploy/pilot/compose.yaml cp backend:/data/. ./snap-backup/` into a protected empty directory, and restart the stack. Backups contain password hashes and unencrypted messages; protect access. Test restores on a separate volume before using them. Never use `down -v` unless intentionally deleting the data volume. No automated backup, restore or retention service is installed.

## Observability

```sh
docker compose --env-file deploy/pilot/.env -f deploy/pilot/compose.yaml ps
docker compose --env-file deploy/pilot/.env -f deploy/pilot/compose.yaml logs --tail 100 backend
docker compose --env-file deploy/pilot/.env -f deploy/pilot/compose.yaml exec backend node -e "fetch('http://127.0.0.1:8002/metrics').then(r=>r.text()).then(console.log)"
```

Backend readiness checks the SQLite revision; liveness is /health. Logs contain random request IDs, fixed route groups, HTTP status and duration, not request bodies, raw URLs, credentials or messages. Counters are process-local and reset on restart. The backend metrics and readiness endpoints are not included in the web proxy allowlist. Web health checks the API through the proxy. Docker logs rotate. Both processes run non-root with dropped Linux capabilities and read-only root filesystems, except scoped writable mounts.

## Upgrade / limitations

Run `up -d --build --force-recreate --wait` after code changes so both containers recreate their shared namespace. This remains a single-writer, single-host trusted pilot; no TLS termination, public signup, secure cookies for HTTPS, distributed rate limits, external monitoring, vulnerability review, automated restore, database normalization, high availability or production load testing. No cloud deployment has occurred. Direct npm dependencies are pinned but transitive lockfile and base-image digest pinning remain pending. Use private access only.

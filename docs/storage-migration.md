# Storage migration and recovery

The default deployed mode remains `sqlite` (one encrypted state row when a key is configured). The optional `sqlite-partitioned` mode requires a 32-byte hex encryption key and uses `accounts-v2.sqlite`. It is a single-writer, transactional SQLite implementation, not a network database.

## Why partition?

Account-specific writes update only the changed encrypted account rows plus the shared manifest. Other accounts' ciphertext is unchanged. This reduces account-row rewrites; the manifest can still grow with shared community data, and the backend still clones and serializes the state in memory. No latency, disk-write or capacity improvement is claimed without measurement. The private metrics expose aggregate commit/row-write counts only. Account identifiers are visible in SQLite row keys; account contents and shared metadata are encrypted. Authenticated manifest digests detect substituted/missing account ciphertext at open, but not replacement of the entire database with an earlier valid backup.

## Offline migration (both directions)

1. Stop **all** application and operator writers. Take a separately protected copy and preserve its key. Do not move or overwrite the source.
2. Set `SNAP_SOURCE_DATA_KEY` to the source key if encrypted (otherwise leave unset). Set `SNAP_DATA_KEY` to a new or securely retained target key in the protected operator environment. Never put keys in command history, logs or the repository.
3. Set `SNAP_TARGET_STORAGE=sqlite-partitioned` and run from the repository root with Node 22.13+:

```sh
node services/ai-service/tool/migrate-encrypted.mjs /protected/stopped-source /protected/new-target
```

The target directory must not exist. The tool opens SQLite sources read-only, preserves the state in memory, creates a new encrypted database and compares the complete decoded state after reopening. A legacy directory containing both JSON and the old SQLite file uses the SQLite source (the existing legacy migration behavior). A directory containing both partitioned and legacy formats is rejected. If migration fails, do not use the target: retain the source and investigate. There is no automatic in-place migration or key recovery.

4. In a separate isolated deployment, point the backend at the new directory or a protected volume populated from it, set `SNAP_STORAGE=sqlite-partitioned` and the target key. Test authentication, account recovery, documents, conversations, task/learning state, deletion and backup restoration using an approved test account. Verify readiness and the exact release CI. Only then switch the stopped beta deployment to the new volume.
5. Rollback before new writes: restore the original directory, key and storage mode. After new writes, do not simply switch back; stop all writers and migrate the latest partitioned state into a **new** legacy SQLite directory with `SNAP_TARGET_STORAGE=sqlite`. Reconcile and test it before switching. Preserve both copies until verified.

The same offline command can create encrypted backups and rotate keys in either format. Invitation and moderation tools honor `SNAP_STORAGE`; still stop writers before using them. The Compose default remains legacy SQLite. CI exercises both SQLite formats with synthetic data and disposable keys. Real data migration, operational restore drills and capacity testing remain operator requirements.

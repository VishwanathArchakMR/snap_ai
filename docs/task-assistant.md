# Phase 11 — Execute local tasks with approval

Start the existing Node backend and Next.js web client, sign into a persistent local account, and open Assistant. Examples:

- `Note: Review the project requirements tomorrow` — writes a private note.
- `Tasks: Read chapter one; Solve five problems; Review answers` — creates three independent checklist items.
- `Guide: wifi router troubleshooting` — searches the existing local catalogue and returns source-linked evidence, or no match.
- `Word count: some text here` — counts whitespace-separated words and Unicode code points.

Prepare plan displays every proposed tool and its input. Approval executes only the server-held plan for that session, for five minutes; cancel or replace it to invalidate it. Execution saves results and records in a single account-state transaction. The workspace is private, supports task completion/deletion, note deletion and receipt clearing. Quotas: 50 notes, 100 tasks, 20 recent receipts, 8 tasks per plan, 30 assistant writes/minute/session. Account deletion removes the assistant state. No arbitrary shell, file, network, or third-party tool calls. Planning is deterministic command parsing, not a general autonomous LLM agent. No paid API required.

## Analysis follow-up

In Vision run any analysis, then choose Start conversation from analysis. Confirm saving its question, result text, notice and metadata into a new private conversation. The original image is never saved. Only the latest successful analysis in that session is attachable; clearing history or logging out invalidates it. The normal chat consent covers sending this saved evidence with each follow-up. The model sees text evidence, not pixels; it may be inaccurate and is treated as untrusted data. Conversation/account deletion removes the saved evidence from the active store; protected backups can retain older copies.

The assistant and evidence UI are implemented in Next.js, not Flutter. All features remain in the private single-host pilot. CI covers approval, expiry, isolation, persistence, real local writes, guide retrieval, word counting and mocked provider context. Real cloud calls are not tested.

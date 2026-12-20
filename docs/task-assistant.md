# Phase 11 — Execute local tasks with approval

Start the existing Node backend and Next.js web client, sign into a persistent local account, and open Assistant. Examples:

- `Note: Review the project requirements tomorrow` — writes a private note.
- `Tasks: Read chapter one; Solve five problems; Review answers` — creates three independent checklist items.
- `Guide: wifi router troubleshooting` — searches the existing local catalogue and returns source-linked evidence, or no match.
- `Word count: some text here` — counts whitespace-separated words and Unicode code points.

Prepare plan displays every proposed tool and its input. Approval executes only the server-held plan for that session, for five minutes; cancel or replace it to invalidate it. Execution saves results and records in a single account-state transaction. The workspace is private, supports task completion/deletion, note deletion and receipt clearing. Quotas: 50 notes, 100 tasks, 20 recent receipts, 8 tasks per plan, 30 assistant writes/minute/session. Account deletion removes the assistant state. No arbitrary shell, file, network, or third-party tool calls. Local planning uses deterministic command parsing. Optional AI planning uses the configured OpenAI model to propose a structured, validated plan, sending only the user-entered goal with consent. Set SNAP_PLANNER_MODEL or use the chat/vision fallback. Dependencies refer to earlier steps; downstream steps are skipped when prerequisites do not complete. Search workspace: ... retrieves private notes/tasks locally. Web workspace filtering and explicit JSON export are available. No paid API required.

## Analysis follow-up

In Vision run any analysis, then choose Start conversation from analysis. Confirm saving its question, result text, notice and metadata into a new private conversation. The original image is never saved. Only the latest successful analysis in that session is attachable; clearing history or logging out invalidates it. The normal chat consent covers sending this saved evidence with each follow-up. The model sees saved text evidence; optionally attach a new PNG/JPEG up to 5 MB in a chat turn to use the configured image-capable SNAP_VISION_MODEL. Each image is sent only with explicit consent and is not retained in the conversation store. A text marker records the attachment, and prior images are not resent. Conversation/account deletion removes the saved evidence from the active store; protected backups can retain older copies.

The assistant and evidence UI are implemented in Next.js and Flutter Android. JSON export is web-only. All features remain in the private single-host pilot. CI covers approval, expiry, isolation, persistence, real local writes, guide retrieval, word counting and mocked provider context. Real cloud calls are not tested.

## Phase 13 — Personal productivity workspace

Edit tasks and notes, pin important notes, and set date-only deadlines and low/normal/high priorities. The web interface supports batch completion or reopening for up to 20 selected tasks. Android supports editing, pinning and scheduling; batch selection is web-only. Editing a note or task removes receipts that contain its older entry; backups can still retain earlier copies. Date counts use UTC; no scheduled push notifications or reminders are implemented. `Calculate: (25 + 15) * 2` runs bounded decimal arithmetic locally (no arbitrary code, floating-point results), and `Task summary` counts completed, open, overdue and high-priority tasks. The cloud planner can propose these two tools but still requires approval. Web conversations can be renamed without discarding messages or attached analysis evidence. All operations stay account-scoped.

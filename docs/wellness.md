# SNAP Health & Fitness

Open Health & fitness from Home or use a supported local intent such as "log sleep". Sign into a persistent account. Select a UTC date in the last 90 days, enter optional activity and sleep minutes and a short meal note, then explicitly approve saving. Missing numeric fields are null, not zero. A day may be edited or deleted. Revision checks reject edits made from outdated records while that entry exists.

Seven-day summaries are factual arithmetic over logged days. An optional user-chosen activity target is applied to those logged activity days, not prescribed by the application. No weight-loss advice, nutritional estimates, clinical recommendations or wearable integration.

Journal data remains on the private host and is not sent to AI providers or automatically included in social, discovery, chat or overview responses. Storage is not encrypted at rest. The 90-day display window limits returned records; older entries are pruned when a day is saved, not by a background purge. Clear the journal to delete all its active entries and goal. Backups may retain copies. Account deletion removes its active journal.

Test coverage includes validation, account isolation, explicit saving, null handling, revision conflicts, clearing and API access. Cross-platform client and Docker restart checks exercise the persistent journal.

# SNAP.AI product direction

**One Intelligence. Endless Possibilities.** SNAP.AI is an intelligent everyday companion, not a catalog of unrelated tools. The intended seven pillars are SNAP AI, Vision, Health & Fitness, Social, Life, Intelligence and Automation.

## Current product slice
A single Home is the default in both Next.js and Android. Express an intent or use a shortcut. The local English rule-based router proposes a destination and, when applicable, an available vision engine or planning mode. It does not execute or transmit anything. Continue prefills the existing screen; sending an image, chat or AI plan still needs its own explicit consent, and execution still needs approval. Users can always choose a different capability. Engine flags indicate configuration only.

- **Ask AI**: persistent conversations, current-turn image input, analysis evidence, configured OpenAI provider.
- **Scan & Understand**: existing local OCR/classification, metadata, browser shape experiment and explicitly approved cloud vision.
- **My Day**: private tasks, notes, deadlines, priorities, overview counts and controlled tool plans.
- **My Progress**: user-chosen daily activity, learning, wellbeing and personal goals; seven-day check-ins and streaks, 20 goals per account, up to 90 stored dates per goal. Check-ins use UTC, are idempotent and may be undone for the current date. No clinical claims, calorie estimation or prescriptive recommendations. Delete a goal to remove its active records; backups may retain prior data.
- **Community**: opt-in profiles, text posts, likes and direct messages on the private server. Web polls while open; Android has manual refresh. Block, report and hide, delete own content, disable profile. Reports are stored for operator review, not a full moderation service.
- **Discover**: local curated recommendations and evidence.

The private overview aggregates account data without recording additional user behavior. Server logs contain fixed route groups and request metrics, not goal text. All progress writes are scoped to the authenticated account and persisted via the existing JSON/SQLite store. No external AI request is made for goal tracking or routing.

## Next milestones, in product order
1. **Core intelligence**: explicit multi-provider adapters and selection, unified result contracts, model availability, consent by provider, document understanding, grounded retrieval and evaluations. OpenAI, Gemini and Claude chat/vision adapters are implemented; planner remains OpenAI only. No automatic external fallback. Live provider calls require credentials.
2. **Personal ecosystem**: better profile preferences and learning flows, goal insights, evidence-based optional nutrition information with proper validation and safety review. No diagnosis or image-derived precise nutrition.
3. **Social ecosystem**: interest groups, opt-in challenges, achievements, moderation tools and consent-controlled sharing, before any public rollout.
4. **Business and automation**: usage accounting, private operator dashboard, subscription workflow, notifications and n8n asynchronous orchestration only when useful.
5. **Enterprise and global expansion**: TLS, encrypted storage and key management, normalized data models, access roles, backup/restore drills, security and accessibility review, deployment and load testing, iOS and localization. Demand determines scaling.

This is a private pilot. No public deployment, subscriptions, medical advice engine, public social network, enterprise security certification or global capacity is claimed. Do not expose it publicly. The design favors complete end-to-end user workflows and CI coverage over speculative empty scaffolds.

## Knowledge milestone
Private text library, exact lexical retrieval and reviewed excerpt synthesis connect learning and everyday information to the unified Home and Vision. PDF/DOCX ingestion, semantic retrieval and independent accuracy evaluation are future work.

## Learning milestone
BM25 search, local text extraction for PDF/DOCX, organization and private source-linked flashcards connect saved knowledge to active recall. Web and Android share persisted review state and progress. Native Android binary file selection, semantic embeddings and independently evaluated learning outcomes remain future work.

## Wellness milestone
A private self-reported activity, sleep and meal journal with an optional user-selected daily activity goal and factual weekly summaries is available in the web and Android clients. The journal is not included in automatic conversation context, social sharing or the home overview. Clinical interpretation, food-image nutrition estimation and wearable integrations are not implemented.

## Release readiness
See [launch requirements](launch-readiness.md). The initial release target is a trusted closed beta, with mandatory encrypted storage and disabled social/wellness APIs. Public launch remains gated on operational, legal, security and device verification.

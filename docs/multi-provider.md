# Multi-provider intelligence

Configure only the providers you wish to use, in backend environment variables (never commit API keys).

| Provider | API key | Chat model | Vision model |
| --- | --- | --- | --- |
| OpenAI | OPENAI_API_KEY | SNAP_CHAT_MODEL | SNAP_VISION_MODEL |
| Google Gemini | GEMINI_API_KEY | SNAP_GEMINI_CHAT_MODEL | SNAP_GEMINI_VISION_MODEL |
| Anthropic Claude | ANTHROPIC_API_KEY | SNAP_CLAUDE_CHAT_MODEL | SNAP_CLAUDE_VISION_MODEL |

Choose current compatible model IDs from each provider; chat may use the vision model if no chat model is configured. Model selection is server-side configuration, not a client-supplied URL or model ID. Health exposes configured capability flags, not credentials, and does not make paid provider calls.

Web and Android allow the user to choose a provider for each cloud chat turn or visual analysis. Switching provider resets consent. The selected provider receives the current input and, for chat, attached analysis evidence and up to 12 previous messages (including responses from other providers). The backend requires consent matching the selected provider for Gemini and Claude. Legacy clients default to OpenAI and retain their original consent contract. Requests never automatically fail over to another provider. Local OCR/classification and local tools never transmit to a provider. The cloud task planner remains OpenAI-only.

OpenAI requests set store:false; Gemini and Claude use their standard API request contracts. Provider retention, billing and privacy terms differ. No claim of zero provider retention is made. Image bytes are not stored in conversation history by SNAP.AI. New replies and visual evidence record provider provenance. All deployments remain private single-host pilots.

Tests mock all three provider HTTP contracts, including text/image payloads, consent, errors and no fallback. Live inference requires your own keys and compatible model configuration; not verified by CI.

API references:
- https://platform.openai.com/docs/api-reference/responses
- https://ai.google.dev/api/generate-content
- https://platform.claude.com/docs/en/api/messages

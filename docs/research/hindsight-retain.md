# Hindsight: writing (retain) - research notes (2026-12-14)

Sources (primary, repo at main; OpenAPI info.version 1.3.2):
- README: https://raw.githubusercontent.com/vectorize-io/hindsight/main/README.md
- OpenAPI: https://raw.githubusercontent.com/vectorize-io/hindsight/main/hindsight-docs/static/openapi.json (OAS)
- Docs source: https://raw.githubusercontent.com/vectorize-io/hindsight/main/hindsight-docs/docs/developer/{api/retain.mdx, api/memory-banks.mdx, configuration.mdx, extensions.md, installation.md}
- Docs site: https://hindsight.ai/oss (README); REST reference https://hindsight.ai/oss/api-reference (README link). Live site pages were not fetched (UNVERIFIED live rendering); repo docs are the source of the site.

## 1. Retain
- POST /v1/default/banks/{bank_id}/memories, operationId retain_memories, "Retain memories". Source: OAS paths.
- Request JSON: { "items": [MemoryItem...] (required), "async": bool (default false), "operation_id": uuid string|null (async idempotency), "document_tags": deprecated }. Source: OAS RetainRequest.
- MemoryItem: content (string, or list of text/image blocks; images need vision LLM), timestamp (ISO 8601 | omitted=now | "unset"), context (string), metadata (map string->string), document_id (string), entities ([{...}]), resolve_entities (bool), tags (string[]), observation_scopes, plus more (strategy etc.). Source: OAS MemoryItem. Example in OAS: {"items":[{"content":"Alice works at Google","context":"work","document_id":"conversation_123"}],"async":false}.
- Response 200: { success, bank_id, items_count, async, operation_id (only async), operation_ids, usage{input_tokens,output_tokens,total_tokens} (sync only) }. Source: OAS RetainResponse.
- Sync by default: "When async=false (default): Waits for processing to complete" (waits for LLM extraction, can be slow). async=true returns immediately after queuing; poll GET /v1/default/banks/{bank_id}/operations. Source: OAS description; api/retain.mdx.
- Async retry safety: same operation_id returns original operation; reusing id for different operation -> HTTP 409. Source: OAS RetainRequest.operation_id.
- Error codes documented in OAS: only 200 and 422 (validation). 422 also for image attachments with non-vision LLM (configuration.mdx LLM_VISION row). Other codes (400/409/5xx) UNVERIFIED beyond that.

## 2. Banks
- A bank is the container/key for all memories of one agent/user (all data keyed by bank_id). Source: api/memory-banks.mdx ("a bank's id is the key on all of its data").
- Implicit creation: "You don't need to pre-create a bank. Hindsight will automatically create it with default settings when you first use it." Only writes create; reads of a missing bank return 404. Source: https://raw.githubusercontent.com/vectorize-io/hindsight/main/hindsight-docs/docs/developer/api/memory-banks.mdx lines ~35-38.
- Explicit: PUT /v1/default/banks/{bank_id} ("Create or update memory bank"); config fields e.g. retain_mission, retain_extraction_mode (concise|verbose|custom|verbatim|chunks), retain_chunk_size. Source: OAS.
- Naming rules: bank_id is a plain string path param; no pattern/length rule found in OAS. UNVERIFIED (no documented constraint).

## 3. Upsert / idempotency
- Quote: "When you provide a document_id, Hindsight upserts the document: if a document with that ID already exists in the bank, it and all its associated memories are deleted before the new content is processed and inserted." Re-retaining REPLACES, no duplicates. Source: api/retain.mdx lines ~116-120.
- Quote: "If you omit document_id, Hindsight assigns a random UUID, so re-ingesting the same content will create duplicate memories." Same file.
- Default update mode is "replace"; an append mode exists (requires document_id). Source: api/retain.mdx ~136-143.
- Scope: document_id is per bank.

## 4. Auth
- Self-hosted: no key required by default; auth only if a TenantExtension is configured, e.g. HINDSIGHT_API_TENANT_EXTENSION=hindsight_api.extensions.builtin.tenant:ApiKeyTenantExtension + HINDSIGHT_API_TENANT_API_KEY=<secret>. Header: Authorization: Bearer <key> (OAS declares optional "authorization" header param on retain; mcp-server.md shows "Authorization: Bearer your-secret-key"). Sources: extensions.md lines 8-20; mcp-server.md ~35-71. That default is unauthenticated is inferred from docs/quickstart docker run having no key (UNVERIFIED explicitly stated).
- Cloud: https://api.hindsight.ai with API key; sign-up https://ui.hindsight.ai; "usage-based, free credits to start, no fixed monthly or per-seat fee"; pricing https://hindsight.ai/pricing (not fetched). Source: README.

## 5. Run locally
- Image images.hindsight.ai/hindsight:latest; ports 8888 (API), 9999 (UI); volume hindsight-data:/home/hindsight/.pg0 (embedded Postgres). Source: README.
  docker run -it --pull always --name hindsight --restart unless-stopped -p 8888:8888 -p 9999:9999 -e HINDSIGHT_API_LLM_API_KEY=$OPENAI_API_KEY -v hindsight-data:/home/hindsight/.pg0 images.hindsight.ai/hindsight:latest
- LLM: default provider is openai, so HINDSIGHT_API_LLM_API_KEY is needed for normal retain (fact extraction). Source: configuration.mdx line ~304; installation.md ~96-100.
- No-key options: HINDSIGHT_API_LLM_PROVIDER=ollama (also lmstudio, llamacpp, claude-code, cursor); or HINDSIGHT_API_LLM_PROVIDER=none = "chunk storage + semantic search only, no API key needed"; retain auto-uses chunks mode (no fact extraction), recall works, reflect returns 400, consolidation disabled. Source: configuration.mdx ~423-433, ~593-598. Extraction modes: chunks = "store chunks as-is with no LLM call" (api/memory-banks / retain.md ~299-300).
- Health: GET /health (alias of /health/ready; 503 if DB unreachable), /health/ready, /health/live (process only). Source: OAS paths.

## 6. Plain fetch from Node
- Plain HTTP+JSON works; no SDK-only features needed. Send Content-Type: application/json; add Authorization: Bearer <key> only if a tenant extension/cloud is used. SDKs (Python/TS/Go/CLI) are optional wrappers over the same REST API.
- Gotchas: sync retain blocks for the LLM extraction (use async:true + operation_id, or long timeouts); content is converted to extracted facts, not stored verbatim (except verbatim/chunks modes); metadata values must be strings; retain with non-vision LLM and image blocks -> 422.

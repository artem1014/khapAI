# Implementation Plan: Telegram Text Intake

**Branch**: `001-telegram-text-intake` | **Date**: 2026-05-12 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-telegram-text-intake/spec.md`

## Summary

This feature builds the foundational request/response loop for KhapAI on Telegram:
a user sends a text message, the assistant produces a conversational reply, the
reply is delivered back to the same Telegram chat. There is no business capability
in this feature (no reminders, notes, calendar, MCP automation) — those land as
later plugin-shaped features. What this feature delivers, beyond the user-visible
loop, is the entire architectural scaffolding mandated by the constitution: the
strict layer boundaries between Telegram channel, input normalization, assistant
core, AI service, plugin registry, storage, logging, and shared utilities. Future
features add plugins by registering them with the registry created here.

Technical approach (resolved in `research.md`): single-package Node.js 20 service
written in strict TypeScript, Telegraf for the Telegram channel, OpenAI SDK for
chat completions, Zod for boundary validation, Pino for structured logging,
better-sqlite3 for local user state, Vitest for tests. Telegram long-polling — no
inbound HTTP server in this feature; HTTP framework is intentionally deferred until
a future feature actually needs to receive webhooks. The plugin registry is wired
but registered with zero plugins; the n8n MCP client is interface-only (no live
connection). The assistant core calls OpenAI directly for plain chat completion;
when a business plugin lands, the same core swaps in tool-calling without changes
elsewhere.

## Technical Context

**Language/Version**: TypeScript 5.5+ on Node.js 20 LTS (strict mode, ESM)
**Primary Dependencies**: `telegraf` 4.x (Telegram channel), `openai` (chat
completions + future transcription), `zod` 3.x (boundary validation), `pino` 9.x
(structured logging with redaction), `better-sqlite3` 11.x (local persistence)
**Storage**: SQLite via `better-sqlite3` for the local MVP, with a repository
interface (`UsersRepository`) so the persistence backend can be swapped for
PostgreSQL in a later deployment feature without changing call sites
**Testing**: Vitest 1.x (unit, integration, contract); fetch/HTTP mocked via
Vitest's built-in `vi.mock` plus manual fetch stubs; no live Telegram/OpenAI
calls in CI
**Target Platform**: Linux/macOS host running Node.js 20+ (local development
machine for the MVP; container deployment is out of scope for this feature)
**Project Type**: Single-package Node.js service. No web frontend (Telegram is the
only user interface); no separate API server (Telegram long-polling is outbound-
initiated)
**Performance Goals**: P95 user-visible reply latency under 5 seconds for normal
operation (SC-001); P95 fast-fail reply under 5 seconds (SC-003, covers 4xx/5xx,
network unreachable, validation/empty/oversize, schema-parse failure);
slow-fail reply (upstream timeout) within `OPENAI_REQUEST_TIMEOUT_MS` + 5 s
processing budget — default 30 s (SC-003a); empty-input rejection under 1 second
(SC-006); CI test suite under 30 seconds
**Constraints**: Stateless across messages (no multi-turn memory in this feature);
single Node process; no inbound HTTP server; outbound network access required to
Telegram Bot API and OpenAI API; logs MUST NOT contain message bodies or secrets
(constitution principle VII)
**Scale/Scope**: Personal use initially (1–5 active users). Architecture MUST not
preclude scaling to 100s of users by simply adding processes behind a queue or
load balancer — i.e. no in-process per-user singletons that would break across
processes.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against `.specify/memory/constitution.md` v1.1.0 (all 7 principles).

### Initial Gate (before Phase 0)

| # | Principle | Status | Notes |
|---|---|--------|-------|
| I | Modular Plugin Architecture | PASS — scaffold only | No business plugin in this feature. `plugin.interface.ts` and `plugin.registry.ts` MUST be created so that future plugins register without core changes. Registry starts empty. |
| II | Strict Layer Boundaries | PASS | All required folders under `src/` will be created from day one (see Project Structure). Bootstrap files only wire dependencies; no business logic. Telegram code stays in `src/channels/telegram/`. OpenAI SDK access confined to `src/core/ai/`. MCP code confined to `src/core/mcp/` (interface only in this feature). |
| III | n8n MCP First, Webhooks As Fallback | PASS — deferred | No external automation is called in this feature. `McpClient` interface is defined; concrete `N8nMcpClient` is stubbed with a "not configured" runtime error so calling it accidentally fails loudly. Real MCP integration arrives in the first plugin feature. |
| IV | Type Safety & Schema Validation (NON-NEGOTIABLE) | PASS | Strict TypeScript. Zod schemas at all trust boundaries: env vars (`config.ts`), normalized input (`normalized-input.schema.ts`), OpenAI chat response (`chat-response.schema.ts`). Telegram updates handled via Telegraf's typed handlers; the message body itself is re-validated before normalization. No `any` in this feature. |
| V | Channel-Agnostic Input Normalization (Text & Voice) | PASS | The Telegram adapter produces `NormalizedUserInput` with `inputType: "text"`. Voice/image/sticker/file inputs are detected and answered with a short "only text supported" reply BEFORE entering the normalizer (out-of-scope short-circuit, US3). The normalizer and assistant core do not know about voice; that lives behind a feature flag (`enableVoiceTranscription: false` for now). |
| VI | Safe Execution & Explicit Confirmation | N/A | This feature performs no external action beyond replying in the originating Telegram chat. There are no destructive operations, no invitations, no sharing, nothing to confirm. |
| VII | Privacy & Logging Hygiene | PASS | Pino configured with `redact` paths for known secret fields. Message bodies and reply bodies are not logged in production (`LOG_BODIES=false` default); a sanitized summary (length, detected language, status) is logged instead. Required env vars validated at startup; missing values cause `process.exit(1)` with a clear operator message. |

**Result**: All gates pass. No principle violation; Complexity Tracking remains
empty.

### Post-Design Gate (after Phase 1)

Re-evaluated after `data-model.md`, `contracts/`, and `quickstart.md` were
written. No design decision introduced a constitution violation; results are
identical to the initial gate. See `research.md` for the decision audit trail.

## Project Structure

### Documentation (this feature)

```text
specs/001-telegram-text-intake/
├── plan.md              # This file
├── research.md          # Phase 0 output: decisions on libraries and patterns
├── data-model.md        # Phase 1 output: entities and relations
├── quickstart.md        # Phase 1 output: how to run and smoke-test locally
├── contracts/           # Phase 1 output: typed boundary contracts
│   ├── normalized-input.contract.md
│   ├── assistant-core.contract.md
│   └── plugin.contract.md
├── checklists/
│   └── requirements.md  # Spec quality checklist (created by /speckit-specify)
└── tasks.md             # Phase 2 output (NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
khapAI/
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── vitest.config.ts
├── eslint.config.js
├── .prettierrc
├── .env.example
├── README.md
│
├── src/
│   ├── app/
│   │   ├── server.ts                  # entrypoint: starts long-polling loop
│   │   ├── bootstrap.ts               # composition root: wires all modules
│   │   └── config.ts                  # env var loading + Zod validation, fail-fast
│   │
│   ├── channels/
│   │   └── telegram/
│   │       ├── telegram.bot.ts        # Telegraf bot instance + middleware
│   │       ├── telegram.adapter.ts    # update -> NormalizedUserInput
│   │       ├── telegram.types.ts
│   │       └── reply-sender.ts        # sends text replies, handles size limits
│   │
│   ├── core/
│   │   ├── assistant/
│   │   │   ├── assistant.service.ts   # handleInput(input) -> AssistantReplyResult
│   │   │   ├── assistant.types.ts
│   │   │   └── system-prompt.ts       # base system prompt, language hint slot
│   │   │
│   │   ├── ai/
│   │   │   ├── openai.client.ts       # OpenAI SDK wrapper, model from config
│   │   │   ├── openai.service.ts      # chat(messages) -> validated reply text
│   │   │   ├── chat-response.schema.ts
│   │   │   └── language-detect.ts     # cheap RU/EN heuristic, used as hint only
│   │   │
│   │   ├── input/
│   │   │   ├── input-normalizer.ts    # text path implemented; voice path stub
│   │   │   ├── input.types.ts
│   │   │   └── normalized-input.schema.ts
│   │   │
│   │   ├── plugins/
│   │   │   ├── plugin.interface.ts    # AssistantPlugin<TInput, TResult>
│   │   │   ├── plugin.registry.ts     # register / lookup, empty in this feature
│   │   │   └── plugin-runner.ts       # validate input + execute, unused yet
│   │   │
│   │   ├── mcp/
│   │   │   ├── mcp-client.interface.ts
│   │   │   └── n8n-mcp.client.ts      # stub: throws "MCP client not configured"
│   │   │
│   │   ├── storage/
│   │   │   ├── database.ts            # better-sqlite3 connection + migrations
│   │   │   ├── migrations/
│   │   │   │   └── 001_users.sql
│   │   │   └── repositories/
│   │   │       └── users.repository.ts
│   │   │
│   │   └── logging/
│   │       └── logger.ts              # Pino with redaction
│   │
│   └── shared/
│       ├── errors/
│       │   ├── app-error.ts           # AppError class
│       │   └── error-codes.ts         # AppErrorCode union (from constitution)
│       ├── validation/
│       │   └── common-schemas.ts
│       └── types/
│           ├── result.ts              # Result<T, E> helper
│           └── user.ts
│
└── tests/
    ├── unit/
    │   ├── config.test.ts                       # env validation: missing/invalid
    │   ├── input-normalizer.test.ts             # text path, edge cases
    │   ├── language-detect.test.ts              # RU/EN heuristic
    │   ├── plugin-registry.test.ts              # register, lookup, empty path
    │   ├── error-codes.test.ts                  # AppError taxonomy
    │   └── users-repository.test.ts             # SQLite repo against tmp file
    ├── integration/
    │   ├── telegram-flow.test.ts                # mocked Telegraf + mocked OpenAI
    │   ├── openai-service.test.ts               # mocked HTTP, schema validation
    │   └── unavailable-openai.test.ts           # US2 path: friendly fallback
    └── contract/
        ├── normalized-input.contract.test.ts    # schema accepts/rejects examples
        └── assistant-core.contract.test.ts      # handleInput signature contract
```

**Structure Decision**: Single-package Node.js service (Option 1). Telegram is
the only user-facing channel; no separate frontend exists. There is no inbound
HTTP API in this feature (Telegram long-polling is outbound-initiated), so an
HTTP framework is intentionally not introduced — the constitution says to add
Fastify/Hono only when a feature actually needs to receive HTTP. Future features
that add inbound endpoints (e.g. n8n MCP HTTP transport) will add `src/app/http/`
without disturbing this layout. All folders under `src/` exist from day one so
later plugin features can drop into `src/plugins/<name>/` with zero scaffolding.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

(empty — no principle violations were introduced; no deviation from the
constitution's recommended layout, no extra dependencies beyond what each
principle directly requires)

<!--
SYNC IMPACT REPORT
==================
Version change: (template, unratified) -> 1.0.0
Bump rationale: Initial ratification. The previous file contained only unresolved
template placeholders; this is the first concrete adoption of project principles,
hence MAJOR per semantic versioning policy defined in Governance.

Modified principles: N/A (initial ratification)

Added sections:
  - Core Principles (7 principles, see list below)
  - Technology Stack & Constraints
  - Development Workflow & Quality Gates
  - Governance

Removed sections: none

Principles ratified:
  I.   Modular Plugin Architecture (NON-NEGOTIABLE)
  II.  Strict Layer Boundaries
  III. n8n MCP First, Webhooks As Fallback
  IV.  Type Safety & Schema Validation (NON-NEGOTIABLE)
  V.   Channel-Agnostic Input Normalization (Text & Voice)
  VI.  Safe Execution & Explicit Confirmation
  VII. Privacy & Logging Hygiene

Templates requiring updates:
  - .specify/templates/plan-template.md         OK  (Constitution Check gate references this file generically; gates aligned)
  - .specify/templates/spec-template.md         OK  (no constitution-specific block; product-level requirements unchanged)
  - .specify/templates/tasks-template.md        OK  (no constitution-specific block; task taxonomy compatible)
  - .specify/templates/checklist-template.md    OK  (no constitution-specific block; generic)

Runtime guidance docs referenced (kept in sync):
  - /CONSTITUTION.md  (extended product/architecture rationale, source narrative)
  - /AGENTS.md        (operational coding rules for AI agents)

Follow-up TODOs: none
-->

# KhapAI Constitution

## Core Principles

### I. Modular Plugin Architecture (NON-NEGOTIABLE)

Every assistant capability MUST be delivered as an independent plugin module exposing a
typed contract: unique name, description, OpenAI tool name, Zod input schema, confirmation
policy, and an execution handler. Plugins MUST live under `src/plugins/<name>/` with an
isolated service layer and provider adapters; they MUST NOT import each other directly.
Inter-plugin orchestration is only allowed through the plugin registry.

**Rationale**: KhapAI is a personal assistant platform, not a Telegram script. New
capabilities (reminders, notes, calendar, contacts, email, finance, travel, expenses,
documents, ...) must plug in without rewriting Telegram, OpenAI, MCP, or assistant-core
code. Cross-plugin imports collapse this boundary and were explicitly forbidden by the
project's coding rules.

### II. Strict Layer Boundaries

The system MUST preserve the canonical request flow:

```text
Telegram -> Telegram adapter -> Input normalization -> (Voice transcription) ->
Assistant Core -> OpenAI intent/tool selection -> Plugin registry -> Plugin handler ->
Provider adapter -> n8n MCP tool (or fallback webhook / external API) ->
Normalized result -> Telegram response
```

Telegram-specific code MUST stay in `src/channels/telegram/`. OpenAI SDK access MUST be
confined to `src/core/ai/`. n8n MCP access MUST be confined to `src/core/mcp/` and the
per-plugin MCP adapters. Bootstrap files (`server.ts`, `bootstrap.ts`, `index.ts`,
`main.ts`) MAY wire dependencies but MUST NOT contain business logic.

**Rationale**: Each layer has a single reason to change. Mixing Telegram parsing with
OpenAI calls, or letting plugins call raw HTTP, makes the system fragile and untestable
without mocking the world.

### III. n8n MCP First, Webhooks As Fallback

External automation and provider integrations MUST be reached through n8n exposed as MCP
tools, wrapped in typed per-plugin adapters (e.g. `N8nMcpRemindersAdapter`). MCP tool
names MUST be stable, explicit, and namespaced (e.g. `khapai_reminders_google_tasks_create`).
Direct n8n webhooks are permitted ONLY when MCP is unavailable, a workflow cannot be
exposed via MCP, latency requires it, or there is a documented technical reason; webhook
adapters MUST still validate request/response with Zod and enforce timeouts. Only
workflows explicitly intended for KhapAI MAY be exposed to it.

**Rationale**: MCP gives KhapAI a uniform, discoverable, typed surface to its automation
substrate. Hardcoded webhook URLs spread provider knowledge across the codebase and make
provider swaps expensive.

### IV. Type Safety & Schema Validation (NON-NEGOTIABLE)

TypeScript MUST be configured in strict mode. `any` is forbidden except in isolated,
justified, and commented locations. All data crossing a trust boundary — OpenAI tool
arguments, OpenAI transcription results, MCP tool responses, webhook responses, provider
API responses, Telegram payloads (where parsed), and environment variables — MUST be
typed `unknown` until validated by a Zod schema. Domain types MUST be kept separate from
provider response types; provider shapes MUST be mapped into internal models before
leaving the adapter.

**Rationale**: Untrusted data executed as-is is the single largest source of silent
failures and security regressions in LLM-driven systems. Static types without runtime
validation are insufficient because external systems do not respect our type definitions.

### V. Channel-Agnostic Input Normalization (Text & Voice)

Telegram MUST support both text and voice messages on equal footing. Voice handling
flow: Telegram voice adapter downloads audio -> transcription service (OpenAI) -> the
resulting text is wrapped in `NormalizedUserInput` with `inputType: "voice"`. The
Assistant Core MUST receive the same normalized shape regardless of origin and MUST NOT
branch on input modality for business logic. Raw audio files MUST NOT be persisted by
default; temporary files MUST be deleted after transcription. Transcription failures
MUST yield a short user-facing prompt to retry or switch to text.

**Rationale**: Treating voice as a first-class input keeps the assistant useful in
mobile/hands-busy contexts. Normalizing it early prevents modality leakage into intent
parsing, plugin code, and provider adapters.

### VI. Safe Execution & Explicit Confirmation

The assistant MUST request user confirmation before any action that is destructive,
externally visible, or hard to reverse: sending calendar invites with attendees,
deleting reminders/notes/events, batch updates, sending emails or messages, sharing data
with another person, and financial/legal/irreversible operations. Creating a private
reminder, private note, or private calendar block without attendees MAY execute directly
when all required fields are unambiguous. When required fields are missing or dates are
ambiguous, the assistant MUST ask one short clarifying question rather than guess.

**Rationale**: An assistant that silently invites people, deletes data, or sends
messages erodes user trust irrecoverably. Friction on risky paths is intentional.

### VII. Privacy & Logging Hygiene

Secrets (Telegram bot token, OpenAI API key, MCP access tokens, webhook secrets, OAuth
tokens, provider credentials, database URLs) MUST come from environment variables and
MUST be validated on startup; missing required env vars MUST fail-fast. Logs MUST NEVER
contain secrets, raw audio, OAuth tokens, full private notes, or full voice
transcriptions in production. Allowed log fields: plugin name, action type, internal
user ID (or hash), input type (text|voice), execution status, provider name, MCP tool
name, error code, and sanitized message summaries. User-facing error messages MUST be
short, clear, and free of raw provider stack traces.

**Rationale**: A personal assistant handles intimate user data (calendars, finances,
contacts, voice). Privacy-by-default and disciplined logging are baseline requirements,
not optional polish.

## Technology Stack & Constraints

The committed stack is **TypeScript on Node.js**, managed with **pnpm**. New work MUST
use these defaults unless an explicit, documented exception applies:

- HTTP server: **Fastify** (classic backend) or **Hono** (serverless/edge candidates)
- Telegram: **Telegraf** or **grammY**
- AI: **OpenAI SDK** for chat, tool-calling, and audio transcription, accessed only
  through `src/core/ai/`
- Validation: **Zod** for every external boundary
- Automation: **n8n** via **MCP** (preferred) or fallback webhooks behind typed adapters
- Storage: **SQLite** for local MVP; repository interfaces MUST be designed to migrate
  to **PostgreSQL** without leaking SQLite-specific assumptions
- Testing: **Vitest**, plus fetch/HTTP mocks (e.g. MSW) for provider calls

Default timezone is `Europe/Belgrade` and MUST be configurable per user. Normalized
dates MUST be stored in ISO-8601; original human phrasing MAY be retained for debugging.
Heavy dependencies or large frameworks MUST NOT be added without a written justification
in the relevant plan or PR.

Required environment variables (at minimum):
`NODE_ENV`, `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `OPENAI_API_KEY`,
`N8N_MCP_SERVER_URL`, `N8N_MCP_ACCESS_TOKEN`, `N8N_BASE_URL`, `N8N_WEBHOOK_SECRET`,
`DEFAULT_TIMEZONE`.

## Development Workflow & Quality Gates

A feature is considered Done only when ALL of the following hold:

- Implemented as a plugin and/or provider adapter where applicable
- Inputs validated with Zod; domain types separate from provider response shapes
- Errors normalized via the application error taxonomy (e.g. `VALIDATION_ERROR`,
  `PROVIDER_UNAVAILABLE`, `N8N_MCP_TOOL_FAILED`, `OPENAI_TRANSCRIPTION_ERROR`,
  `USER_CONFIRMATION_REQUIRED`)
- User-facing messages are short and free of raw provider errors
- No secrets, raw audio, or unredacted personal data in logs
- Tests added for: input normalization, plugin input validation, confirmation policy,
  MCP/webhook adapter contracts, date parsing, error normalization — and a voice-path
  test where the feature is reachable via voice
- `pnpm typecheck` and `pnpm lint` pass; `pnpm test` passes for affected suites
- Provider-specific logic isolated behind adapters; n8n MCP tool names typed as constants
- Fallback webhook usage (if any) documented in the plugin's docs
- Documentation updated when architecture changes (new plugin, new provider, new MCP
  tool, new voice handling)

Manual Telegram testing alone is not acceptable as the sole verification.

MVP implementation order: (1) Telegram text I/O, (2) Telegram voice ingest, (3) OpenAI
transcription pipeline, (4) input normalization, (5) OpenAI intent/tool selection,
(6) plugin registry, (7) n8n MCP client, (8) reminders plugin via MCP, (9) notes plugin
via MCP, (10) calendar plugin via MCP, (11) webhook fallbacks only if needed,
(12) persistence, (13) tests for plugin + voice flows.

## Governance

This constitution is the **highest-authority document** for KhapAI engineering decisions
and overrides individual implementation prompts, ad-hoc instructions, and tooling
defaults. When a request conflicts with this constitution, the conflict MUST be
surfaced and resolved before implementation; exceptions are permitted only when
(a) the reason is documented, (b) the tradeoff is explicit, and (c) no architectural
boundary is silently broken.

**Amendment procedure**: Changes are proposed by editing `.specify/memory/constitution.md`
through the `/speckit-constitution` workflow. Each amendment MUST update the Sync Impact
Report (HTML comment at the top of this file), bump the version per the policy below,
update `Last Amended`, and propagate consequences into dependent templates
(`.specify/templates/*.md`) and runtime guidance docs (`CONSTITUTION.md`, `AGENTS.md`).

**Versioning policy** (semantic):

- **MAJOR**: Backward-incompatible governance or principle removal/redefinition
- **MINOR**: New principle or section added, or materially expanded guidance
- **PATCH**: Clarifications, wording, typo fixes, non-semantic refinements

**Compliance review**: Every plan generated via `/speckit-plan` MUST pass the
Constitution Check gate against the principles above. Reviewers MUST verify principle
compliance during PR review; complexity that violates a principle MUST be justified in
the plan's Complexity Tracking table or rejected.

**Runtime guidance**: `/CONSTITUTION.md` provides the long-form product/architecture
narrative and `/AGENTS.md` provides operational coding rules for AI agents. Both MUST
remain consistent with this file; on conflict, this file wins and the others MUST be
reconciled.

**Version**: 1.0.0 | **Ratified**: 2026-05-12 | **Last Amended**: 2026-05-12

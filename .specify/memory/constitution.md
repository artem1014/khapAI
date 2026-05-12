<!--
SYNC IMPACT REPORT
==================
Version change: 1.0.0 -> 1.1.0
Bump rationale: MINOR per versioning policy ("materially expanded guidance").
Removed all cross-file references; pulled the previously deferred substance
(folder layout, plugin contract interface, error taxonomy, confirmation policy
specifics, logging rules, MCP tool naming convention) directly into the
constitution so it stands alone as the single authoritative document.

Modified principles: all 7 retained verbatim in intent; wording tightened where
necessary, no removals, no redefinitions.

Added subsections (within existing free sections):
  - Technology Stack & Architecture
      * Architecture Layout (folder structure)
      * Plugin Contract (interface + required plugin inputs)
      * MCP Tool Naming Convention
      * Error Taxonomy
  - Development Workflow & Quality Gates
      * Confirmation Policy (concrete action lists)
      * Logging Boundaries (deny / allow)

Removed sections: "Runtime guidance" paragraph from Governance (constitution is
now self-contained). "Runtime guidance docs referenced" line removed from the
SIR header above.

Templates requiring updates:
  - .specify/templates/plan-template.md         OK  (generic Constitution Check gate still applies)
  - .specify/templates/spec-template.md         OK  (no constitution-specific block)
  - .specify/templates/tasks-template.md        OK  (no constitution-specific block)
  - .specify/templates/checklist-template.md    OK  (no constitution-specific block)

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
code. Cross-plugin imports collapse this boundary.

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
names MUST be stable, explicit, and namespaced. Direct n8n webhooks are permitted ONLY
when MCP is unavailable, a workflow cannot be exposed via MCP, latency requires it, or
there is a documented technical reason; webhook adapters MUST still validate
request/response with Zod and enforce timeouts. Only workflows explicitly intended for
KhapAI MAY be exposed to it.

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

The normalized input shape is:

```ts
type NormalizedUserInput = {
  userId: string;
  channel: "telegram";
  inputType: "text" | "voice";
  text: string;
  originalText?: string;
  transcription?: {
    provider: "openai";
    confidence?: number;
    language?: string;
  };
  metadata?: Record<string, unknown>;
};
```

**Rationale**: Treating voice as a first-class input keeps the assistant useful in
mobile/hands-busy contexts. Normalizing it early prevents modality leakage into intent
parsing, plugin code, and provider adapters.

### VI. Safe Execution & Explicit Confirmation

The assistant MUST request user confirmation before any action that is destructive,
externally visible, or hard to reverse. Creating a private reminder, private note, or
private calendar block without attendees MAY execute directly when all required fields
are unambiguous. When required fields are missing or dates are ambiguous, the assistant
MUST ask one short clarifying question rather than guess.

**Rationale**: An assistant that silently invites people, deletes data, or sends
messages erodes user trust irrecoverably. Friction on risky paths is intentional.

### VII. Privacy & Logging Hygiene

Secrets (Telegram bot token, OpenAI API key, MCP access tokens, webhook secrets, OAuth
tokens, provider credentials, database URLs) MUST come from environment variables and
MUST be validated on startup; missing required env vars MUST fail-fast. Logs MUST NEVER
contain secrets, raw audio, OAuth tokens, full private notes, or full voice
transcriptions in production. User-facing error messages MUST be short, clear, and free
of raw provider stack traces.

**Rationale**: A personal assistant handles intimate user data (calendars, finances,
contacts, voice). Privacy-by-default and disciplined logging are baseline requirements,
not optional polish.

## Technology Stack & Architecture

### Committed Stack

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

### Required Environment Variables

The app MUST validate these on startup and fail-fast if any required value is missing:

```env
NODE_ENV=development
DATABASE_URL=
TELEGRAM_BOT_TOKEN=
OPENAI_API_KEY=
N8N_MCP_SERVER_URL=
N8N_MCP_ACCESS_TOKEN=
N8N_BASE_URL=
N8N_WEBHOOK_SECRET=
DEFAULT_TIMEZONE=Europe/Belgrade
```

### Architecture Layout

The repository MUST follow this layout. Subfolders MAY be added; the established
boundaries MUST NOT be collapsed.

```text
src/
  app/
    server.ts
    config.ts
    bootstrap.ts

  core/
    assistant/        - assistant.service.ts, assistant.types.ts, conversation-context.ts
    ai/               - openai.client.ts, openai.service.ts, tool-definitions.ts,
                        structured-output.ts, transcription.service.ts
    input/            - input-normalizer.ts, input.types.ts
    plugins/          - plugin.interface.ts, plugin.registry.ts, plugin-runner.ts
    mcp/              - mcp-client.interface.ts, n8n-mcp.client.ts, n8n-mcp.schema.ts,
                        n8n-tool-registry.ts
    auth/             - user-auth.service.ts, provider-token.store.ts
    storage/          - database.ts, repositories/
    logging/          - logger.ts

  channels/
    telegram/         - telegram.bot.ts, telegram.adapter.ts, telegram.types.ts,
                        telegram-voice.service.ts

  plugins/
    reminders/        - reminders.plugin.ts, reminders.schema.ts, reminders.service.ts,
                        providers/(reminders-provider.interface.ts,
                        n8n-mcp-reminders.adapter.ts, n8n-webhook-reminders.adapter.ts)
    notes/            - notes.plugin.ts, notes.schema.ts, notes.service.ts,
                        providers/(notes-provider.interface.ts,
                        n8n-mcp-notes.adapter.ts, n8n-webhook-notes.adapter.ts)
    calendar/         - calendar.plugin.ts, calendar.schema.ts, calendar.service.ts,
                        providers/(calendar-provider.interface.ts,
                        n8n-mcp-calendar.adapter.ts, n8n-webhook-calendar.adapter.ts)

  shared/
    errors/           - app-error.ts, error-codes.ts
    validation/       - common-schemas.ts
    utils/            - dates.ts, text.ts, audio.ts
    types/            - result.ts, user.ts
```

### Plugin Contract

Every plugin MUST implement the following interface and live under
`src/plugins/<name>/`:

```ts
export interface AssistantPlugin<TInput, TResult> {
  name: string;
  description: string;
  toolName: string;
  inputSchema: z.ZodSchema<TInput>;
  requiresConfirmation(input: TInput): boolean;
  execute(input: TInput, context: PluginExecutionContext): Promise<TResult>;
}
```

Initial plugins MUST accept inputs that include at least these fields:

```ts
type CreateReminderInput = {
  title: string;
  description?: string;
  dueAt?: string;
  timezone: string;
  priority?: "low" | "normal" | "high";
  sourceMessage?: string;
  sourceInputType?: "text" | "voice";
};

type CreateNoteInput = {
  title?: string;
  body: string;
  tags?: string[];
  folder?: string;
  sourceMessage?: string;
  sourceInputType?: "text" | "voice";
};

type CreateCalendarEventInput = {
  title: string;
  startAt: string;
  endAt?: string;
  durationMinutes?: number;
  timezone: string;
  attendees?: string[];
  location?: string;
  description?: string;
  createMeetLink?: boolean;
  sourceMessage?: string;
  sourceInputType?: "text" | "voice";
};
```

Plugin services MUST call provider interfaces, NOT raw HTTP or MCP clients:

```ts
await reminderProvider.createReminder(input);   // correct
await mcpClient.callTool("khapai_reminders_google_tasks_create", input);  // forbidden in plugin/core
```

### MCP Tool Naming Convention

n8n workflows exposed to KhapAI through MCP MUST use a stable, namespaced naming scheme:

```text
khapai_<plugin>_<provider>_<operation>
```

Examples:

```text
khapai_reminders_google_tasks_create
khapai_notes_notion_create
khapai_calendar_google_create_event
```

The MCP client MUST treat these names as constants exported by the matching plugin's
adapter module. Tool names MUST NOT be constructed by string interpolation at call sites.

### Error Taxonomy

All errors MUST be normalized to a closed application-error union before reaching the
Telegram adapter. Raw provider stack traces MUST NOT be surfaced to the user.

```ts
type AppErrorCode =
  | "VALIDATION_ERROR"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_AUTH_REQUIRED"
  | "N8N_MCP_UNAVAILABLE"
  | "N8N_MCP_TOOL_NOT_FOUND"
  | "N8N_MCP_TOOL_FAILED"
  | "N8N_WEBHOOK_FAILED"
  | "OPENAI_PARSE_ERROR"
  | "OPENAI_TRANSCRIPTION_ERROR"
  | "TELEGRAM_AUDIO_DOWNLOAD_FAILED"
  | "USER_CONFIRMATION_REQUIRED"
  | "UNKNOWN_ERROR";
```

User-facing messages MUST be short and clear, e.g.:

```text
Не получилось создать напоминание: сервис задач сейчас недоступен.
Не смог разобрать голосовое. Можешь повторить или написать текстом?
```

## Development Workflow & Quality Gates

### Definition of Done

A feature is considered Done only when ALL of the following hold:

- Implemented as a plugin and/or provider adapter where applicable
- Inputs validated with Zod; domain types separate from provider response shapes
- Errors normalized via the `AppErrorCode` taxonomy above
- User-facing messages are short and free of raw provider errors
- No secrets, raw audio, or unredacted personal data in logs (see Logging Boundaries)
- Tests added for: input normalization, plugin input validation, confirmation policy,
  MCP/webhook adapter contracts, date parsing, error normalization — and a voice-path
  test where the feature is reachable via voice
- `pnpm typecheck` and `pnpm lint` pass; `pnpm test` passes for affected suites
- Provider-specific logic isolated behind adapters; n8n MCP tool names typed as constants
- Fallback webhook usage (if any) documented in the plugin's docs
- Documentation updated when architecture changes (new plugin, new provider, new MCP
  tool, new voice handling)

Manual Telegram testing alone is not acceptable as the sole verification.

### MVP Implementation Order

The first release MUST be built in this order; earlier steps MUST be functional before
later steps begin:

1. Telegram text I/O round-trip
2. Telegram voice message ingest
3. OpenAI transcription pipeline
4. Input normalization (`NormalizedUserInput`)
5. OpenAI intent/tool selection with Zod-validated tool arguments
6. Plugin registry + plugin runner
7. n8n MCP client
8. Reminders plugin via MCP (`khapai_reminders_*`)
9. Notes plugin via MCP (`khapai_notes_*`)
10. Calendar plugin via MCP (`khapai_calendar_*`)
11. Webhook fallbacks only if needed
12. Persistence (SQLite with PostgreSQL-ready repositories)
13. Tests covering plugin flow and voice input flow

### Confirmation Policy

Actions that MUST be confirmed by the user before execution:

- Sending calendar invites (any event with attendees)
- Deleting reminders, notes, events, or any user-visible data
- Updates affecting many records in one operation
- Sending emails or messages on the user's behalf
- Sharing data with another person or external system
- Financial, legal, or otherwise irreversible operations
- Calls to external APIs when extracted parameters are unclear

Actions that MAY execute directly when intent is unambiguous:

- Creating a private reminder
- Creating a private note
- Creating a private calendar block without attendees

When required fields are missing or ambiguous, the assistant MUST ask one short
clarifying question rather than guess silently.

### Logging Boundaries

Logs MUST NOT contain:

- OpenAI API key, Telegram bot token, OAuth tokens, MCP access tokens, webhook secrets
- Database URLs containing credentials
- Raw audio files or binary blobs
- Full voice transcriptions in production (unless explicitly enabled by config)
- Full private notes, calendar bodies, or other sensitive personal content
- Any provider access token or refresh token

Logs MAY contain:

- Plugin name and action type
- Internal user ID or stable hash of user ID
- Input type (`text` | `voice`)
- Execution status (`success` | `failed` | `needs_confirmation` | `needs_clarification`)
- Provider name
- MCP tool name (from the constant export)
- Application error code (from `AppErrorCode`)
- Sanitized input summary (length, language hint, top-level intent — never the body)

## Governance

This constitution is the **single highest-authority document** for KhapAI engineering
decisions. It overrides individual implementation prompts, ad-hoc instructions, and
tooling defaults. When a request conflicts with this constitution, the conflict MUST
be surfaced and resolved before implementation; exceptions are permitted only when
(a) the reason is documented, (b) the tradeoff is explicit, and (c) no architectural
boundary is silently broken.

**Amendment procedure**: Changes are proposed by editing `.specify/memory/constitution.md`
through the `/speckit-constitution` workflow. Each amendment MUST update the Sync Impact
Report (HTML comment at the top of this file), bump the version per the policy below,
update `Last Amended`, and propagate consequences into dependent templates under
`.specify/templates/`.

**Versioning policy** (semantic):

- **MAJOR**: Backward-incompatible governance or principle removal/redefinition
- **MINOR**: New principle or section added, or materially expanded guidance
- **PATCH**: Clarifications, wording, typo fixes, non-semantic refinements

**Compliance review**: Every plan generated via `/speckit-plan` MUST pass the
Constitution Check gate against the principles above. Reviewers MUST verify principle
compliance during PR review; complexity that violates a principle MUST be justified in
the plan's Complexity Tracking table or rejected.

**Version**: 1.1.0 | **Ratified**: 2026-05-12 | **Last Amended**: 2026-05-12

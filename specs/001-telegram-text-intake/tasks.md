---
description: "Task list for feature 001-telegram-text-intake"
---

# Tasks: Telegram Text Intake

**Input**: Design documents from `/specs/001-telegram-text-intake/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Test tasks are included because (a) the constitution's Definition of
Done requires tests for input normalization, plugin registry/runner, schemas,
date parsing, confirmation policy, error normalization, and voice-path
reachability where applicable, and (b) `plan.md` and `quickstart.md` enumerate
specific test files.

**Organization**: Tasks are grouped by user story to enable independent
implementation and testing of each story. Setup and Foundational phases are
shared across stories; Polish is cross-cutting.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no incomplete dependencies)
- **[Story]**: Maps task to user story (`[US1]`, `[US2]`, `[US3]`); omitted for
  Setup, Foundational, and Polish phases
- Exact file paths are included in every task description

## Path Conventions

- Single-package Node service at repository root, per `plan.md` Project
  Structure
- Source code under `src/`; tests under `tests/`
- Feature-spec artifacts under `specs/001-telegram-text-intake/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Bring the empty repository to a state where dependencies install,
the type checker runs, the test runner runs, and the directory skeleton matches
`plan.md`.

- [X] T001 Initialise pnpm + Node 20 project at repository root: create
  `package.json` (name `khapai`, `"type": "module"`, `engines.node >=20`),
  `.nvmrc` containing `20`, scripts `dev` (tsx watch src/app/server.ts),
  `build` (tsup), `start` (node dist/server.js), `lint`, `typecheck`, `test`,
  `test:coverage`. Declare runtime deps from `research.md`: `telegraf`,
  `openai`, `zod`, `pino`, `better-sqlite3`. Declare devDeps: `typescript@^5.5`,
  `tsx`, `tsup`, `vitest`, `@vitest/coverage-v8`, `pino-pretty`, `eslint@^9`,
  `@typescript-eslint/parser`, `@typescript-eslint/eslint-plugin`,
  `eslint-config-prettier`, `prettier`, `@types/node`, `@types/better-sqlite3`.
- [X] T002 [P] Create strict-mode `tsconfig.json` at repository root: target
  `ES2022`, module `NodeNext`, `moduleResolution NodeNext`, `strict: true`,
  `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`,
  `verbatimModuleSyntax: true`, `rootDir: src`, `outDir: dist`,
  `types: ["node"]`.
- [X] T003 [P] Create `vitest.config.ts` at repository root: environment
  `node`, `include: ["tests/**/*.test.ts"]`, coverage provider `v8`, no
  globals.
- [X] T004 [P] Create ESLint flat config at `eslint.config.js`:
  `typescript-eslint` recommended + strict + stylistic configs;
  `eslint-config-prettier` mute; ignore `dist/`, `node_modules/`, `coverage/`.
- [X] T005 [P] Create `.prettierrc` at repository root: `printWidth: 100`,
  `semi: true`, `singleQuote: false`, `trailingComma: "all"`.
- [X] T006 [P] Create `.env.example` at repository root with required +
  optional vars per `specs/001-telegram-text-intake/quickstart.md`
  ("One-time setup" section), with placeholder values and inline comments
  marking optional ones.
- [X] T007 [P] Create the `src/` and `tests/` directory skeleton matching
  `plan.md` Project Structure: empty subdirectories with `.gitkeep`
  placeholders so the layout is committed before any code exists
  (`src/app/`, `src/channels/telegram/`, `src/core/{assistant,ai,input,plugins,mcp,storage/{migrations,repositories},logging}/`,
  `src/shared/{errors,validation,types}/`, `tests/{unit,integration,contract}/`).
- [X] T008 Run `pnpm install` (depends on T001) to materialise `node_modules`
  and create `pnpm-lock.yaml`; commit lock file.

**Checkpoint**: `pnpm typecheck` succeeds on an empty `src/`; `pnpm test`
exits zero (no tests yet); `pnpm lint` exits zero.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build every layer the assistant core and the Telegram adapter
will compose at runtime — error taxonomy, logger, config validation, storage,
input schema, plugin scaffolding, MCP stub, OpenAI service, language hint,
user-facing message catalogue. None of these belong to a specific user story;
all are blocked-by for every story.

**CRITICAL**: No user story work can begin until this phase is complete.

### Shared types and errors

- [X] T009 [P] Implement `src/shared/errors/error-codes.ts`: export the
  `AppErrorCode` string union exactly as defined in
  `.specify/memory/constitution.md` ("Error Taxonomy"). No extras, no
  shortcuts.
- [X] T010 [P] Implement `src/shared/errors/app-error.ts`: class `AppError
  extends Error` with `readonly errorCode: AppErrorCode`,
  `readonly userMessage: string`, and optional `cause: unknown`.
- [X] T011 [P] Implement `src/shared/types/result.ts`: tagged
  `Result<T, E>` union (`{ kind: "ok"; value: T }` |
  `{ kind: "err"; error: E }`) with `ok()` / `err()` helpers.
- [X] T012 [P] Implement `src/shared/types/user.ts`: domain `User` type
  exactly per `data-model.md` `User` entity (id, telegramUserId,
  firstSeenAt, lastSeenAt, timezone, languageHint).
- [X] T013 [P] Implement `src/shared/validation/common-schemas.ts`: Zod
  schemas `UuidSchema` (uuid v4), `IsoDateSchema` (ISO-8601 string),
  `TimezoneSchema` (string with default `"Europe/Belgrade"`),
  `LanguageHintSchema` (`z.enum(["ru", "en"]).optional()`).

### Config and logging

- [X] T014 Implement `src/app/config.ts`: Zod schema for every env var listed
  in `.env.example`; load with Node's `--env-file` (no `dotenv`); on
  validation failure write a structured `fatal` log line listing all issues
  and call `process.exit(1)` (fail-fast per Principle VII). Export a
  `Config` type for downstream consumers.
- [X] T015 Implement `src/core/logging/logger.ts`: Pino instance configured
  from `Config`; `redact` paths for `*.body`, `*.text`, `*.userMessage`,
  `*.apiKey`, `*.token`, `*.secret`, `*.password`, `*.transcription`;
  `pino-pretty` transport only when `NODE_ENV !== "production"`. Export
  `createLogger(config)` and a default `logger` proxy populated by bootstrap.

### Storage layer

- [X] T016 Implement `src/core/storage/database.ts`: factory
  `createDatabase(config, logger)` that opens a `better-sqlite3` connection
  from `DATABASE_URL`, sets `PRAGMA journal_mode = WAL`, runs pending
  migrations using the in-house runner from `research.md` §12 (records
  applied versions in a `__migrations` table).
- [X] T017 [P] Author `src/core/storage/migrations/001_users.sql`: DDL
  exactly matching `data-model.md` `users` table (columns + check
  constraints + index on `telegram_user_id`).
- [X] T018 Implement `src/core/storage/repositories/users.repository.ts`:
  interface `UsersRepository` with `upsertByTelegramUserId(input): User`,
  `getById(id): User | null`,
  `updateLastSeenAndLanguageHint(id, lastSeenAt, languageHint): void`.
  SQLite implementation using prepared statements; UUID v4 generated via
  `crypto.randomUUID()` for new rows; depends on T016, T017.

### Input normalization

- [X] T019 [P] Implement
  `src/core/input/normalized-input.schema.ts`: Zod schema and inferred
  `NormalizedUserInput` type exactly per
  `contracts/normalized-input.contract.md` (`TranscriptionSchema`,
  `NormalizedUserInputSchema` with the cross-field refine).
- [X] T020 [P] Implement `src/core/input/input.types.ts`: re-export
  `NormalizedUserInput` and helper aliases consumed by adapter and
  assistant core.
- [X] T021 [P] Implement `src/core/ai/language-detect.ts`: function
  `detectLanguage(text: string): "ru" | "en" | "other"` per `research.md`
  §6 (Cyrillic ratio over first 200 chars, threshold 0.30).
- [X] T022 Implement `src/core/input/input-normalizer.ts`: function
  `normalizeText(args)` taking `{ rawText, userId, telegramChatId,
  telegramMessageId }`, returning either `NormalizedUserInput`
  (`inputType: "text"`) or an explicit rejection reason (`"empty"` |
  `"too-long"`). Trim, enforce ≤4000 chars after trim, call
  `detectLanguage`, populate `metadata`. Depends on T019, T021.

### Plugin scaffolding (registered empty in this feature)

- [X] T023 [P] Implement `src/core/plugins/plugin.interface.ts`:
  `AssistantPlugin<TInput, TResult>` and `PluginExecutionContext`
  interfaces exactly per `contracts/plugin.contract.md`.
- [X] T024 [P] Implement `src/core/plugins/plugin.registry.ts`:
  `PluginRegistry` with `register`, `get`, `list`. Enforce naming regex
  `^khapai_[a-z0-9]+_[a-z0-9]+_[a-z0-9_]+$` on register; throw
  `AppError(VALIDATION_ERROR)` on duplicate `toolName` or naming
  violation.
- [X] T025 [P] Implement `src/core/plugins/plugin-runner.ts`: `PluginRunner`
  per `contracts/plugin.contract.md` (lookup, schema validation,
  confirmation gate, execute + wrap thrown errors). Unused at runtime in
  this feature, but tested at unit level (see T044).

### MCP stub (interface only)

- [X] T026 [P] Implement `src/core/mcp/mcp-client.interface.ts`:
  `McpClient` interface (`listTools()`, `callTool(name, input)`) exactly
  per constitution `McpClient`.
- [X] T027 [P] Implement `src/core/mcp/n8n-mcp.client.ts`: `N8nMcpClient`
  class implementing `McpClient`; every method throws
  `AppError(N8N_MCP_UNAVAILABLE, "MCP client not configured in
  001-telegram-text-intake")`. Loud failure on accidental use.

### AI service

- [X] T028 [P] Implement `src/core/ai/openai.client.ts`: factory
  `createOpenAiClient(config)` returning a typed wrapper around the OpenAI
  SDK with API key, default model from `OPENAI_CHAT_MODEL`, and a
  centralised request timeout from `OPENAI_REQUEST_TIMEOUT_MS` (default
  25000). Sets `AbortController` per request. The configured timeout
  defines the **slow-fail** budget per `spec.md` SC-003a (slow-fail
  reply target = timeout + 5 s processing budget; default total 30 s).
  See `research.md` §14 for rationale.
- [X] T029 [P] Implement `src/core/ai/chat-response.schema.ts`: Zod schema
  validating the OpenAI chat-completion response subset KhapAI uses
  (`choices[0].message.content: string`, `model: string`).
- [X] T030 Implement `src/core/ai/openai.service.ts`: function
  `chat({ systemPrompt, userText, languageHint })` →
  `Promise<{ text: string; modelUsed: string }>`. Validates response via
  T029; maps SDK errors per `spec.md` SC-003 / SC-003a split:
    - `429` / `5xx` / network unreachable → **fast-fail**
      `AppError(PROVIDER_UNAVAILABLE)` (must propagate within ms; SC-003);
    - `AbortError` from the configured timeout → **slow-fail**
      `AppError(PROVIDER_UNAVAILABLE)` (SC-003a; same error code so the
      user-facing message stays consistent — latency target differs);
    - schema mismatch → `AppError(OPENAI_PARSE_ERROR)` (fast-fail, SC-003);
    - unknown → re-throw to be caught upstream.
  Depends on T028, T029.

### Assistant core

- [X] T031 [P] Implement `src/core/assistant/system-prompt.ts`: function
  `buildSystemPrompt({ languageHint, timezone })` returning a short system
  message that instructs the model to reply concisely in the user's
  language and to refuse off-mission requests politely.
- [X] T032 [P] Implement `src/core/assistant/user-messages.ts`: a typed
  catalogue of user-facing strings per `contracts/assistant-core.contract.md`
  error-code table, with RU and EN variants; function
  `getUserMessage(errorCode, lang): string` with RU as default fallback.
  Also includes the unsupported-input-type message (used by US3).
- [X] T033 Implement `src/core/assistant/assistant.types.ts` and
  `src/core/assistant/assistant.service.ts`: type `AssistantReplyResult`
  exactly per contract; class `AssistantService` implementing
  `AssistantCore.handleInput(input)`. Flow: build messages via T031, call
  T030, on `AppError` translate via T032 using `replyLanguage` derived
  from `input.metadata.detectedLanguage` (default "ru"), return
  `kind: "ok"` or `kind: "error"` per contract. NEVER throws for normal
  failures. Depends on T030, T031, T032.

**Checkpoint**: Foundation ready — unit-testable in isolation. Telegram
channel and bootstrap composition can now begin.

---

## Phase 3: User Story 1 — First conversational exchange (Priority: P1) 🎯 MVP

**Goal**: A Telegram user sends a text message and receives a relevant
conversational text reply in the matching language. No `/start` ritual. This
is the entire user-visible MVP.

**Independent Test**: From a real Telegram client send three varied messages
(one RU, one EN, two back-to-back); each MUST get its own textual reply within
5 s P95 in the matching language (per SC-001, SC-002, SC-008).

### Tests for User Story 1

- [X] T034 [P] [US1] Unit test `tests/unit/config.test.ts`: missing
  `TELEGRAM_BOT_TOKEN` → fatal log + process exit code reported; valid env
  → parsed `Config` object with defaults applied.
- [X] T035 [P] [US1] Unit test `tests/unit/input-normalizer.test.ts`: happy
  text path; trim drops surrounding whitespace; empty after trim →
  `"empty"` rejection; >4000 chars → `"too-long"`; metadata carries
  Telegram identifiers.
- [X] T036 [P] [US1] Unit test `tests/unit/language-detect.test.ts`:
  Cyrillic-heavy string → `"ru"`; ASCII-heavy → `"en"`; mixed below
  threshold → `"en"`; short emoji-only → `"other"`.
- [X] T037 [P] [US1] Unit test `tests/unit/users-repository.test.ts`
  (against a temp SQLite file): first call to `upsertByTelegramUserId`
  inserts; second call with the same Telegram user ID returns the same
  `User.id`; `updateLastSeenAndLanguageHint` mutates the right row.
- [X] T038 [P] [US1] Contract test
  `tests/contract/normalized-input.contract.test.ts`: every accepted
  example in `contracts/normalized-input.contract.md` parses; every
  rejected example fails parse with a Zod issue on the documented path.
- [X] T039 [P] [US1] Contract test
  `tests/contract/assistant-core.contract.test.ts`: with a mocked
  `OpenAiService` returning `{ text: "ok", modelUsed: "gpt-4o-mini" }`,
  `assistant.handleInput` returns `kind: "ok"` with matching
  `replyLanguage`.
- [X] T040 [P] [US1] Integration test
  `tests/integration/telegram-flow.test.ts`: fake Telegraf `Bot` +
  mocked `OpenAiService`; simulate a text update from a new user → assert
  one reply was sent to the right chat with non-empty text and that the
  user row was created.

### Implementation for User Story 1

- [X] T041 [US1] Implement `src/channels/telegram/telegram.types.ts`:
  internal types for the Telegram handler boundary (chat IDs, message
  IDs, handler dependency bundle).
- [X] T042 [US1] Implement `src/channels/telegram/telegram.bot.ts`:
  factory `createTelegramBot(config)` returning a configured Telegraf
  instance (no handlers registered here — handlers attached by adapter).
- [X] T043 [US1] Implement `src/channels/telegram/reply-sender.ts`:
  `ReplySender.send(chatId, text)` wrapping `bot.telegram.sendMessage`;
  enforce Telegram per-message length limit (4096 chars) by truncating
  with an ellipsis at the safe boundary; map send failures to
  `AppError(UNKNOWN_ERROR)` (TX-side errors are reported but not
  retried in this feature). `TELEGRAM_AUDIO_DOWNLOAD_FAILED` is reserved
  for the future voice feature's inbound audio fetches per the
  constitution's Error Taxonomy and MUST NOT be used here.
- [X] T044 [US1] Implement `src/channels/telegram/telegram.adapter.ts`
  text-message handler: extract `chatId`, `telegramUserId`,
  `telegramMessageId`, `rawText`; upsert user via `UsersRepository`;
  call `normalizeText`; on `"empty"` send the empty-prompt user message;
  on `"too-long"` send the shorten-it user message; otherwise call
  `assistant.handleInput`; send `result.text` (on ok) or `userMessage`
  (on error); persist `updateLastSeenAndLanguageHint`; emit one
  sanitized log line per the "Logging projection" table in
  `data-model.md`. Depends on T022, T032, T033, T043, T018.
- [X] T045 [US1] Implement `src/app/bootstrap.ts`: composition root that
  loads `Config`, builds logger, opens database, runs migrations,
  constructs `UsersRepository`, `OpenAiClient`, `OpenAiService`,
  `PluginRegistry` (empty), `AssistantService`, `TelegramBot`,
  `ReplySender`, and wires the text-message handler from T044. Returns
  `{ start, stop }`.
- [X] T046 [US1] Implement `src/app/server.ts` entrypoint: calls
  `bootstrap()`, awaits `start()` (which calls `bot.launch()` in
  long-polling mode), registers `SIGINT` + `SIGTERM` to call `stop()`
  (which calls `bot.stop("SIGTERM")` and closes the SQLite connection),
  exits with non-zero on bootstrap failure.

**Checkpoint**: User Story 1 fully functional. Run `pnpm dev`, message the
bot from Telegram → reply arrives. All US1 tests pass.

---

## Phase 4: User Story 2 — Graceful unavailability (Priority: P2)

**Goal**: When the assistant cannot produce a reply (OpenAI down, timeout,
malformed response), the user receives a short user-friendly message in
their input language within the failure-mode latency target. No silent
drops, no stack traces.

**Independent Test**: Stop the bot, restart it with an invalid
`OPENAI_API_KEY`, send a text message → a short Russian fallback message
arrives within 5 s; the log line contains `appErrorCode:
PROVIDER_UNAVAILABLE` but does not contain the API key or the OpenAI error
text.

### Tests for User Story 2

- [X] T047 [P] [US2] Unit test `tests/unit/error-codes.test.ts`:
  `AppError` carries `errorCode` and `userMessage`;
  `getUserMessage(errorCode, lang)` returns non-empty RU and EN copies for
  every code in the contract table.
- [X] T048 [P] [US2] Integration test
  `tests/integration/unavailable-openai.test.ts`: mocked OpenAI throws a
  `429` (and a separate case: a `503`) → `handleInput` returns
  `kind: "error"`, `errorCode: "PROVIDER_UNAVAILABLE"`; Telegram adapter
  sends the RU fallback text; flow completes well within the 5 s
  **fast-fail** budget (SC-003).
- [X] T049 [P] [US2] Integration test
  `tests/integration/openai-timeout.test.ts`: mocked OpenAI never
  resolves (forcibly aborted by the configured timeout) → same
  `PROVIDER_UNAVAILABLE` outcome; log line shows latency close to the
  timeout, not minutes. The test sets a small
  `OPENAI_REQUEST_TIMEOUT_MS` (e.g. 100 ms) to keep wall-clock test
  duration low; asserts the total flow completes within timeout + 5 s
  **slow-fail** budget (SC-003a).
- [X] T050 [P] [US2] Integration test
  `tests/integration/openai-malformed-response.test.ts`: mocked OpenAI
  returns a response that fails the `chat-response.schema.ts` validation
  → `errorCode: "OPENAI_PARSE_ERROR"`; user-visible message is the
  parse-error copy from T032.
- [X] T051 [P] [US2] Unit test
  `tests/unit/logger-redaction.test.ts`: log lines containing fields
  named `text`, `body`, `userMessage`, `apiKey`, `token`, `secret`,
  `password`, `transcription` are emitted with those values replaced by
  `[Redacted]`.

### Implementation for User Story 2

- [X] T052 [US2] Audit `src/core/ai/openai.service.ts` and
  `src/core/assistant/assistant.service.ts` to make sure every failure
  mode listed in `contracts/assistant-core.contract.md` (rate-limit,
  5xx, timeout, malformed response, unexpected throw) returns
  `kind: "error"` with the right `errorCode`; add the
  `AbortController` timeout wiring if T030 did not already.
- [X] T053 [US2] In `src/channels/telegram/telegram.adapter.ts`, wrap the
  end-to-end handler in a top-level try/catch that maps any uncaught
  throw to `errorCode: "UNKNOWN_ERROR"` and sends the matching
  `getUserMessage` reply; emits a sanitised log line. Depends on T044.
- [X] T054 [US2] In `src/core/assistant/user-messages.ts`, verify the RU
  and EN copies for `PROVIDER_UNAVAILABLE`, `OPENAI_PARSE_ERROR`,
  `UNKNOWN_ERROR`, `VALIDATION_ERROR` match the contract table
  word-for-word; fix drift if any.

**Checkpoint**: US1 and US2 both pass independently. Failure modes are
user-friendly and observable in logs without leaking secrets.

---

## Phase 5: User Story 3 — Polite handling of unsupported input types (Priority: P3)

**Goal**: Voice memos, images, stickers, files, polls, contacts, locations,
and other non-text Telegram inputs receive a single short text reply
explaining that only text is supported right now. The bot does not crash.
Messages with text + attachment still get a text reply.

**Independent Test**: Send a voice memo, an image, a sticker, and a file from
a real Telegram client → each gets one short reply explaining the limitation;
the process is still running afterwards (SC-007).

### Tests for User Story 3

- [X] T055 [P] [US3] Integration test
  `tests/integration/unsupported-inputs.test.ts`: for each of voice,
  photo, sticker, document, video, animation, poll, contact, location,
  simulate the corresponding Telegraf update and assert exactly one
  reply was sent with the unsupported-input copy; no OpenAI call was
  made; no crash.
- [X] T056 [P] [US3] Integration test
  `tests/integration/text-with-caption.test.ts`: simulate a photo
  update that carries a `caption` field with text → assert the text
  path runs normally on the caption and produces a reply, AND that
  there is no duplicate "only text supported" reply.

### Implementation for User Story 3

- [X] T057 [US3] In `src/core/assistant/user-messages.ts`, add key
  `UNSUPPORTED_INPUT_TYPE` with RU and EN copies. RU MUST hint that
  voice will be supported in a later feature (per `spec.md` US3
  acceptance scenario 1).
- [X] T058 [US3] In `src/channels/telegram/telegram.adapter.ts`, register
  handlers for `voice`, `audio`, `photo`, `sticker`, `document`,
  `video`, `video_note`, `animation`, `poll`, `contact`, `location`,
  `dice`, `venue`. Each handler:
  1. upserts the user (so first-seen still works for non-text first
     contact),
  2. sends the `UNSUPPORTED_INPUT_TYPE` message in the user's last
     known `languageHint` (default RU),
  3. logs one sanitized line with `inputType: "unsupported"` and the
     concrete Telegram payload type label.
  Ensure the existing text handler still runs when the update carries
  a non-empty `text` OR `caption` field, before the attachment branch
  takes over (T056 verifies this).

**Checkpoint**: All three user stories independently functional. Voice
deliberately rejected (foundation for the voice feature is not in this
slice).

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Tighten edges, prove the feature meets every Success Criterion
and the constitution's Definition of Done, and prepare the repo for the
next feature.

- [X] T059 [P] Implement `tests/integration/edge-cases.test.ts`:
  - empty whitespace-only message → one-line prompt within 1 s (SC-006),
    no OpenAI call;
  - 6000-character text → "please shorten" reply, no OpenAI call.
- [X] T060 [P] Update `README.md` at repository root: short orientation
  (one paragraph), pnpm script table (`dev`, `build`, `start`, `lint`,
  `typecheck`, `test`, `test:coverage`), pointer to
  `specs/001-telegram-text-intake/quickstart.md` for first-run setup, and
  the link to `.specify/memory/constitution.md`.
- [X] T061 [P] Add the production-mode flag to `src/core/logging/logger.ts`:
  ensure `pino-pretty` is OFF when `NODE_ENV === "production"` and
  `LOG_BODIES` cannot be set to `true` in production (config validation
  rejects it).
- [X] T062 [P] Update `.env.example` and `src/app/config.ts` to include any
  env vars introduced during T028 (`OPENAI_REQUEST_TIMEOUT_MS`,
  `OPENAI_CHAT_MODEL`) and T015 (`LOG_LEVEL`, `LOG_BODIES`); ensure
  defaults match what the codebase actually uses.
- [X] T063 Run the full Definition of Done audit from
  `.specify/memory/constitution.md` ("Development Workflow & Quality
  Gates"): `pnpm typecheck` passes, `pnpm lint` passes, `pnpm test`
  passes; manually walk the `quickstart.md` "Manual smoke checklist"
  end-to-end against a real Telegram bot; tick off every item in
  `specs/001-telegram-text-intake/checklists/requirements.md` that this
  implementation now satisfies.
- [X] T064 [P] Record any follow-ups for the next feature in
  `specs/001-telegram-text-intake/notes.md` (e.g. "voice path stub
  ready for next feature", "MCP client stub will be replaced when first
  plugin lands"); commit the file alongside the implementation.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** — no dependencies; can start immediately.
- **Foundational (Phase 2)** — depends on Setup completion. **Blocks all
  user stories.**
- **US1 / US2 / US3 (Phases 3–5)** — each depends on Foundational
  completion. US2 and US3 depend on US1 having wired the Telegram
  adapter and bootstrap (T041–T046) before their integration tests can
  run end-to-end; their unit/integration tests against
  `assistant.service` and `user-messages` alone do not.
- **Polish (Phase 6)** — depends on US1, US2, US3 being complete (since
  T063 audits the whole feature).

### User Story Dependencies (within this feature)

- **US1** is the spine; US2 and US3 extend the same handler and message
  catalogue.
- **US2** can be developed concurrently with US3 after US1's handler
  exists (T044).
- **US3** is independent of US2 at the implementation level (different
  Telegraf handlers) but shares the user-messages catalogue (T032 →
  T054 → T057), so resolve catalogue conflicts on merge.

### Within Each User Story

- Models / schemas before services.
- Services before adapters / handlers.
- Tests for a story marked `[P]` may be written before the implementation
  tasks for that story land; expect them to fail until the
  implementation tasks complete.

### Parallel Opportunities

- All `[P]` tasks in Phase 1 (T002–T007) after T001.
- All `[P]` tasks in Phase 2 within a sub-section (shared types, plugin
  scaffolding, MCP stub, AI service helpers).
- All `[P]` test tasks within US1 (T034–T040), US2 (T047–T051), and US3
  (T055–T056).
- US2 and US3 implementation can proceed in parallel after T044.

---

## Parallel Example: User Story 1

```bash
# After Phase 2 completion, write all US1 tests in parallel:
Task: "Unit test config validation in tests/unit/config.test.ts"             # T034
Task: "Unit test input normalizer in tests/unit/input-normalizer.test.ts"    # T035
Task: "Unit test language detection in tests/unit/language-detect.test.ts"   # T036
Task: "Unit test users repository in tests/unit/users-repository.test.ts"    # T037
Task: "Contract test normalized-input schema in tests/contract/normalized-input.contract.test.ts"  # T038
Task: "Contract test assistant-core happy path in tests/contract/assistant-core.contract.test.ts" # T039
Task: "Integration test telegram flow in tests/integration/telegram-flow.test.ts"                 # T040

# Then implementation tasks (mostly sequential because they wire the same
# composition root, but the leaf modules are parallelisable):
Task: "Telegram types in src/channels/telegram/telegram.types.ts"       # T041
Task: "Telegram bot factory in src/channels/telegram/telegram.bot.ts"   # T042
Task: "Reply sender in src/channels/telegram/reply-sender.ts"           # T043
# T044 depends on the three above; T045 depends on T044; T046 depends on T045.
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup).
2. Complete Phase 2 (Foundational) — this is the bulk of the work and
   blocks everything else.
3. Complete Phase 3 (US1).
4. **STOP and VALIDATE**: run `pnpm dev`, talk to the bot from Telegram.
5. If all P1 acceptance scenarios pass → MVP shipped.

### Incremental Delivery

1. Setup + Foundational + US1 → MVP demo.
2. Add US2 → resilience demo (`pnpm test tests/integration/unavailable-openai.test.ts`).
3. Add US3 → graceful-coverage demo (send a voice memo and a sticker).
4. Add Polish → Definition of Done audit + README.

### Parallel Team Strategy (if more than one developer)

1. Whole team completes Phase 1 + Phase 2 together (foundation is
   shared, low-conflict).
2. Once Phase 2 lands:
   - Developer A finishes US1 implementation tasks (T041–T046).
   - Developer B writes US2 tests (T047–T051) in parallel.
   - Developer C writes US3 tests (T055–T056) in parallel.
3. Once US1 implementation is in:
   - Developer B finishes US2 implementation (T052–T054).
   - Developer C finishes US3 implementation (T057–T058).
4. Whoever lands last runs Polish (T059–T064).

---

## Notes

- `[P]` tasks must target different files; same-file edits are sequential.
- `[Story]` labels are absent on Setup, Foundational, and Polish tasks by
  design (those phases are cross-cutting).
- Tests verify failure BEFORE implementation lands is acceptable; CI
  should not treat a missing implementation as a CI break during the
  in-progress phase of a feature branch.
- Commit cadence: ideally one commit per task or per tight logical group
  (e.g. T009 + T010 together — both add error primitives in adjacent
  files).
- After every checkpoint, validate the corresponding success criteria
  from `spec.md` against `quickstart.md` manual steps.
- Avoid: vague tasks (every task above names exact file paths);
  cross-story dependencies that break independence (US2 and US3 do not
  depend on each other); editing the same file from two parallel tasks
  in the same phase.

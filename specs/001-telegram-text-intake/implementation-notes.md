# Implementation Notes — 001-telegram-text-intake

Captured at the end of the implementation pass. These notes track decisions
and known limitations that should be revisited when the next feature lands
(voice intake) or during follow-up work.

## Definition-of-Done audit (T063)

All four constitution gates green on the implementation HEAD:

- `pnpm typecheck` — passes for both `tsconfig.json` (src) and
  `tsconfig.tests.json` (src + tests).
- `pnpm lint` — passes ESLint flat config with typescript-eslint
  recommended + strict + stylistic + prettier mute.
- `pnpm test` — 66 tests across 14 files (unit / integration / contract),
  total wall-clock ≈ 0.5 s.
- `pnpm build` — emits `dist/server.js` (≈ 33 KB ESM) via tsup.

The manual smoke test from `quickstart.md` is not run by CI; it must be
executed by the operator with real `TELEGRAM_BOT_TOKEN` and `OPENAI_API_KEY`.

## Dependency version drift

`plan.md`'s Technical Context pinned majors that pre-date the actual install:

| Dep              | Plan | Installed | Notes                                                        |
| ---------------- | ---- | --------- | ------------------------------------------------------------ |
| TypeScript       | 5.5  | 6.0.3     | latest stable major; no API breakage hit                     |
| ESLint           | 9.x  | 9.39.4    | ESLint 10 was tried first, dropped: requires Node 22 (`util.styleText`) |
| Vitest           | 1.x  | 3.2.4     | Vitest 4 was tried first, dropped: rolldown wants Node 22    |
| Zod              | 3.x  | 4.4.3     | `z.record(z.string(), z.unknown())` form is the v4 idiom     |
| Pino             | 9.x  | 10.3.1    | redact paths config compatible                               |
| better-sqlite3   | 11.x | 12.10.0   | rebuild fired during `pnpm install`; binary works            |
| OpenAI SDK       | —    | 6.37.0    | error names checked at runtime; SDK class identity not used  |
| Telegraf         | 4.x  | 4.16.3    |                                                              |

All downgrade decisions were forced by Node 20 (committed in
`.nvmrc`). When the deploy target moves to Node 22 we can lift ESLint and
Vitest majors and revisit.

## /speckit-analyze findings — status after implementation

| ID | Severity | Title                                              | Status                                                                                                                          |
| -- | -------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| F1 | HIGH     | SC-003 5 s budget vs 25 s OpenAI timeout           | Resolved pre-implementation: split into SC-003 (fast-fail ≤ 5 s) and SC-003a (slow-fail ≤ timeout + 5 s).                       |
| F2 | MEDIUM   | `TELEGRAM_AUDIO_DOWNLOAD_FAILED` misuse in T043    | Resolved: reply-sender uses `UNKNOWN_ERROR` for outbound send failures; voice-only error code is reserved for the voice feature. |
| F3 | MEDIUM   | `telegramUserId` redaction in production           | Implemented in `core/logging/logger.ts`: `*.telegramUserId` is added to the redact path list when `NODE_ENV === "production"`.  |
| F4 | MEDIUM   | No synthetic latency test for SC-001 (P95 < 5 s)   | **Deferred** for the MVP. Latency is asserted only in failure-mode tests (SC-003 / SC-003a). A synthetic loop with a recorded OpenAI response is a candidate for the voice feature or a follow-up CI job. |
| F5 | LOW      | `.env.example` missing the new vars                | Resolved: `.env.example` now lists `OPENAI_REQUEST_TIMEOUT_MS`, `OPENAI_CHAT_MODEL`, `LOG_LEVEL`, `LOG_BODIES`.                  |
| F6 | LOW      | `AssistantCore` (interface) vs `AssistantService`  | Resolved: `assistant.types.ts` exports the `AssistantCore` interface; `createAssistantService` returns an `AssistantCore` to keep contract and implementation aligned. |
| F7 | LOW      | `process.exit(1)` + SQLite cleanup details         | Resolved: `loadConfig` uses an `exitWithConfigFailure` helper that exits and then defensively throws (so tests can spy on `process.exit` and still bail). Temp SQLite cleanup is covered by `tests/integration/edge-cases.test.ts`. |
| F8 | LOW      | Operator-friendly fail-fast message format         | Resolved: fatal log line on `stderr` is JSON with `level: "fatal"`, `msg: "config validation failed"`, and an `issues[]` array with `path`, `message`, `code`. |
| F9 | LOW      | `User.lastSeenAt` in data-model but not in spec    | Acknowledged as a design elaboration; left as-is — the field is only mutated, never queried, in this feature and adds no surface area to user-facing behaviour. |

## Known limitations carried into the next feature

- **No latency canary**: there is no automated assertion that a happy-path
  reply lands within SC-001's 5 s P95 budget. Failure-mode tests bound their
  own latency, so the SC-003 / SC-003a budgets are CI-enforced; SC-001 is
  observability-only for now.
- **No conversational memory**: the loop is stateless across messages per the
  spec. When multi-turn memory is introduced, it MUST be additive (new tables,
  new repositories) and MUST keep the same `NormalizedUserInput → AssistantCore`
  contract.
- **No plugins registered**: `createPluginRegistry()` is wired into bootstrap
  and the runner is unit-tested, but no plugin is registered. The next
  feature (reminders / notes / calendar) should:
  1. Add a new plugin module under `src/plugins/<name>/`.
  2. Register it during bootstrap.
  3. Add a provider adapter under `src/plugins/<name>/providers/`.
  4. Extend the OpenAI service to surface tool definitions from the registry
     (this requires the structured-tool-call path that is intentionally not
     wired in this feature).
- **`n8n-mcp.client.ts` is a stub**: `listTools` and `callTool` throw
  `N8N_MCP_UNAVAILABLE` on purpose. Replacing the stub with a real MCP client
  is purely additive to this feature.
- **Voice path is not wired**: `inputType: "voice"` is allowed by the schema
  but the Telegram adapter routes any voice update to the
  `UNSUPPORTED_INPUT_TYPE` reply. The voice feature should:
  1. Replace `processUnsupported(..., "voice")` with a voice download + OpenAI
     transcription service.
  2. Produce a `NormalizedUserInput` with `inputType: "voice"` and a populated
     `transcription` field.
  3. Reuse `AssistantCore.handleInput` unchanged.
- **No webhook channel**: Telegraf is run in long-polling mode (`bot.launch`).
  Webhook deployment is out of scope; switching is mostly a config change but
  requires an HTTPS edge.

## Operational notes

- The SQLite file path is configurable via `DATABASE_URL=file:./...` and
  defaults to `khapai.dev.sqlite` in the working directory. Migrations are
  applied at boot and tracked in `__migrations`.
- `pnpm dev` and `pnpm start` both pass `--env-file=.env` to Node. In
  production deploys where the runtime supplies env vars, replace
  `--env-file=.env` accordingly.
- Bot's `handlerTimeout` is set to `OPENAI_REQUEST_TIMEOUT_MS + 10 s` so
  Telegraf does not drop a long-running update under us while we wait for
  the slow-fail abort.

# KhapAI

Personal-assistant platform that accepts Telegram messages, normalizes them
through a channel-agnostic layer, dispatches to OpenAI for chat completions,
and replies back to the user. Architecture is plugin-first so reminders, notes,
calendar, and other capabilities can be added without touching the assistant
core.

This repository is currently scoped to feature **001 — Telegram Text Intake**:
a foundation that handles text-only conversations end-to-end and ships the
plugin/MCP scaffolding for later features.

## Stack

- Node.js 20, TypeScript (strict, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`)
- pnpm
- Telegraf 4 (Telegram long-polling)
- OpenAI SDK (chat completions, `gpt-4o-mini` by default)
- Zod (runtime validation at every external boundary)
- Pino (structured JSON logs with redaction)
- better-sqlite3 (local persistence, PostgreSQL-ready repository contracts)
- Vitest 3 (unit / integration / contract tests)

## Prerequisites

- Node 20 (see `.nvmrc`)
- pnpm ≥ 10
- Telegram bot token from [@BotFather](https://t.me/BotFather)
- OpenAI API key with access to `gpt-4o-mini`

## Quickstart

```bash
pnpm install
cp .env.example .env
# Edit .env: TELEGRAM_BOT_TOKEN, OPENAI_API_KEY
pnpm dev
```

`pnpm dev` runs `tsx watch` with `--env-file=.env`. Send a text message to your
bot in Telegram and you should get a reply within ~1–4 seconds on a healthy
upstream.

## Scripts

| Script                | What it does                                          |
| --------------------- | ----------------------------------------------------- |
| `pnpm dev`            | Watch-mode dev server with `.env` loaded              |
| `pnpm build`          | Bundle `src/app/server.ts` with tsup into `dist/`     |
| `pnpm start`          | Run the bundled build (`node --env-file=.env`)        |
| `pnpm typecheck`      | `tsc --noEmit` for both `src/` and `tests/`           |
| `pnpm lint`           | ESLint 9 flat config + typescript-eslint              |
| `pnpm test`           | Vitest run (unit + integration + contract)            |
| `pnpm test:coverage`  | Vitest with v8 coverage reporter                      |

## Environment variables

All variables are validated at startup. Missing or invalid values cause a fatal
JSON log line on `stderr` and `process.exit(1)` — no service ever starts in an
inconsistent state.

| Variable                    | Required | Default                       | Notes                                                                                          |
| --------------------------- | -------- | ----------------------------- | ---------------------------------------------------------------------------------------------- |
| `NODE_ENV`                  | no       | `development`                 | `production` enforces stricter logging redaction                                               |
| `TELEGRAM_BOT_TOKEN`        | yes      | —                             | From BotFather                                                                                 |
| `OPENAI_API_KEY`            | yes      | —                             | OpenAI key                                                                                     |
| `DATABASE_URL`              | no       | `file:./khapai.dev.sqlite`    | SQLite file path; the prefix `file:` is stripped before opening                                |
| `DEFAULT_TIMEZONE`          | no       | `Europe/Belgrade`             | IANA TZ                                                                                        |
| `OPENAI_CHAT_MODEL`         | no       | `gpt-4o-mini`                 |                                                                                                |
| `OPENAI_REQUEST_TIMEOUT_MS` | no       | `25000`                       | Defines the slow-fail budget per SC-003a in the feature spec                                   |
| `LOG_LEVEL`                 | no       | `info`                        | Pino levels                                                                                    |
| `LOG_BODIES`                | no       | `false`                       | **MUST** be `false` in production (enforced by config validation, Principle VII)               |

## Architecture

Strict layer boundaries enforce that:

- The Telegram adapter never calls OpenAI or the database directly.
- The Assistant Core does not know whether input was text or voice.
- Plugins live in `src/plugins/*` and register with the registry. None ship in
  this feature; the registry is empty but the contract is ratified.
- n8n MCP access goes through `src/core/mcp/` adapters. Direct webhooks are
  fallback only and are out of scope for this feature.

Folder layout:

```
src/
  app/                 bootstrap, config, server
  channels/telegram/   telegraf bot, adapter, reply-sender
  core/
    ai/                openai client/service, language detection, schemas
    assistant/         assistant core, system prompt, user-facing messages
    input/             normalization + schema
    logging/           pino logger factory
    mcp/               MCP client interface + n8n stub
    plugins/           plugin contract, registry, runner
    storage/           sqlite handle, migrations, repositories
  shared/
    errors/            AppError + error-codes
    types/             User, Result
    validation/        shared Zod schemas
tests/
  contract/            schema and assistant-core contracts
  integration/         end-to-end flow with mocked OpenAI
  unit/                isolated unit tests
```

## Feature spec

The feature lives in `specs/001-telegram-text-intake/` and contains:

- `spec.md` — user stories, requirements, success criteria, edge cases
- `plan.md` — implementation plan and project structure
- `research.md` — phase-0 technical decisions (timeouts, redaction, etc.)
- `data-model.md` — persisted vs transient entities + log projection
- `contracts/` — ratified Zod / TS contracts for the boundaries
- `tasks.md` — phase-ordered task list (the one this README is built from)
- `quickstart.md` — manual smoke tests

## Logging & privacy (Principle VII)

- Message bodies (`text`, `originalText`, reply bodies) MUST NOT be logged.
- Reply user messages (`userMessage`) MUST NOT be logged.
- `telegramUserId` is redacted in `production` and is never used as the primary
  identifier internally (we use the UUID `User.id`).
- Pino redact paths cover `*.body`, `*.text`, `*.userMessage`, `*.apiKey`,
  `*.token`, `*.secret`, `*.password`, `*.transcription`, `*.telegramBotToken`,
  `*.openaiApiKey`, and (in production) `*.telegramUserId`.

## License

Private — internal personal project, no public license granted.

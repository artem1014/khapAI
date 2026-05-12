# Quickstart: Telegram Text Intake (local)

How to run the bot on your machine and verify each user story by hand. The
automated test suite is described at the bottom — these manual steps catch
things automated tests cannot (real Telegram client UX, real OpenAI latency,
real terminal log output).

This quickstart targets development on macOS / Linux. Windows works via WSL.

---

## Prerequisites

| Item                | Version / Source                                                                 |
|---------------------|----------------------------------------------------------------------------------|
| Node.js             | 20 LTS (`nvm install --lts` or `fnm install 20`)                                 |
| pnpm                | latest (`corepack enable && corepack prepare pnpm@latest --activate`)            |
| Telegram bot token  | from [@BotFather](https://t.me/BotFather) — `/newbot` → save the token           |
| OpenAI API key      | from [platform.openai.com](https://platform.openai.com/account/api-keys)         |

You also need an outbound internet connection (Telegram Bot API + OpenAI API).

---

## One-time setup

```bash
# 1. Install dependencies
pnpm install

# 2. Copy the example env file and fill in real values
cp .env.example .env
# Open .env in your editor and fill in TELEGRAM_BOT_TOKEN and OPENAI_API_KEY.

# 3. (No DB step needed: SQLite file is created automatically on first run.)
```

The `.env` must contain at minimum:

```env
NODE_ENV=development
TELEGRAM_BOT_TOKEN=<token from @BotFather>
OPENAI_API_KEY=<key from platform.openai.com>
DATABASE_URL=file:./khapai.dev.sqlite
DEFAULT_TIMEZONE=Europe/Belgrade
# Optional overrides (sensible defaults applied if absent):
# OPENAI_CHAT_MODEL=gpt-4o-mini
# LOG_LEVEL=debug
# LOG_BODIES=false
```

Future MCP / n8n variables (`N8N_MCP_SERVER_URL`, `N8N_MCP_ACCESS_TOKEN`,
`N8N_BASE_URL`, `N8N_WEBHOOK_SECRET`) are NOT required for this feature; they
become required when the first plugin feature lands.

---

## Run

```bash
pnpm dev
```

Expected console output (sanitized):

```text
{"level":"info","msg":"config loaded","env":"development"}
{"level":"info","msg":"sqlite ready","file":"./khapai.dev.sqlite"}
{"level":"info","msg":"plugin registry initialised","plugins":0}
{"level":"info","msg":"telegram bot starting","mode":"long-polling"}
{"level":"info","msg":"ready"}
```

If a required env var is missing or invalid, the process exits with a clear
operator message and a non-zero exit code (Principle VII fail-fast). Example:

```text
{"level":"fatal","msg":"config validation failed","issues":["TELEGRAM_BOT_TOKEN: required"]}
```

---

## Manual smoke checklist (one pass per user story)

### US1 — First conversational exchange (P1)

1. Open Telegram on your phone or desktop.
2. Find your bot by the handle you set in @BotFather (e.g. `@my_khapai_dev_bot`).
3. Send: `Привет, как дела?`
   - Expected: a Russian reply within ~5 seconds. The reply is a relevant,
     conversational response (not a stack trace, not silence).
4. Send: `Hello, how are you?`
   - Expected: an English reply within ~5 seconds.
5. Send two messages back-to-back:
   - `What time is it?`
   - `Tell me a joke.`
   - Expected: each message gets its own distinct reply (no silent drops).

Pass criteria: at least three round-trips succeed within 5 s P95, replies are
in the matching language, no errors in the log stream.

### US2 — Graceful handling when the assistant is unavailable (P2)

Simulate OpenAI unavailability. The simplest way locally is to set an invalid
API key temporarily:

```bash
# stop the bot (Ctrl+C)
OPENAI_API_KEY=sk-invalid pnpm dev
```

1. Send any text message.
   - Expected reply (Russian default): `Сервис ассистента сейчас недоступен. Попробуй ещё раз через минуту.`
   - The reply MUST arrive within 5 seconds of sending — invalid API key
     produces an immediate HTTP 401 from OpenAI, which is a *fast-fail*
     path (SC-003).
   - The reply MUST NOT contain a stack trace, the literal API key, or any
     OpenAI error message.
2. (Optional — slow-fail smoke) Stop the bot. Temporarily set
   `OPENAI_REQUEST_TIMEOUT_MS=1500` and an unreachable upstream
   (e.g. block egress, or point the SDK at a black-hole host) and restart.
   Send a message.
   - Expected: same fallback Russian message arrives within roughly
     `OPENAI_REQUEST_TIMEOUT_MS + 5 s` (so ~6–7 s with the small timeout
     above). This is the *slow-fail* path (SC-003a).
3. Stop the bot. Restore the real `OPENAI_API_KEY` and drop the temporary
   timeout override. Restart with `pnpm dev`.
4. Send the same message again.
   - Expected: normal reply works again — no manual cleanup needed.

### US3 — Polite handling of unsupported input types (P3)

With the bot running normally, send each of the following to the chat:

1. A voice memo (hold the mic button, record a few seconds, release).
   - Expected: short text reply explaining that voice is not supported yet and
     that the message can be typed instead.
2. An image (any photo).
   - Expected: short text reply explaining that only text is supported.
3. A sticker.
   - Expected: same kind of short reply.
4. A file (PDF, ZIP, anything).
   - Expected: same kind of short reply.
5. A message that contains text **and** an image caption.
   - Expected: the bot replies to the text content normally and does NOT
     error out on the attachment.

In every case the bot MUST NOT crash; the process is still running after the
last message.

### Edge cases

1. Send a message that is just whitespace (` ` or `\n`).
   - Expected: a one-line prompt asking for a meaningful message; no OpenAI
     call (verifiable in the log: no `openai.chat` log line for this message).
2. Paste a wall of text larger than ~6000 characters into a single Telegram
   message and send.
   - Expected: a short reply asking to shorten the message; no OpenAI call.
3. Stop the bot (Ctrl+C) mid-conversation and restart immediately.
   - Expected: messages sent during the downtime may be lost (Telegram retries
     short windows), but the first new message after restart works normally.

---

## Automated tests

```bash
pnpm typecheck    # strict TS check
pnpm lint         # ESLint flat config + Prettier check
pnpm test         # Vitest unit + integration + contract

# Coverage (optional)
pnpm test -- --coverage
```

Per the constitution's Definition of Done, all three commands above must pass
before the feature is considered Done.

The test suite intentionally never makes live Telegram or OpenAI calls; both
are mocked at the service-interface level (see `research.md` §13).

---

## Cleanup

```bash
# Stop the bot
# Ctrl+C in the terminal running `pnpm dev`

# Wipe local SQLite if you want a fresh "first-seen" state
rm khapai.dev.sqlite
```

---

## What is NOT covered by this quickstart

These belong to later features:

- Voice transcription (US3 deliberately rejects voice for now).
- Multi-turn conversation memory.
- Creating reminders, notes, or calendar events through the bot.
- n8n MCP connection or any plugin invocation.
- Group chats, channel posts, inline mode.
- Webhook deployment mode (currently long-polling only).
- Production deployment (Docker image, supervisor, observability).

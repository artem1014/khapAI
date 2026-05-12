# Phase 0 Research: Telegram Text Intake

Concrete technical decisions for feature `001-telegram-text-intake`. The
constitution committed the broad stack (TypeScript on Node, Telegraf or grammY,
OpenAI SDK, Zod, n8n via MCP, SQLite for MVP, Vitest); this document picks
specific options inside that stack and records the rejected alternatives.

There are **no unresolved `NEEDS CLARIFICATION` markers** carried over from the
spec — all ambiguities were resolved in the spec's Assumptions section.

---

## 1. Telegram client library

- **Decision**: `telegraf` 4.x
- **Rationale**: more mature than grammY, large ecosystem of types and examples,
  straightforward middleware/composition model that lines up with the
  `telegram.adapter.ts` boundary we need. The constitution lists Telegraf OR
  grammY as acceptable, so this is a free choice.
- **Alternatives considered**:
  - `grammy` — newer, smaller, also TypeScript-first. Equally viable; chosen
    against because Telegraf has more battle-tested edge-case handling and
    documented patterns for long-polling resilience.
  - Raw Telegram Bot API over `fetch` — too low-level, would force us to
    re-implement update parsing and reply formatting.

## 2. OpenAI chat model

- **Decision**: default to `gpt-4o-mini` for conversational replies, overridable
  via the `OPENAI_CHAT_MODEL` env var.
- **Rationale**: fast, inexpensive, strong instruction following for
  conversational text; an explicit reasoning-class model is overkill for plain
  chat. Configurable so we can swap to a stronger model when plugins arrive and
  tool-calling quality matters more.
- **Alternatives considered**:
  - `gpt-4o` — more capable but several times the cost; revisit if the smaller
    model produces visibly weaker replies in RU/EN smoke tests.
  - Reasoning-class models (`o`-series) — designed for chains of thought, not
    conversational replies; latency is too high for SC-001 (P95 < 5s).
  - Local model (Ollama, vLLM) — out of scope; constitution standardises on the
    OpenAI SDK.

## 3. Inbound HTTP framework

- **Decision**: **none** in this feature.
- **Rationale**: Telegram long-polling does not require an HTTP server, and no
  other inbound HTTP traffic exists yet (no n8n MCP webhook, no admin API). The
  constitution forbids adding heavy dependencies without a clear reason. When a
  later feature actually needs inbound HTTP (most likely the first MCP-backed
  plugin or a webhook fallback), we will add Fastify per the committed stack.
- **Alternatives considered**:
  - Fastify added now — would be dead weight; routes would be empty.
  - Hono added now — same problem; suitable for edge runtimes that we are not
    targeting yet.

## 4. Logger

- **Decision**: `pino` 9.x with `pino-pretty` for development only.
- **Rationale**: fastest popular Node logger; native structured JSON; first-class
  `redact` support for blacklisting sensitive paths; aligns with constitution
  principle VII (logs MUST NOT contain secrets or message bodies).
- **Alternatives considered**:
  - Winston — slower, less ergonomic redaction.
  - Console-only — no structure, no redaction; production-unsafe.

## 5. SQLite driver

- **Decision**: `better-sqlite3` 11.x.
- **Rationale**: synchronous API is acceptable for SQLite within a single Node
  process and dramatically simplifies the repository layer; mature, well-typed.
- **Alternatives considered**:
  - `node:sqlite` (built-in, Node 22+) — still experimental in Node 20 LTS, and
    the constitution pins Node 20.
  - `sqlite3` — older, callback-based, weaker types.
  - An ORM (Prisma, Drizzle, Knex) — overkill for a one-table MVP and pulls in
    significant runtime overhead.

## 6. Language detection

- **Decision**: lightweight in-process heuristic — compute the Cyrillic-character
  ratio over the first 200 characters of the message; ≥ 0.30 → `"ru"`,
  otherwise → `"en"`. The detected hint is passed to OpenAI as part of the
  system prompt; OpenAI decides the actual reply language.
- **Rationale**: deterministic, instant, no extra dependency, no extra API call.
  Sufficient to meet SC-008 (≥ 95% language match for RU and EN); the LLM
  itself is robust to a wrong hint.
- **Alternatives considered**:
  - `franc` — adds a dependency for marginal value over a heuristic that only
    needs RU vs EN.
  - Delegate to OpenAI — adds latency to every message; the model already
    decides the reply language well.

## 7. Project bootstrap (dev/build tooling)

- **Decision**: `pnpm` package manager, `tsx` for `pnpm dev` (fast TS execution
  with watch), `tsup` for `pnpm build` (single-file production bundle).
- **Rationale**: minimal moving parts; both `tsx` and `tsup` are widely adopted
  and have negligible learning curve. Avoids `ts-node` (slower startup) and
  `nodemon` (extra orchestration).
- **Alternatives considered**:
  - `ts-node` + `nodemon` — works but slower iteration loop.
  - Pure `tsc --watch` — no run step; needs an extra runner.
  - Bundle-on-deploy with esbuild scripts — more custom configuration for
    little gain over `tsup`.

## 8. Telegram delivery mode

- **Decision**: Telegram **long-polling** in the MVP, switchable to webhook mode
  in a later deployment feature.
- **Rationale**: long-polling works from any host with outbound internet, no
  HTTPS endpoint or domain needed; fine for personal-use throughput; lets us
  defer the inbound HTTP framework decision.
- **Alternatives considered**:
  - Webhook mode — requires a public HTTPS endpoint and an inbound HTTP server.
    Sensible later, not now.

## 9. Environment variable loading

- **Decision**: Node 20's native `--env-file` flag for loading `.env`. No
  `dotenv` package.
- **Rationale**: avoids a dependency for a built-in capability; keeps the
  config layer simple. Validation still happens in `src/app/config.ts` with Zod
  per constitution principle IV.
- **Alternatives considered**:
  - `dotenv` — extra dependency, no functional gain in Node 20+.

## 10. Test runner and coverage

- **Decision**: **Vitest** 1.x (per constitution); v8 coverage provider; no
  separate end-to-end harness in this feature.
- **Rationale**: constitution pins Vitest; v8 coverage is the recommended
  default; integration tests against mocked Telegraf and mocked OpenAI are
  sufficient to validate the request/response loop end-to-end without a real
  Telegram bot or live API calls (which would be flaky and slow in CI).
- **Alternatives considered**:
  - Jest — heavier and slower; the constitution does not pick it.
  - Playwright/manual Telegram client — meaningful only for a future
    end-to-end smoke job, not for this feature.

## 11. Linting and formatting

- **Decision**: ESLint 9 with the `typescript-eslint` flat config preset,
  Prettier for formatting, integrated via the `eslint-config-prettier` mute.
  Single `pnpm lint` script wraps both.
- **Rationale**: standard, low-friction TypeScript linting stack; constitution
  mandates `pnpm lint` to pass as part of Definition of Done.
- **Alternatives considered**:
  - `biome` — fast, single-tool, but ecosystem maturity is still catching up
    with ESLint plugin coverage; revisit later.

## 12. Persistence schema migrations

- **Decision**: hand-written SQL migration files under
  `src/core/storage/migrations/`, applied in numeric order at app startup by a
  tiny in-house runner that records applied versions in a `__migrations` table.
- **Rationale**: one schema change in this feature (`users` table) — pulling in
  a migration framework would be disproportionate. The in-house runner is ~30
  lines and matches the constitution's "no large dependencies without reason".
- **Alternatives considered**:
  - `drizzle-kit`, `prisma migrate`, `knex migrate` — full migration toolchains;
    overkill at this stage. Easy to swap in later if the schema grows.

## 13. Test-time isolation of OpenAI and Telegram

- **Decision**: Mock OpenAI by stubbing the `OpenAiService` interface (high
  level), not by intercepting HTTP. Mock Telegram by injecting a fake `Bot`
  object that captures sent messages.
- **Rationale**: stubs at the service boundary keep tests fast and stable
  regardless of underlying SDK changes; constitution principle II already
  isolates these services behind their own modules.
- **Alternatives considered**:
  - `msw` / `nock` HTTP-level mocks — useful when we want to assert exact
    request shape against the provider API; revisit when contract drift
    becomes a real risk. For US1–US3 we are testing behaviour, not wire format.

## 14. Provider request timeout and fast-fail / slow-fail split

- **Decision**: `OPENAI_REQUEST_TIMEOUT_MS` defaults to **25 000 ms** and is
  exposed via `AbortController` per request. Failure-mode latency is split
  in `spec.md` into two targets:
  - **fast-fail** (SC-003): 5 s for HTTP 4xx/5xx, network unreachable,
    schema-parse errors, empty/oversize rejections — these are detected
    immediately, so the budget fits comfortably inside Telegram's own
    response budget.
  - **slow-fail** (SC-003a): `OPENAI_REQUEST_TIMEOUT_MS` + 5 s — currently
    30 s with the default timeout — for genuine upstream hangs, where we
    must wait for the abort to fire before we can compose the fallback
    reply.
- **Rationale**: a healthy `gpt-4o-mini` call typically completes in 1–4
  seconds, but the long tail (model warm-up, transient OpenAI slowdowns)
  can stretch to 10–20 seconds without being a true failure. Setting a
  hard 5-second timeout on the call itself would manufacture false-positive
  timeouts, hurt SC-001 (P95 success latency), and over-fire
  `PROVIDER_UNAVAILABLE` fallbacks for normal traffic. Splitting the
  failure budget keeps fast errors fast (better UX) while admitting that
  a hung upstream call cannot deliver a fallback before the timeout
  itself elapses.
- **Alternatives considered**:
  - Single 5 s timeout on the call — rejected (causes false positives on
    normal slow responses; degrades SC-001).
  - Single 30 s failure budget for everything — rejected (lets fast errors
    feel sluggish; weakens the SC-003 promise).
  - Streaming + early cancellation — overkill for this feature; revisit
    when conversational streaming becomes a product requirement.
- **Implementation tasks**: T028 (centralised timeout), T030 (fast-fail vs
  slow-fail mapping in the OpenAI service), T048 (fast-fail integration
  test), T049 (slow-fail integration test).

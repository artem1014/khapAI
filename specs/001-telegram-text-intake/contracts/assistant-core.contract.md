# Contract: `AssistantCore.handleInput`

The single entry point into business logic from any channel. Channel adapters
call this function with a validated `NormalizedUserInput`; the function returns
an `AssistantReplyResult` that the channel adapter renders back to the user.

In this feature the implementation calls OpenAI for a plain chat completion (no
tool-calling). Future features layer in tool selection without changing this
contract: the function shape and error contract stay identical.

## Signature

```ts
import type { NormalizedUserInput } from "../input/input.types";
import type { AppErrorCode } from "../../shared/errors/error-codes";

export type AssistantReplyResult =
  | {
      kind: "ok";
      text: string;
      replyLanguage: "ru" | "en" | "other";
      modelUsed: string;
    }
  | {
      kind: "error";
      errorCode: AppErrorCode;
      userMessage: string;
    };

export interface AssistantCore {
  handleInput(input: NormalizedUserInput): Promise<AssistantReplyResult>;
}
```

`AssistantCore.handleInput` is **never** allowed to throw for normal failure
modes (downstream unavailable, timeout, oversize). It MUST return
`{ kind: "error", ... }` with a user-facing message in the input's detected
language. Unexpected `throw`s are wrapped to `errorCode: "UNKNOWN_ERROR"` by the
calling adapter, never surfaced to the user as a stack trace.

## Error codes used in this feature

Subset of the constitution's `AppErrorCode` union exercised here:

| `errorCode`                  | When                                                                  | `userMessage` (RU default)                                                  |
|------------------------------|-----------------------------------------------------------------------|-----------------------------------------------------------------------------|
| `VALIDATION_ERROR`           | Adapter passed an input the schema rejects (should be impossible).    | `Не удалось обработать сообщение. Попробуй ещё раз.`                          |
| `OPENAI_PARSE_ERROR`         | OpenAI replied but the response failed Zod validation.                | `Сервис ассистента сейчас отвечает странно. Попробуй ещё раз позже.`         |
| `PROVIDER_UNAVAILABLE`       | OpenAI returned 5xx, rate-limited (`429`), or a generic SDK error.    | `Сервис ассистента сейчас недоступен. Попробуй ещё раз через минуту.`        |
| `USER_CONFIRMATION_REQUIRED` | Reserved; not produced in this feature (no plugin actions yet).       | — (not used in this feature)                                                 |
| `UNKNOWN_ERROR`              | Catch-all wrapper from the calling adapter for unexpected exceptions. | `Что-то пошло не так. Попробуй ещё раз.`                                     |

For English-language inputs the same `userMessage` strings have English
equivalents (selected based on `replyLanguage` derived from input detection).

## Behavioural contract

Given a valid `NormalizedUserInput` with `inputType: "text"`:

1. The function MUST resolve within the configured upstream timeout
   (`OPENAI_REQUEST_TIMEOUT_MS`, default 25 s) plus a small processing
   margin. This bounds the **slow-fail** latency (SC-003a): a hung
   upstream call cannot defer a fallback past the configured timeout
   plus a 5 s processing budget. Normal successful completions are
   expected in 1–4 s (well under SC-001's 5 s P95 target).
2. Fast-fail paths — HTTP 4xx/5xx, network unreachable, schema-parse
   failure — MUST resolve within the SC-003 5 s budget; they do not
   wait for the timeout.
3. On a normal successful chat completion, the function MUST return
   `kind: "ok"` with a non-empty `text` and a `replyLanguage` consistent
   with the input's detected language.
4. On any downstream failure the function MUST return `kind: "error"`
   with a normalized `errorCode` from the table above and a non-empty
   `userMessage`.
5. `text` and `userMessage` MUST be safe to send directly to the user —
   no embedded provider names, stack traces, request IDs, or secrets.
6. The function MUST NOT log `input.text`, `text`, or `userMessage` to
   the logger; it MAY log the projection listed in `data-model.md` under
   "Logging projection".

## Out of scope for this feature

The following are explicitly **not** part of the `AssistantCore` contract yet
and will arrive in later features:

- Tool selection / plugin dispatch (`USER_CONFIRMATION_REQUIRED`, plugin
  execution errors).
- Multi-turn conversation context.
- Voice transcription handoff (covered when `inputType: "voice"` is enabled).
- MCP tool invocation (`N8N_MCP_*` error codes).

The contract is intentionally written so that these extensions add code paths
inside `handleInput` without changing its input or output type.

## Contract tests

`tests/contract/assistant-core.contract.test.ts` verifies:

- Successful path: mocked OpenAI returns valid text → `kind: "ok"` with
  matching language.
- OpenAI rate-limit (`429`) → `kind: "error"`, `errorCode: "PROVIDER_UNAVAILABLE"`.
- OpenAI returns malformed schema → `kind: "error"`,
  `errorCode: "OPENAI_PARSE_ERROR"`.
- OpenAI times out → `kind: "error"`, `errorCode: "PROVIDER_UNAVAILABLE"`.
- Unexpected `throw` inside the service is caught by the calling adapter and
  reported as `errorCode: "UNKNOWN_ERROR"` (verified at the adapter level).

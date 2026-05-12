# Phase 1 Data Model: Telegram Text Intake

Entities live at two levels:

- **Persisted entities** live in SQLite for cross-message recognition of users.
- **Transient entities** live in memory during the processing of a single
  message and are not persisted by this feature.

No conversational memory is persisted (per Assumption "stateless across
messages"); message bodies and reply bodies pass through the system without
being written to durable storage.

---

## Persisted entities

### `User`

The bot's internal record of a Telegram user. Created on first message from a
previously unseen Telegram user ID.

| Field             | Type                       | Notes                                                                                  |
|-------------------|----------------------------|----------------------------------------------------------------------------------------|
| `id`              | `string` (UUID v4)         | Stable internal identifier. Used in logs and as foreign key in future tables.          |
| `telegramUserId`  | `number` (int64)           | Telegram numeric user ID. **Unique.** Source of truth for identity.                    |
| `firstSeenAt`     | `string` (ISO-8601 UTC)    | Set on insert, never updated.                                                          |
| `lastSeenAt`      | `string` (ISO-8601 UTC)    | Updated on every accepted incoming message.                                            |
| `timezone`        | `string` (IANA TZ)         | Default: `Europe/Belgrade` (constitution). Per-user override is out of scope here.     |
| `languageHint`    | `"ru"` \| `"en"` \| `null` | Last detected input language. Updated on each accepted message; null until first read. |

**SQLite DDL** (representative; actual SQL lives in `src/core/storage/migrations/`):

```sql
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  telegram_user_id INTEGER NOT NULL UNIQUE,
  first_seen_at   TEXT NOT NULL,
  last_seen_at    TEXT NOT NULL,
  timezone        TEXT NOT NULL DEFAULT 'Europe/Belgrade',
  language_hint   TEXT CHECK (language_hint IN ('ru','en') OR language_hint IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_users_telegram_user_id
  ON users (telegram_user_id);
```

**Validation rules**:

- `telegramUserId` MUST be a positive integer (Telegram never issues 0 or negatives for users).
- `timezone` MUST be a valid IANA timezone string; rejected values fall back to `Europe/Belgrade`.
- `languageHint` MUST be one of the two supported codes or `null`.

**State transitions**: lifecycle is single-stage — created on first contact, mutated only on `lastSeenAt` / `languageHint`. There is no deletion or soft-delete in this feature.

---

## Transient entities (per-message, not persisted)

### `NormalizedUserInput`

The channel-agnostic input shape consumed by `AssistantCore.handleInput`. This
is the **same** shape future voice/web/email channels will produce.

| Field             | Type                                  | Notes                                                              |
|-------------------|---------------------------------------|--------------------------------------------------------------------|
| `userId`          | `string` (UUID v4)                    | Internal user ID; corresponds to `User.id`.                        |
| `channel`         | `"telegram"`                          | Open union; this feature only emits `"telegram"`.                  |
| `inputType`       | `"text"` \| `"voice"`                 | This feature only emits `"text"`. Voice path is stubbed.           |
| `text`            | `string`                              | Trimmed, non-empty, ≤ 4000 characters (validated by normalizer).   |
| `originalText`    | `string \| undefined`                 | Present when `text` was modified (e.g. trim); absent when equal.   |
| `transcription`   | `Transcription \| undefined`          | Only set when `inputType === "voice"`. Always absent in this feature. |
| `metadata`        | `Record<string, unknown> \| undefined` | Channel-specific scratch (`telegramChatId`, `telegramMessageId`). |

Where `Transcription` (reserved for the voice feature):

```ts
type Transcription = {
  provider: "openai";
  confidence?: number;
  language?: string;
};
```

**Validation rules** (`normalized-input.schema.ts`):

- `userId` MUST be a UUID v4 string.
- `channel` MUST equal `"telegram"` in this feature; future channels add values to the union.
- `inputType` MUST equal `"text"` in this feature.
- `text` MUST be non-empty after trim and ≤ 4000 characters.
- `transcription` MUST be absent when `inputType === "text"`.

### `AssistantReplyResult`

The return shape of `AssistantCore.handleInput`. Carries either a successful
reply text or a normalized error.

```ts
type AssistantReplyResult =
  | {
      kind: "ok";
      text: string;        // user-visible reply text
      replyLanguage: "ru" | "en" | "other";
      modelUsed: string;   // for logging only, not for the user
    }
  | {
      kind: "error";
      errorCode: AppErrorCode;
      userMessage: string; // already-localized short message for the user
    };
```

`AppErrorCode` is the union from the constitution; values relevant to this
feature are listed in the `assistant-core.contract.md` contract.

---

## Domain message vs Telegram message

The feature spec mentions an `IncomingMessage` and an `AssistantReply` entity
conceptually. In this feature these are **not persisted**, because:

- The spec's Assumption section makes the loop stateless across messages.
- The constitution forbids storing unnecessary sensitive content (Principle VII).
- No business logic depends on cross-message retrieval yet.

Therefore the implementation handles each message as a transient pipeline:

```text
Telegraf update
   ↓
telegram.adapter:  Update -> { rawText, telegramUserId, chatId, telegramMessageId }
   ↓
ensure-user:       upsert User row by telegramUserId, get internal userId
   ↓
input.normalizer:  -> NormalizedUserInput (text path) or "unsupported-input" reply
   ↓
assistant.service: handleInput(input) -> AssistantReplyResult
   ↓
reply-sender:      send AssistantReplyResult.text (or userMessage) back to chatId
```

Future features that need history (e.g. multi-turn memory, conversation export)
will introduce `messages` and `replies` tables; the repository pattern set up
here makes that strictly additive.

---

## Logging projection (for reference)

Per Principle VII, only this subset of fields is allowed in log lines for the
processing of one message:

| Log field              | Source                              |
|------------------------|-------------------------------------|
| `userId`               | `User.id`                           |
| `channel`              | `NormalizedUserInput.channel`       |
| `inputType`            | `NormalizedUserInput.inputType`     |
| `inputLength`          | `NormalizedUserInput.text.length`   |
| `detectedLanguage`     | `language-detect.ts` output         |
| `replyLanguage`        | `AssistantReplyResult.replyLanguage` |
| `modelUsed`            | `AssistantReplyResult.modelUsed`    |
| `status`               | `"delivered" \| "failed" \| "rejected" \| "unsupported"` |
| `appErrorCode`         | `AssistantReplyResult.errorCode` if `kind === "error"` |
| `latencyMs`            | wall-clock duration of the pipeline |

Forbidden in logs (constitution principle VII): `text`, `originalText`,
`userMessage` (the user-visible error message), reply body, raw provider error
text, secrets, `telegramUserId` in production.

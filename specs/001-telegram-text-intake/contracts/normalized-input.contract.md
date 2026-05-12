# Contract: `NormalizedUserInput`

The channel-agnostic shape produced by every channel adapter and consumed by
`AssistantCore.handleInput`. This contract is what makes new channels (voice,
web, email) drop-in: as long as their adapter emits this shape, the assistant
core does not need to change.

This feature implements the `inputType: "text"` path only. The `"voice"`
variant is reserved for the next feature.

## Zod schema (canonical definition)

`src/core/input/normalized-input.schema.ts`:

```ts
import { z } from "zod";

export const TranscriptionSchema = z.object({
  provider: z.literal("openai"),
  confidence: z.number().min(0).max(1).optional(),
  language: z.string().min(2).max(8).optional(),
});

export const NormalizedUserInputSchema = z
  .object({
    userId: z.string().uuid(),
    channel: z.literal("telegram"),
    inputType: z.enum(["text", "voice"]),
    text: z.string().min(1).max(4000),
    originalText: z.string().optional(),
    transcription: TranscriptionSchema.optional(),
    metadata: z.record(z.unknown()).optional(),
  })
  .refine(
    (v) => v.inputType === "voice" || v.transcription === undefined,
    {
      message: "transcription MUST be absent when inputType is 'text'",
      path: ["transcription"],
    },
  );

export type NormalizedUserInput = z.infer<typeof NormalizedUserInputSchema>;
```

## Accepted examples (MUST validate)

```jsonc
{
  "userId": "f3c5d2e1-7a6f-4b8d-9d2a-2c1e5f7b8a90",
  "channel": "telegram",
  "inputType": "text",
  "text": "Привет, как дела?",
  "metadata": {
    "telegramChatId": 123456789,
    "telegramMessageId": 42
  }
}
```

```jsonc
{
  "userId": "f3c5d2e1-7a6f-4b8d-9d2a-2c1e5f7b8a90",
  "channel": "telegram",
  "inputType": "text",
  "text": "remind me tomorrow to call mom",
  "originalText": "  remind me tomorrow to call mom  ",
  "metadata": {
    "telegramChatId": 123456789,
    "telegramMessageId": 43
  }
}
```

## Rejected examples (MUST fail validation)

| Why                                       | Payload (excerpt)                                          |
|-------------------------------------------|------------------------------------------------------------|
| Empty `text`                              | `{ "text": "" }`                                           |
| Whitespace-only `text` (after trim by adapter) | adapter must reject BEFORE calling the schema; if not, schema rejects because trimmed text is empty |
| `text` exceeds 4000 chars                  | `{ "text": "<4001 chars>" }`                              |
| `inputType: "image"`                      | `{ "inputType": "image" }`                                |
| `transcription` set on text input         | `{ "inputType": "text", "transcription": { "provider": "openai" } }` |
| `userId` not a UUID                       | `{ "userId": "abc" }`                                     |
| `channel` not `"telegram"`                | `{ "channel": "discord" }`                                |

## Contract tests

Located at `tests/contract/normalized-input.contract.test.ts`. Each row in the
tables above corresponds to one test case (assert parse succeeds / fails as
declared). The test file MUST be kept aligned with this document; drift between
them is a contract violation.

## Versioning

This shape is forward-compatible:

- Adding a new `channel` value: additive — existing producers/consumers unaffected.
- Adding a new optional field: additive.
- Adding a new `inputType` value: requires a coordinated update to the consumer
  (`AssistantCore.handleInput`) before producers can emit the new value.
- Removing or renaming an existing field: breaking — requires a new contract
  version and a migration plan.

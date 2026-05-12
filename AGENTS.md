## 24. Primary Goal for AI Agents

When working in this repository, optimize for:

1. clean modular architecture
2. plugin-based extensibility
3. strict TypeScript safety
4. reliable assistant behavior
5. voice and text input support
6. n8n MCP as preferred integration layer
7. clear provider isolation
8. easy future expansion

Do not optimize only for fastest implementation.

This is not just a Telegram bot. It is a personal assistant platform.

---

## 25. Required Mental Model

The system has this conceptual flow:

```txt
Telegram text or voice message
  → Telegram channel adapter
  → Input normalization layer
  → Voice transcription service, if needed
  → Assistant core
  → OpenAI intent/tool selection
  → Plugin registry
  → Plugin handler
  → Provider adapter
  → n8n MCP tool or fallback webhook
  → Normalized result
  → Telegram response
```

Agents must preserve this flow.

Do not collapse these layers into one file.

---

## 26. Before Writing Code

Before implementing anything:

1. Inspect existing folder structure.
2. Reuse existing architecture and naming conventions.
3. Check whether a plugin or provider adapter already exists.
4. Check whether shared schemas, utilities, or error types already exist.
5. Check whether an n8n MCP client or adapter already exists.
6. Avoid creating duplicate abstractions.
7. Prefer extending existing patterns over inventing new ones.
8. Keep Telegram-specific code out of the assistant core.
9. Keep OpenAI-specific code inside the AI layer.
10. Keep n8n MCP-specific code inside MCP clients and provider adapters.

If the existing architecture is unclear, propose a minimal architecture-aligned change before coding.

---

## 27. Project Stack

Use the following stack unless the project already has a different committed choice:

- TypeScript
- Node.js
- pnpm
- Fastify or Hono for HTTP server
- Telegraf or grammY for Telegram integration
- OpenAI SDK for AI calls and audio transcription
- Zod for validation
- Vitest for tests
- n8n MCP for automation/provider workflows
- direct n8n webhooks only as fallback
- SQLite for local MVP storage
- PostgreSQL-ready repository interfaces for future deployment

Do not add heavy dependencies without a clear reason.

---

## 28. Folder Structure Rules

Prefer this structure:

```txt
src/
  app/
    server.ts
    config.ts
    bootstrap.ts

  core/
    assistant/
      assistant.service.ts
      assistant.types.ts
      conversation-context.ts

    ai/
      openai.client.ts
      openai.service.ts
      tool-definitions.ts
      structured-output.ts
      transcription.service.ts

    input/
      input-normalizer.ts
      input.types.ts

    plugins/
      plugin.interface.ts
      plugin.registry.ts
      plugin-runner.ts

    mcp/
      mcp-client.interface.ts
      n8n-mcp.client.ts
      n8n-mcp.schema.ts
      n8n-tool-registry.ts

    auth/
      user-auth.service.ts
      provider-token.store.ts

    storage/
      database.ts
      repositories/

    logging/
      logger.ts

  channels/
    telegram/
      telegram.bot.ts
      telegram.adapter.ts
      telegram.types.ts
      telegram-voice.service.ts

  plugins/
    reminders/
      reminders.plugin.ts
      reminders.schema.ts
      reminders.service.ts
      providers/
        reminders-provider.interface.ts
        n8n-mcp-reminders.adapter.ts
        n8n-webhook-reminders.adapter.ts

    notes/
      notes.plugin.ts
      notes.schema.ts
      notes.service.ts
      providers/
        notes-provider.interface.ts
        n8n-mcp-notes.adapter.ts
        n8n-webhook-notes.adapter.ts

    calendar/
      calendar.plugin.ts
      calendar.schema.ts
      calendar.service.ts
      providers/
        calendar-provider.interface.ts
        n8n-mcp-calendar.adapter.ts
        n8n-webhook-calendar.adapter.ts

  shared/
    errors/
      app-error.ts
      error-codes.ts

    validation/
      common-schemas.ts

    utils/
      dates.ts
      text.ts
      audio.ts

    types/
      result.ts
      user.ts
```

Do not place all logic inside:

```txt
bot.ts
index.ts
main.ts
server.ts
```

These files may bootstrap the app, but they must not contain business logic.

---

## 29. Plugin Rules

Every new assistant capability must be implemented as a plugin.

Examples:

```txt
reminders
notes
calendar
contacts
email
finance
travel
expenses
documents
```

Each plugin should usually contain:

```txt
plugin-name/
  plugin-name.plugin.ts
  plugin-name.schema.ts
  plugin-name.service.ts
  providers/
    provider-a.adapter.ts
    provider-b.adapter.ts
```

A plugin must define:

- tool name
- description
- input schema
- execution handler
- confirmation policy if needed
- provider adapter usage

Example interface:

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

Do not implement a new capability as random logic inside the Telegram message handler.

---

## 30. Provider Adapter Rules

Provider-specific logic must be isolated.

For n8n-backed providers, prefer MCP adapters:

```txt
plugins/reminders/providers/n8n-mcp-reminders.adapter.ts
plugins/notes/providers/n8n-mcp-notes.adapter.ts
plugins/calendar/providers/n8n-mcp-calendar.adapter.ts
```

Webhook adapters are fallback only:

```txt
plugins/reminders/providers/n8n-webhook-reminders.adapter.ts
plugins/notes/providers/n8n-webhook-notes.adapter.ts
plugins/calendar/providers/n8n-webhook-calendar.adapter.ts
```

The main plugin service should call a provider interface, not raw APIs.

Good:

```ts
await reminderProvider.createReminder(input);
```

Bad:

```ts
await mcpClient.callTool("khapai_reminders_google_tasks_create", input);
```

directly inside assistant core or Telegram handler.

---

## 31. n8n MCP Rules

n8n is an automation/provider layer, not the assistant brain.

The backend decides:

- what the user wants
- whether the action is safe
- which plugin should run
- which structured payload should be sent

n8n executes:

- Google Calendar API workflow
- Google Tasks workflow
- Notion workflow
- Apple Shortcuts bridge
- other provider-specific automations

Every n8n MCP adapter must include:

- request schema
- response schema
- timeout
- normalized error handling
- no sensitive logs
- typed tool name constants

Use stable workflow/tool names, for example:

```txt
khapai_reminders_google_tasks_create
khapai_notes_notion_create
khapai_calendar_google_create_event
```

Do not expose every n8n workflow to KhapAI by default.

Only expose workflows that are intentionally part of KhapAI's assistant capabilities.

---

## 32. OpenAI Integration Rules

All OpenAI calls must go through the AI service layer.

Do not call OpenAI directly from:

- Telegram adapter
- plugins
- provider adapters
- n8n MCP adapters
- random utilities

The AI layer is responsible for:

- model configuration
- assistant/system instructions
- tool definitions
- structured output
- voice transcription
- retries
- parsing
- validation handoff

Tool arguments returned by OpenAI must always be validated with Zod before execution.

Never trust raw model output.

---

## 33. Voice Message Rules

Telegram voice messages must be supported.

Voice support must be implemented as a separate input-processing capability, not as plugin logic.

Expected flow:

```txt
Telegram voice message
  → Telegram adapter detects voice
  → Telegram voice service downloads audio file
  → Transcription service sends audio to OpenAI
  → Transcription result becomes normalized text input
  → Assistant core processes it like any other text message
```

The assistant core must not know whether the original input was text or voice.

Voice-specific logic belongs in:

```txt
src/channels/telegram/telegram-voice.service.ts
src/core/ai/transcription.service.ts
src/core/input/input-normalizer.ts
```

Do not permanently store audio files by default.

Temporary audio files must be deleted after transcription unless the project explicitly configures retention.

If transcription fails, return a short user-facing message:

```txt
Не смог разобрать голосовое. Можешь повторить или написать текстом?
```

If transcription is uncertain or incomplete, ask for clarification instead of guessing.

---

## 34. Input Normalization Rules

All user input must be normalized before being passed to Assistant Core.

Normalized input shape:

```ts
export type NormalizedUserInput = {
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

For text messages:

- `text` is the original user message.

For voice messages:

- `text` is the transcription.
- `inputType` is `voice`.
- Telegram audio metadata may be stored in `metadata`.
- Raw audio should not be stored permanently.

The assistant core must only receive normalized input.

---

## 35. Intent and Tool Execution

The assistant must use structured intent/tool calls.

Do not execute actions from raw natural language directly.

Expected flow:

```txt
User message or voice transcription
  → AI extracts intent/tool call
  → Zod validates tool input
  → Assistant checks confirmation policy
  → Plugin executes
  → Provider adapter executes
  → User receives clear result
```

If required fields are missing, ask a short clarification.

Examples:

```txt
User: "Напомни мне завтра"
Assistant: "Что именно напомнить?"
```

```txt
User: "Поставь мит с Иваном"
Assistant: "На какой день и время поставить встречу?"
```

---

## 36. Date and Time Rules

Always handle dates carefully.

Default timezone:

```txt
Europe/Belgrade
```

Store normalized dates in ISO format.

Preserve the original date phrase when useful for debugging.

Examples to support:

```txt
tomorrow at 10
next Friday
через 2 часа
сегодня вечером
на следующей неделе
```

When date or time is ambiguous, ask for clarification.

Do not guess silently for calendar meetings.

For simple reminders, a reasonable default may be used only if product rules explicitly allow it.

---

## 37. Reminder Plugin Rules

The reminders plugin must create reminders/tasks.

Preferred providers:

1. n8n MCP workflow backed by Google Tasks
2. n8n MCP workflow backed by Todoist
3. direct Google Tasks API
4. direct Todoist API
5. Apple Reminders through Apple Shortcuts, CalDAV, or another reliable bridge

Required input shape should include:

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
```

Do not mix reminders with notes.

If the user asks to "remember something" and no time/date exists, consider whether it should be a note instead of a reminder.

---

## 38. Notes Plugin Rules

The notes plugin must create notes.

Preferred providers:

1. n8n MCP workflow backed by Notion
2. n8n MCP workflow backed by Google Docs
3. Markdown/private storage
4. Apple Notes only through a reliable bridge

Required input shape should include:

```ts
type CreateNoteInput = {
  title?: string;
  body: string;
  tags?: string[];
  folder?: string;
  sourceMessage?: string;
  sourceInputType?: "text" | "voice";
};
```

Notes are for storing information.

Reminders are for future actions.

Do not create a reminder when the user only asks to save information.

---

## 39. Calendar Plugin Rules

The calendar plugin must create calendar events.

Preferred providers:

1. n8n MCP workflow backed by Google Calendar
2. direct Google Calendar API
3. Apple Calendar through CalDAV or n8n-compatible bridge

Required input shape should include:

```ts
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

Creating events with attendees requires confirmation before sending invitations.

Private calendar blocks may be created directly when all required fields are clear.

Do not silently invite people.

---

## 40. Confirmation Rules

Actions requiring confirmation:

- sending calendar invites
- deleting anything
- updating many records
- sending emails/messages
- sharing data with other people
- executing unclear or risky actions

Actions that may be executed directly if clear:

- creating a private reminder
- creating a private note
- creating a private calendar block without attendees

When asking confirmation, be concise:

```txt
Создать встречу “Call with Ivan” в пятницу в 15:00 на 1 час?
```

---

## 41. Validation Rules

Use Zod for all external inputs:

- Telegram payloads when needed
- OpenAI tool arguments
- OpenAI transcription result wrappers
- n8n MCP tool responses
- n8n webhook responses
- provider API responses
- environment variables

Use `unknown` before validation.

Do not type external data as trusted objects.

Bad:

```ts
const data = await response.json() as N8nReminderResponse;
```

Good:

```ts
const raw = await response.json();
const data = n8nReminderResponseSchema.parse(raw);
```

---

## 42. Error Handling Rules

Use normalized application errors.

Do not expose raw errors to users.

Recommended error codes:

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

User-facing messages must be short and understandable.

Good:

```txt
Не получилось создать напоминание: сервис задач сейчас недоступен.
```

Bad:

```txt
FetchError: request to https://n8n... failed with ECONNRESET
```

Voice transcription failure:

```txt
Не смог разобрать голосовое. Можешь повторить или написать текстом?
```

---

## 43. Logging Rules

Log useful technical metadata.

Do not log secrets.

Never log:

- OpenAI API key
- Telegram bot token
- OAuth tokens
- n8n MCP access token
- n8n webhook secrets
- full private notes in production
- sensitive personal data
- raw audio files
- full voice transcriptions in production unless explicitly configured

Allowed logs:

- plugin name
- action type
- user ID hash or internal user ID
- input type: text or voice
- execution status
- provider name
- MCP tool name
- error code
- sanitized message summary

---

## 44. Environment Variables

Required environment variables should be validated on startup.

Example:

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

The app must fail fast if required environment variables are missing.

Do not allow undefined config values to fail later at runtime.

---

## 45. Testing Rules

Add tests for core logic.

Prioritize tests for:

- input normalization
- text input flow
- voice input flow with mocked transcription
- plugin registry
- plugin execution
- Zod schemas
- date parsing/normalization
- confirmation policy
- n8n MCP adapter response validation
- fallback webhook adapter response validation
- error normalization

Do not depend only on manual Telegram testing.

Use mocks for:

- OpenAI
- Telegram
- n8n MCP client
- n8n webhook responses
- provider APIs

Recommended test tool:

```txt
Vitest
```

---

## 46. Code Style Rules

### TypeScript

- Use strict TypeScript.
- Avoid `any`.
- Prefer `unknown` for untrusted data.
- Export explicit types for public module APIs.
- Keep domain types separate from provider response types.

### Functions

- Keep functions focused.
- Avoid giant service classes.
- Extract pure logic into testable utilities.
- Do not mix IO, validation, and business rules in the same function when avoidable.

### Naming

Use domain-specific names.

Good:

```txt
CreateReminderInput
ReminderProvider
CalendarPlugin
PluginExecutionContext
N8nMcpClient
N8nMcpNotesAdapter
TelegramVoiceService
VoiceTranscriptionService
NormalizedUserInput
```

Bad:

```txt
Data
Manager
Helper
DoStuff
BotUtils
```

---

## 47. UI / Frontend Rules

If a web dashboard is added later, use:

- React
- TypeScript
- Next.js or Vite
- SCSS Modules or Tailwind, depending on project direction
- React Hook Form
- Zod
- accessible components
- clear loading/error/empty states

Frontend must not contain assistant business logic.

Frontend should communicate with backend APIs.

Reusable UI should be separated from feature-specific UI.

---

## 48. Documentation Rules

When adding a new plugin, update documentation with:

- plugin purpose
- supported commands/intents
- required env variables
- provider setup
- n8n MCP tool/workflow name
- fallback webhook name if used
- example user messages
- known limitations
- whether text and voice inputs are supported

When adding a new provider adapter, document:

- provider name
- auth method
- required credentials
- MCP tool name or webhook URL variable
- request schema
- response schema
- failure modes

When adding or changing voice support, document:

- Telegram audio format handling
- transcription provider
- temporary file handling
- error behavior
- privacy assumptions

---

## 49. Implementation Priorities

For MVP, prioritize in this order:

1. Telegram bot receives and replies to text messages.
2. Telegram bot receives voice messages.
3. Voice messages are downloaded and transcribed.
4. Transcribed voice is passed to Assistant Core as normalized text.
5. OpenAI integration can classify intent.
6. Plugin registry exists.
7. n8n MCP client exists.
8. Reminders plugin works through one n8n MCP tool.
9. Notes plugin works through one n8n MCP tool.
10. Calendar plugin works through one n8n MCP tool.
11. Fallback webhook adapters exist only if needed.
12. Basic persistence exists.
13. Tests cover core plugin flow and voice input flow.

Do not build advanced features before the core plugin architecture works.

---

## 50. Avoid These Mistakes

Do not:

- put all logic in the Telegram bot file
- call OpenAI from everywhere
- let plugins call raw n8n MCP tools without adapters
- let plugins call raw n8n webhooks without adapters
- skip Zod validation
- store provider-specific response objects as domain entities
- silently create calendar events with attendees
- log private user content carelessly
- permanently store raw voice files by default
- mix voice transcription logic with plugin execution logic
- expose unrelated n8n workflows to KhapAI
- add Apple integrations before confirming a reliable technical path
- create generic abstractions before there are at least two real use cases
- overbuild the MVP with unnecessary enterprise patterns

---

## 51. Good First Implementation Plan

A good initial implementation should create:

```txt
src/app/config.ts
src/app/server.ts
src/app/bootstrap.ts

src/channels/telegram/telegram.bot.ts
src/channels/telegram/telegram.adapter.ts
src/channels/telegram/telegram-voice.service.ts

src/core/input/input-normalizer.ts
src/core/input/input.types.ts

src/core/ai/openai.client.ts
src/core/ai/openai.service.ts
src/core/ai/transcription.service.ts
src/core/ai/tool-definitions.ts

src/core/assistant/assistant.service.ts
src/core/assistant/assistant.types.ts

src/core/plugins/plugin.interface.ts
src/core/plugins/plugin.registry.ts
src/core/plugins/plugin-runner.ts

src/core/mcp/mcp-client.interface.ts
src/core/mcp/n8n-mcp.client.ts
src/core/mcp/n8n-mcp.schema.ts
src/core/mcp/n8n-tool-registry.ts

src/plugins/reminders/reminders.plugin.ts
src/plugins/reminders/reminders.schema.ts
src/plugins/reminders/providers/reminders-provider.interface.ts
src/plugins/reminders/providers/n8n-mcp-reminders.adapter.ts

src/plugins/notes/notes.plugin.ts
src/plugins/notes/notes.schema.ts
src/plugins/notes/providers/notes-provider.interface.ts
src/plugins/notes/providers/n8n-mcp-notes.adapter.ts

src/plugins/calendar/calendar.plugin.ts
src/plugins/calendar/calendar.schema.ts
src/plugins/calendar/providers/calendar-provider.interface.ts
src/plugins/calendar/providers/n8n-mcp-calendar.adapter.ts

src/shared/errors/app-error.ts
src/shared/errors/error-codes.ts
src/shared/utils/dates.ts
src/shared/utils/audio.ts
```

Start with one working n8n MCP-backed provider per plugin.

Do not implement every possible provider at once.

---

## 52. Expected Assistant Behavior Examples

### Text Reminder

User:

```txt
Напомни мне завтра в 10 оплатить квартиру
```

Expected behavior:

```txt
Intent: reminder.create
Payload:
{
  "title": "Оплатить квартиру",
  "dueAt": "normalized ISO date",
  "timezone": "Europe/Belgrade",
  "sourceInputType": "text"
}
```

Assistant response:

```txt
Готово, напомню завтра в 10:00.
```

### Voice Reminder

User sends voice message:

```txt
Напомни мне вечером купить корм для собаки
```

Expected behavior:

```txt
Voice transcription:
"Напомни мне вечером купить корм для собаки"

Intent: reminder.create
Payload:
{
  "title": "Купить корм для собаки",
  "dueAt": "normalized ISO date",
  "timezone": "Europe/Belgrade",
  "sourceInputType": "voice"
}
```

Assistant response:

```txt
Готово, напомню вечером.
```

### Note

User:

```txt
Запиши в заметки: идея для KhapAI — добавить плагин для расходов
```

Expected behavior:

```txt
Intent: note.create
Payload:
{
  "body": "Идея для KhapAI — добавить плагин для расходов",
  "tags": ["KhapAI"],
  "sourceInputType": "text"
}
```

Assistant response:

```txt
Записал в заметки.
```

### Voice Note

User sends voice message:

```txt
Запиши идею: добавить в KhapAI ежедневный отчет по задачам
```

Expected behavior:

```txt
Intent: note.create
Payload:
{
  "body": "Добавить в KhapAI ежедневный отчет по задачам",
  "tags": ["KhapAI"],
  "sourceInputType": "voice"
}
```

Assistant response:

```txt
Записал в заметки.
```

### Calendar

User:

```txt
Поставь мит с Иваном на пятницу в 15:00
```

If no duration is configured:

```txt
На сколько поставить встречу?
```

If duration is known by default:

```txt
Создать встречу “Мит с Иваном” в пятницу в 15:00 на 1 час?
```

If attendees are included:

```txt
Создать встречу и отправить приглашение Ивану?
```

---

## 53. Final Rule

When in doubt, preserve architecture boundaries.

The project should stay easy to extend.

Every new capability should feel like plugging in a new module, not rewriting the assistant.

n8n should be accessed through MCP first. Direct webhooks are fallback only.

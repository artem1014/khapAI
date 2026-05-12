## 1. Project Identity

KhapAI is a personal AI assistant controlled primarily through Telegram.

The assistant must help the user with personal productivity tasks such as:

- creating reminders
- writing notes
- scheduling calendar events and meetings
- understanding text and voice messages from Telegram
- later: extending functionality through additional independent plugins

The system must be designed as a modular assistant platform, not as a one-off Telegram bot.

Every major capability must be implemented as an independent plugin-like module with a clear interface, isolated business logic, typed input/output schemas, and provider-specific adapters.

---

## 2. Core Product Principles

### 2.1 Assistant-first UX

The main user interface is natural conversation through Telegram.

The user must be able to interact with KhapAI using both text and voice messages.

Examples:

- "Remind me tomorrow at 10 to pay rent"
- "Create a note with ideas for KhapAI"
- "Schedule a meeting with Ivan next Friday at 15:00"
- "Add this to my todo list"
- voice message: "Напомни мне вечером купить корм для собаки"
- voice message: "Запиши в заметки идею: добавить плагин расходов"

The assistant must understand intent, extract structured data, confirm unclear requests, and execute the correct plugin.

### 2.2 Minimal friction

The assistant should prefer practical integrations that work reliably over complex platform-specific solutions.

Preferred initial providers:

- Google Calendar for calendar events
- Google Tasks or Todoist for reminders
- Notion, Google Docs, or Markdown/private storage for notes
- Apple Reminders / Apple Notes only through a reliable bridge such as Apple Shortcuts, CalDAV, or a stable n8n-compatible workflow

Apple integrations are allowed, but they must not block the MVP if Google-based or Notion-based providers are easier and more reliable.

### 2.3 Extensibility by default

New capabilities must be added as independent plugins.

A new plugin must not require rewriting:

- Telegram bot logic
- OpenAI integration
- assistant core
- existing plugins
- provider adapters from other plugins
- n8n MCP integration

Examples of future plugins:

- reminders
- notes
- calendar
- contacts
- email
- finance
- travel
- health
- household
- web-search
- expenses
- documents

### 2.4 Safe execution

The assistant must not silently perform sensitive, destructive, or externally visible actions.

The assistant must ask for confirmation before:

- deleting data
- sending messages or emails
- creating calendar events with invited guests
- modifying many records
- sharing data with another person
- performing financial, legal, or irreversible actions
- calling external APIs with unclear parameters

Creating a private reminder, private note, or private calendar block may be executed directly when the extracted intent is clear.

---

## 3. Recommended Technology Stack

### 3.1 Language

The project must use TypeScript.

TypeScript must be strict.

JavaScript files should be avoided unless they are configuration files where TypeScript is impractical.

### 3.2 Runtime

The backend must use Node.js.

Recommended stack:

- Node.js
- TypeScript
- pnpm
- Fastify or Hono for HTTP API
- Telegraf or grammY for Telegram bot integration
- Zod for validation
- OpenAI API for assistant intelligence and audio transcription
- n8n MCP for workflow/tool integration
- typed HTTP/webhook adapters only as fallback
- Vitest for tests

### 3.3 Backend Framework

For a small but scalable project, prefer:

- Fastify if the project needs a classic backend server
- Hono if the project may later run on serverless or edge environments

Avoid large frameworks unless the project clearly grows into that complexity.

### 3.4 AI Integration

OpenAI must be accessed through a dedicated AI service layer.

Application code must not call the OpenAI SDK directly from random places.

All AI interactions must go through:

```txt
src/core/ai
```

This module is responsible for:

- model selection
- system prompts
- tool definitions
- structured output parsing
- voice transcription
- retries
- logging
- error normalization
- validation handoff

### 3.5 Voice Integration

Telegram voice messages must be supported through a dedicated voice processing layer.

Voice flow:

```txt
Telegram voice message
  → Telegram voice adapter downloads audio
  → Voice service transcribes audio using OpenAI
  → Transcribed text is passed to Assistant Core
  → Assistant Core processes it exactly like a text message
```

Voice transcription must be isolated from assistant intent handling.

The assistant core must receive normalized text input regardless of whether the original message was text or voice.

### 3.6 Automation Layer: n8n via MCP

n8n must be treated as the preferred automation/tool integration platform.

The preferred integration method is MCP.

KhapAI should connect to n8n as an MCP client and call exposed n8n workflows/tools through MCP.

The backend must not hardcode business workflows directly into Telegram handlers or assistant core logic.

Correct responsibility split:

```txt
KhapAI backend:
- receives Telegram messages
- handles text and voice inputs
- transcribes voice to text
- understands user intent
- validates structured data
- decides which plugin/tool to execute
- stores internal state
- calls plugin handlers
- calls n8n MCP tools through typed adapters
- returns normalized responses to Telegram

n8n:
- exposes selected workflows/tools through MCP
- connects to external services
- performs provider-specific automation
- returns normalized results
```

MCP is preferred because it allows the assistant/backend to discover and call exposed n8n workflows/tools through a standardized interface.

Direct n8n webhooks are allowed only as a fallback when:

- MCP is unavailable in the deployment environment
- a specific workflow cannot be exposed through MCP
- latency or operational constraints require a direct webhook
- there is a deliberate and documented technical reason

Even when direct webhooks are used, they must be wrapped in typed provider adapters.

---

## 4. High-Level Architecture

The system must follow this flow:

```txt
Telegram User
  ↓
Telegram Channel Adapter
  ↓
Input Normalization Layer
  ↓
Voice Transcription Service, if needed
  ↓
Assistant Core
  ↓
OpenAI Intent / Tool Selection
  ↓
Plugin Registry
  ↓
Plugin Handler
  ↓
Provider Adapter
  ↓
n8n MCP Client / Fallback Webhook / External API
  ↓
Provider Result
  ↓
Assistant Response
  ↓
Telegram User
```

---

## 5. Required Architectural Layers

Recommended structure:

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
        google-tasks.adapter.ts
        todoist.adapter.ts
        apple-shortcuts.adapter.ts

    notes/
      notes.plugin.ts
      notes.schema.ts
      notes.service.ts
      providers/
        notes-provider.interface.ts
        n8n-mcp-notes.adapter.ts
        n8n-webhook-notes.adapter.ts
        notion.adapter.ts
        google-docs.adapter.ts
        markdown.adapter.ts

    calendar/
      calendar.plugin.ts
      calendar.schema.ts
      calendar.service.ts
      providers/
        calendar-provider.interface.ts
        n8n-mcp-calendar.adapter.ts
        n8n-webhook-calendar.adapter.ts
        google-calendar.adapter.ts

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

---

## 6. Plugin Architecture

### 6.1 Plugin Definition

Every assistant capability must be implemented as a plugin.

A plugin must expose:

- unique name
- description
- supported intent/tool name
- input schema
- execution handler
- confirmation policy
- provider adapters

Example plugin contract:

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

### 6.2 Plugin Isolation

Plugins must not directly depend on each other.

Bad:

```ts
calendarPlugin directly imports remindersPlugin
```

Good:

```ts
calendarPlugin asks pluginRegistry to execute "reminders.create"
```

### 6.3 Provider Adapters

Provider-specific code must be isolated behind adapters.

Example:

```txt
plugins/reminders/providers/n8n-mcp-reminders.adapter.ts
plugins/reminders/providers/n8n-webhook-reminders.adapter.ts
plugins/reminders/providers/google-tasks.adapter.ts
plugins/reminders/providers/todoist.adapter.ts
plugins/reminders/providers/apple-shortcuts.adapter.ts
```

The plugin service must not know low-level provider details.

Good:

```ts
await remindersProvider.createReminder(input);
```

Bad:

```ts
await fetch("https://n8n.example.com/webhook/google-tasks-create-reminder", ...)
```

inside the main plugin logic.

### 6.4 n8n MCP as Provider Adapter

n8n MCP integrations must be wrapped as typed adapters.

Every n8n MCP tool call must have:

- typed request schema
- typed response schema
- timeout
- retry policy if needed
- error normalization
- safe logging without sensitive data
- stable mapping between plugin operation and n8n tool/workflow name

Example adapter names:

```txt
N8nMcpRemindersAdapter
N8nMcpNotesAdapter
N8nMcpCalendarAdapter
```

MCP tool names should be stable and explicit.

Example MCP-exposed n8n workflow names:

```txt
khapai_reminders_google_tasks_create
khapai_notes_notion_create
khapai_calendar_google_create_event
```

---

## 7. Initial Plugins

## 7.1 Reminders Plugin

The reminders plugin creates reminders or tasks.

Initial provider preference:

1. n8n MCP workflow backed by Google Tasks
2. n8n MCP workflow backed by Todoist
3. Google Tasks direct API
4. Todoist direct API
5. Apple Reminders through Apple Shortcuts, CalDAV, or another reliable bridge

The plugin must support:

- title
- optional description
- due date
- due time
- timezone
- priority if supported by provider
- source message
- source input type: text or voice
- provider metadata

Example user messages:

```txt
Remind me tomorrow at 10 to call the landlord.
Add a reminder to pay rent on Friday.
Напомни мне вечером купить корм для собаки.
```

Required states:

- created
- failed
- needs clarification
- needs confirmation

The assistant must clarify when date or time is ambiguous.

---

## 7.2 Notes Plugin

The notes plugin creates and optionally organizes notes.

Initial provider preference:

1. n8n MCP workflow backed by Notion
2. n8n MCP workflow backed by Google Docs
3. local Markdown/private storage
4. Apple Notes only through a reliable bridge, such as Shortcuts-based automation

The plugin must support:

- note title
- note body
- optional tags
- optional folder/category
- source message
- source input type: text or voice
- provider metadata

Example user messages:

```txt
Create a note: ideas for KhapAI plugins.
Save this as a note.
Запиши в заметки: купить билеты, проверить документы, зарядить powerbank.
```

The notes plugin must not mix notes with reminders.

If the user says "write this down", the assistant must infer whether it is a note or reminder based on context.

When unclear, ask a short clarification.

---

## 7.3 Calendar Plugin

The calendar plugin creates calendar events.

Initial provider preference:

1. n8n MCP workflow backed by Google Calendar
2. Google Calendar direct API
3. Apple Calendar through CalDAV or n8n-compatible bridge

The plugin must support:

- event title
- start date/time
- end date/time or duration
- timezone
- attendees
- location
- video meeting link if supported
- description
- recurrence if clearly requested
- source message
- source input type: text or voice

Creating an event with attendees requires confirmation before sending invites.

Creating a private calendar block without attendees may be executed directly if all required fields are clear.

Example user messages:

```txt
Schedule a meeting with Alex tomorrow at 14:00.
Create a calendar event: gym at 19:00 today.
Поставь мит с Иваном на пятницу в 15:00 на час.
```

---

## 8. Input Handling

All incoming user input must be normalized before it reaches the Assistant Core.

Supported input types:

- Telegram text message
- Telegram voice message

Normalized input shape:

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

For text messages:

- `text` is the original message text.

For voice messages:

- audio must be downloaded by Telegram adapter
- audio must be transcribed by the transcription service
- `text` must contain the transcription result
- original audio should not be stored unless explicitly needed and configured

The assistant core must not care whether the input was originally text or voice.

---

## 9. Intent Handling

The assistant must extract structured intent before executing tools.

The assistant must not rely only on raw free-form text for execution.

Every tool call must be validated with Zod before execution.

Example intent structure:

```ts
type AssistantIntent =
  | {
      type: "reminder.create";
      payload: CreateReminderInput;
    }
  | {
      type: "note.create";
      payload: CreateNoteInput;
    }
  | {
      type: "calendar.createEvent";
      payload: CreateCalendarEventInput;
    };
```

If intent confidence is low, the assistant must ask a clarifying question.

---

## 10. Date and Time Rules

The system must handle dates and times carefully.

All date/time parsing must consider:

- user timezone
- relative dates
- locale
- original message language
- missing date
- missing time
- ambiguous expressions

Default timezone should be configurable per user.

Initial default timezone:

```txt
Europe/Belgrade
```

Examples:

```txt
tomorrow at 10
next Friday
сегодня вечером
через 2 часа
на следующей неделе
```

The assistant must store normalized dates internally in ISO format.

The original human-readable phrase should also be stored for debugging.

---

## 11. Data Storage

The app must store minimum required internal state.

Recommended database:

- SQLite for local MVP
- PostgreSQL when deployed permanently

Required storage entities:

```txt
users
provider_connections
conversation_messages
plugin_executions
assistant_actions
voice_transcriptions
mcp_tool_executions
```

The system may store:

- Telegram user ID
- user timezone
- connected providers
- plugin execution history
- action status
- external provider IDs
- sanitized transcription text
- MCP tool call metadata
- errors useful for debugging

The system must not store unnecessary sensitive content.

Audio files from Telegram voice messages should not be permanently stored by default.

---

## 12. Security and Privacy

### 12.1 Secrets

Secrets must never be hardcoded.

Use environment variables for:

- Telegram bot token
- OpenAI API key
- n8n MCP server URL
- n8n MCP access token or OAuth credentials
- fallback n8n webhook secrets
- provider credentials
- database URL

Required `.env` example:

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

### 12.2 Logging

Logs must not contain:

- OpenAI API key
- Telegram bot token
- OAuth tokens
- n8n MCP access token
- n8n webhook secrets
- full private notes unless explicitly needed in local development
- sensitive personal data
- provider access tokens
- raw audio files
- full voice transcription in production unless explicitly configured

Logs may contain:

- plugin name
- action type
- execution status
- error code
- provider name
- MCP tool name
- sanitized input summary

### 12.3 External Actions

The assistant must confirm risky actions.

Examples requiring confirmation:

- sending calendar invites
- deleting reminders
- deleting notes
- updating many records
- sending emails or messages
- sharing data with other people

---

## 13. Error Handling

All errors must be normalized.

Do not expose raw provider errors directly to the user.

Use application-level error codes.

Example:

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

User-facing error messages must be short and clear.

Example:

```txt
Не получилось создать напоминание: сервис задач сейчас недоступен. Попробуй ещё раз позже.
```

Example for voice:

```txt
Не смог разобрать голосовое. Можешь повторить или написать текстом?
```

---

## 14. Testing Rules

Core logic must be testable without Telegram, OpenAI, or n8n.

Required test areas:

- input normalization
- voice transcription flow with mocked OpenAI response
- intent parsing
- plugin registry
- plugin input validation
- date/time normalization
- provider adapter contracts
- n8n MCP adapter behavior
- confirmation policy
- error normalization

Recommended tools:

- Vitest
- tsx
- MSW or fetch mocks for provider calls

The project must not rely only on manual Telegram testing.

---

## 15. Code Quality Rules

### 15.1 TypeScript

TypeScript must be strict.

Avoid `any`.

If `any` is unavoidable, it must be isolated and justified.

Use `unknown` for external data before validation.

All external inputs must be validated with Zod.

### 15.2 Naming

Use clear domain names.

Good:

```txt
CreateReminderInput
CalendarEventProvider
NotesPlugin
PluginExecutionContext
VoiceTranscriptionService
TelegramVoiceAdapter
N8nMcpClient
N8nMcpRemindersAdapter
```

Bad:

```txt
Data
Handler
DoThing
Utils2
```

### 15.3 Functions

Functions must be small and focused.

A function should do one thing.

Avoid large procedural files with mixed concerns.

### 15.4 Dependencies

New dependencies must be justified.

Do not add libraries for simple utilities that can be implemented safely in a few lines.

Do not introduce a large framework unless the project clearly needs it.

---

## 16. API Design

Internal APIs must be typed.

External provider responses must be transformed into internal domain models.

Do not leak provider-specific response shapes into the assistant core.

Good:

```ts
type Reminder = {
  id: string;
  title: string;
  dueAt?: string;
  provider: "google-tasks" | "todoist" | "apple-reminders" | "n8n-mcp";
};
```

Bad:

```ts
type Reminder = GoogleTasksApiResponse;
```

---

## 17. Telegram Bot Rules

Telegram is a channel adapter.

Telegram-specific logic must not be mixed with assistant core logic.

The Telegram layer is responsible for:

- receiving messages
- identifying Telegram user
- downloading voice messages
- sending replies
- formatting messages for Telegram
- handling Telegram-specific errors

The assistant core is responsible for:

- receiving normalized text input
- understanding user intent
- selecting tools
- executing plugins
- returning normalized response objects

---

## 18. OpenAI Tool Calling Rules

The OpenAI layer must expose available plugins as tool definitions.

Tool schemas must be generated from or aligned with Zod schemas.

The assistant must never execute tool arguments without validation.

The assistant must handle:

- invalid tool arguments
- missing required fields
- multiple possible intents
- ambiguous dates
- transcription errors
- provider failures
- user cancellation

---

## 19. n8n MCP Integration Rules

n8n workflows/tools must be treated as external provider capabilities exposed through MCP.

Each MCP-exposed n8n workflow/tool must have:

- stable tool/workflow name
- clear human-readable description
- stable input schema
- stable output schema
- explicit error shape
- authentication handled outside business logic
- access explicitly enabled in n8n
- no accidental exposure of unrelated workflows

Example n8n MCP tools:

```txt
khapai_reminders_google_tasks_create
khapai_notes_notion_create
khapai_calendar_google_create_event
```

The backend must not depend on visual workflow implementation details.

The backend should only depend on the typed contract of the exposed MCP tool.

Recommended internal abstraction:

```ts
export interface McpClient {
  listTools(): Promise<McpToolDefinition[]>;
  callTool<TInput, TResult>(
    toolName: string,
    input: TInput
  ): Promise<TResult>;
}
```

Recommended n8n MCP client responsibilities:

- connect to n8n MCP server
- authenticate with access token or OAuth
- list available tools if needed
- call a specific tool
- validate raw result
- normalize errors
- log sanitized metadata

Plugins should not call the low-level MCP client directly unless there is a dedicated adapter.

Good:

```ts
await calendarProvider.createEvent(input);
```

where `calendarProvider` is implemented by:

```txt
N8nMcpCalendarAdapter
```

Bad:

```ts
await mcpClient.callTool("khapai_calendar_google_create_event", rawInput);
```

inside assistant core or Telegram handler.

---

## 20. n8n Webhook Fallback Rules

Direct n8n webhooks are allowed only as fallback.

Fallback must be documented per adapter.

Webhook adapters must have:

- request schema
- response schema
- timeout
- normalized error handling
- no sensitive logs
- secret validation

Webhook adapters must follow the same plugin/provider boundary rules as MCP adapters.

---

## 21. Deployment Principles

The MVP should be easy to run locally.

Minimum local command set:

```bash
pnpm install
pnpm dev
pnpm test
pnpm lint
pnpm typecheck
```

The app must fail fast when required environment variables are missing.

Deployment should support:

- Docker
- simple VPS deployment
- later migration to managed hosting

---

## 22. Definition of Done

A feature is done only when:

- it is implemented as a plugin or adapter when applicable
- inputs are validated
- errors are normalized
- user-facing messages are clear
- sensitive data is not logged
- basic tests are added
- typecheck passes
- lint passes
- provider-specific logic is isolated
- voice input is supported when relevant
- n8n MCP integration is typed when used
- fallback webhook usage is documented when used
- documentation is updated if architecture changes

---

## 23. Governance

This constitution has priority over individual implementation prompts.

If a requested implementation conflicts with this constitution, the conflict must be explicitly reported before implementation.

Exceptions are allowed only when:

- the reason is documented
- the tradeoff is clear
- the change does not silently break architecture boundaries

This constitution should evolve as the project grows, but changes must be intentional.

---

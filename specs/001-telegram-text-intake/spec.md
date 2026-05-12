# Feature Specification: Telegram Text Intake

**Feature Branch**: `001-telegram-text-intake`
**Created**: 2026-05-12
**Status**: Draft
**Input**: User description: "Text-only Telegram intake: a Telegram user sends a text message to the KhapAI bot and receives a conversational text response from the assistant. Foundational request/response loop. Voice and business plugins (reminders/notes/calendar) are out of scope."

## User Scenarios & Testing

### User Story 1 - First conversational exchange (Priority: P1)

A person opens KhapAI in their Telegram client and sends a text message. The bot
recognizes them as a user (first message acts as implicit onboarding — no `/start`
ritual required), processes the message, and replies with a relevant conversational
response. The user can continue sending messages and gets a response each time.

**Why this priority**: This is the entire reason the project exists in user-visible
form. Without this, KhapAI is invisible to the user; with it, the user has a working
assistant they can talk to. Every later capability (reminders, notes, calendar, voice)
extends this loop. It is the MVP.

**Independent Test**: Send any text message to the KhapAI bot from any Telegram
account; verify a textual reply arrives in the same chat within the latency target
defined in Success Criteria, and that the reply is a coherent response to the message
content. Repeat 3–5 times with varied messages; each message must produce its own reply.

**Acceptance Scenarios**:

1. **Given** a Telegram user who has never messaged the bot before, **When** they send
   a non-empty text message, **Then** they receive a textual reply in the same chat
   without being required to run any setup command first.
2. **Given** a Telegram user who has messaged the bot before, **When** they send a new
   text message, **Then** they receive a textual reply in the same chat.
3. **Given** a user sends two messages in quick succession, **When** the bot processes
   them, **Then** each message receives its own distinct reply (no silent drops).
4. **Given** a user sends a message in Russian, **When** the bot replies, **Then** the
   reply is in Russian by default.
5. **Given** a user sends a message in English, **When** the bot replies, **Then** the
   reply is in English (the bot adapts to the user's input language for that message).

---

### User Story 2 - Graceful handling when the assistant is unavailable (Priority: P2)

A user sends a text message while the underlying AI service (or any other downstream
dependency required to produce a reply) is temporarily unavailable. Instead of silence,
a crash, or a wall of technical text, the user receives a short, friendly message
explaining that the assistant is temporarily unavailable and asking them to try again
later.

**Why this priority**: Trust is destroyed by silent failure. Even before any business
capability exists, the bot must feel reliable. This story is what separates a
production-grade MVP from a demo.

**Independent Test**: Simulate unavailability of the AI service (or any required
dependency), send a text message to the bot, and verify a short user-friendly reply
appears in the chat within the failure-mode latency target — and that the reply
contains no provider stack traces, error codes intended for engineers, or secrets.

**Acceptance Scenarios**:

1. **Given** the AI service is unreachable, **When** a user sends a text message,
   **Then** they receive a short user-friendly message indicating the assistant is
   temporarily unavailable, in their input language.
2. **Given** the AI service times out on a request, **When** the timeout elapses,
   **Then** the user receives the same kind of short user-friendly message within
   the failure-mode latency target.
3. **Given** any failure happens, **When** the user-facing reply is composed, **Then**
   it MUST NOT contain raw provider error messages, stack traces, secret tokens, or
   internal identifiers.
4. **Given** the AI service recovers, **When** the user sends a new message after
   recovery, **Then** the bot responds normally again with no manual intervention.

---

### User Story 3 - Polite handling of unsupported input types (Priority: P3)

A user sends something other than a plain text message — a voice memo, an image, a
sticker, a file, a poll, etc. The bot acknowledges the message politely and tells the
user that only text is supported in the current version, optionally hinting that voice
will be added later.

**Why this priority**: Telegram users routinely send mixed media. Without this handling,
unsupported inputs would be silently dropped (bad UX) or produce confusing replies. It
is not strictly required for the first text round-trip to succeed, hence P3.

**Independent Test**: Send a voice message, an image, a sticker, and a file to the bot
from a Telegram client; verify each one produces a single short reply explaining that
only text is supported right now, without the bot crashing or producing duplicate
responses.

**Acceptance Scenarios**:

1. **Given** a user sends a voice message, **When** the bot receives it, **Then** they
   receive a short reply explaining that voice support is not available yet and that
   they can write the message as text in the meantime.
2. **Given** a user sends an image, sticker, file, or any other non-text payload,
   **When** the bot receives it, **Then** they receive a short reply explaining that
   only text input is supported in this version.
3. **Given** a user sends a message that contains both text and an attachment, **When**
   the bot processes it, **Then** the bot replies to the text part normally and does
   not error out on the attachment.

---

### Edge Cases

- **Empty or whitespace-only message**: the bot replies with a one-line prompt asking
  for a meaningful message rather than calling downstream services with empty input.
- **Extremely long messages** (exceeding the AI service or Telegram message-size
  limits): the bot replies with a short message asking the user to shorten the input,
  rather than failing silently or producing a truncated, misleading answer.
- **Rapid back-to-back messages** from the same user: every message MUST eventually
  receive a reply; no silent drops. Replies MAY arrive out of order with respect to
  request order, but every distinct message must be answered.
- **Bot restart mid-conversation**: in-flight messages MAY be lost, but any message
  received after restart MUST be answered normally. The user does not need to redo any
  setup after a restart.
- **Configuration missing on startup** (bot token / AI credentials absent or invalid):
  the bot MUST refuse to start and surface a clear operator-facing error; users sending
  messages while the bot is down see no reply (this is acceptable because no false
  promises were made), and the operator gets a fail-fast signal.
- **Bot mentioned in a group chat vs. direct message**: this feature targets direct
  (1:1) chats only. Group-chat behavior is out of scope and may be added later.
- **Telegram-side rate limiting** of outbound replies: the bot MUST not crash; replies
  MAY be slightly delayed under heavy throughput.

## Requirements

### Functional Requirements

- **FR-001**: System MUST accept text messages sent to the KhapAI bot via Telegram
  direct (1:1) chats from any Telegram user.
- **FR-002**: System MUST identify the sender by their Telegram user ID and treat the
  first message from a new user as implicit onboarding (no `/start` command required).
- **FR-003**: System MUST treat each incoming text message as conversational input;
  message formatting (plain text, markdown-like syntax, emoji) MUST NOT block
  processing.
- **FR-004**: System MUST produce a coherent textual response for every well-formed
  text message it accepts.
- **FR-005**: System MUST send the response back to the same Telegram chat the message
  originated from.
- **FR-006**: System MUST reply within the latency targets defined in Success Criteria
  under normal operating conditions.
- **FR-007**: System MUST reply with a short, user-friendly, language-matched message
  when the assistant cannot produce a response (downstream unavailable, timeout, or
  other recoverable failure).
- **FR-008**: System MUST detect empty or whitespace-only messages and reply with a
  one-line prompt asking for content, without invoking any downstream AI request.
- **FR-009**: System MUST detect inputs that exceed safe size limits and reply asking
  the user to shorten the message, without sending the oversized payload downstream.
- **FR-010**: System MUST politely acknowledge unsupported input types (voice, image,
  sticker, file, poll, etc.) with a short text reply explaining that only text is
  supported in this version.
- **FR-011**: System MUST NOT execute any business action (creating reminders, notes,
  calendar events, sending messages on behalf of the user, etc.) in this feature; only
  conversational replies are produced.
- **FR-012**: System MUST persist minimal per-user state (at least: stable internal
  user identifier and the timestamp the user was first seen) so the same Telegram user
  is recognised across messages.
- **FR-013**: System MUST surface no secrets, no raw message bodies, no provider error
  details, and no personal data beyond an internal user identifier in any operator-
  visible log or monitoring output.
- **FR-014**: System MUST fail-fast at startup if required configuration is missing or
  invalid; users sending messages while the service is down receive no reply (and the
  operator gets a clear error).
- **FR-015**: System MUST reply in the same human language as the user's most recent
  message when that language is reasonably detectable; default to Russian when the
  language is unclear.

### Key Entities

- **User**: A person interacting with KhapAI through a Telegram client. Identified by
  their Telegram user ID, mapped to a stable internal identifier. Has at least:
  internal user identifier, Telegram user ID, first-seen timestamp.
- **Incoming Message**: A single text message a user sends to the bot. Has at least:
  internal user identifier of the sender, message body, received-at timestamp,
  detected input language (best effort).
- **Assistant Reply**: A single text response the bot sends back. Has at least:
  internal user identifier of the recipient, reply body, sent-at timestamp, status
  (delivered / failed). The reply is the user-visible outcome of processing one
  incoming message.

## Success Criteria

### Measurable Outcomes

- **SC-001**: 95% of successful text exchanges complete (user-sent → user-visible
  reply) in under 5 seconds under normal load.
- **SC-002**: 100% of text messages received result in a textual reply or a textual
  short error — no silent drops, no infinite hangs.
- **SC-003**: 100% of *fast-fail* replies (downstream unavailable detected via HTTP
  4xx/5xx, network unreachable, oversize input, empty input, malformed provider
  response) are delivered to the user within 5 seconds of message receipt.
- **SC-003a**: 100% of *slow-fail* replies (upstream provider request timeout) are
  delivered to the user within the configured provider-request timeout plus a
  5-second processing budget. With the default timeout of 25 seconds this means
  within 30 seconds of message receipt. Rationale: a healthy `gpt-4o-mini` call
  normally completes within 1–4 seconds; the timeout exists only as a safety net
  for pathological hangs, and forcing a 5-second hard cap on the call itself
  would cause excessive false-positive timeouts on legitimate slow responses
  (analyzed in `research.md` §14).
- **SC-004**: 0 log entries (sampled across a 24-hour soak run) contain raw message
  bodies, raw reply bodies, secrets, OAuth tokens, or provider stack traces.
- **SC-005**: A first-time Telegram user can send their first useful message and get a
  response without running any prior command (no required `/start`, `/register`,
  `/login`, etc.).
- **SC-006**: 100% of empty or whitespace-only messages are rejected with a one-line
  prompt within 1 second.
- **SC-007**: 100% of voice / image / sticker / file inputs receive a single short
  text acknowledgement explaining the current limitation.
- **SC-008**: When the assistant is replying to a Russian message, the reply is in
  Russian in at least 95% of cases; similarly for English when the input is English.

## Assumptions

- Users interact via a standard Telegram client; the bot is reachable on the public
  Telegram network and KhapAI provides valid bot credentials at deploy time.
- Initial language support targets Russian and English; other languages are not in
  scope for measured outcomes but MUST NOT crash the bot.
- Default user timezone is `Europe/Belgrade` for any timestamping done in this
  feature; per-user timezone configuration is out of scope here and will be added in a
  later feature that needs it.
- This feature is **stateless across messages**: the bot does not need conversational
  memory beyond what is required to recognise the user. Multi-turn conversational
  context (remembering the previous message body / topic) is out of scope and may be
  added in a later feature.
- Group chats, channel posts, inline mode, and forwarded messages are out of scope for
  this feature.
- Business capabilities (creating reminders, notes, calendar events; sending messages
  on the user's behalf; searching the web; etc.) are explicitly out of scope and will
  be added through later, plugin-shaped features.
- Voice message support is explicitly out of scope; it is a separate planned feature.
- Operator-side observability (metrics dashboards, alerting) is out of scope at the
  spec level; this feature only commits to producing sanitized log lines suitable for
  later observability work.

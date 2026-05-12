import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pino } from "pino";
import type { Telegraf } from "telegraf";
import { createUsersRepository } from "../../src/core/storage/repositories/users.repository.js";
import { createAssistantService } from "../../src/core/assistant/assistant.service.js";
import { registerTelegramHandlers } from "../../src/channels/telegram/telegram.adapter.js";
import type { ReplySender } from "../../src/channels/telegram/reply-sender.js";

const TIMEZONE = "Europe/Belgrade";

type Handler = (ctx: unknown) => Promise<void>;
type FilterFn = (update: unknown) => boolean;

interface RegisteredHandler {
  filter: FilterFn;
  handler: Handler;
}

function makeFakeBot() {
  const registered: RegisteredHandler[] = [];
  const fakeBot = {
    on: (filter: FilterFn, handler: Handler): void => {
      registered.push({ filter, handler });
    },
    telegram: { sendMessage: vi.fn(async () => undefined) },
  };
  return {
    bot: fakeBot as unknown as Telegraf,
    registered,
    handlerFor: (inputType: string): Handler | undefined => {
      const probe = { message: { [inputType]: {} } };
      return registered.find((r) => r.filter(probe))?.handler;
    },
  };
}

function makeFakeReplySender() {
  const sent: { chatId: number; text: string }[] = [];
  const replySender: ReplySender = {
    async send(chatId: number, text: string): Promise<void> {
      sent.push({ chatId, text });
    },
  };
  return { replySender, sent };
}

const UNSUPPORTED_INPUT_TYPES = [
  "voice",
  "audio",
  "photo",
  "sticker",
  "document",
  "video",
  "animation",
  "poll",
  "contact",
  "location",
  "video_note",
  "dice",
  "venue",
] as const;

describe("Unsupported input types (US3)", () => {
  let tmpDir: string;
  let db: Database.Database;
  let chatSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "khapai-us3-"));
    const dbPath = join(tmpDir, "users.sqlite");
    db = new Database(dbPath);
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id              TEXT PRIMARY KEY,
        telegram_user_id INTEGER NOT NULL UNIQUE,
        first_seen_at   TEXT NOT NULL,
        last_seen_at    TEXT NOT NULL,
        timezone        TEXT NOT NULL DEFAULT 'Europe/Belgrade',
        language_hint   TEXT CHECK (language_hint IN ('ru','en') OR language_hint IS NULL)
      );
    `);
    chatSpy = vi.fn(async () => ({ text: "should not run", modelUsed: "x" }));
  });

  afterEach(() => {
    db.close();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  for (const inputType of UNSUPPORTED_INPUT_TYPES) {
    it(`sends a single unsupported-input reply for ${inputType} without invoking OpenAI`, async () => {
      const repo = createUsersRepository(db);
      const assistant = createAssistantService({
        openai: { chat: chatSpy },
        defaultTimezone: TIMEZONE,
      });
      const { bot, handlerFor } = makeFakeBot();
      const { replySender, sent } = makeFakeReplySender();

      registerTelegramHandlers({
        bot,
        logger: pino({ level: "silent" }),
        assistant,
        usersRepository: repo,
        replySender,
        defaultTimezone: TIMEZONE,
      });

      const handler = handlerFor(inputType);
      expect(handler, `expected handler registered for ${inputType}`).toBeDefined();
      if (!handler) return;

      await handler({
        chat: { id: 555 },
        from: { id: 4242 },
        message: { message_id: 7, [inputType]: {} },
      });

      expect(chatSpy).not.toHaveBeenCalled();
      expect(sent).toHaveLength(1);
      expect(sent[0]?.text).toMatch(/только текст|only text/i);

      const count = db
        .prepare<[], { c: number }>("SELECT COUNT(*) AS c FROM users")
        .get();
      expect(count?.c).toBe(1);
    });
  }
});

describe("Text-with-caption (US3 acceptance scenario 3)", () => {
  let tmpDir: string;
  let db: Database.Database;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "khapai-us3-caption-"));
    const dbPath = join(tmpDir, "users.sqlite");
    db = new Database(dbPath);
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id              TEXT PRIMARY KEY,
        telegram_user_id INTEGER NOT NULL UNIQUE,
        first_seen_at   TEXT NOT NULL,
        last_seen_at    TEXT NOT NULL,
        timezone        TEXT NOT NULL DEFAULT 'Europe/Belgrade',
        language_hint   TEXT CHECK (language_hint IN ('ru','en') OR language_hint IS NULL)
      );
    `);
  });

  afterEach(() => {
    db.close();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it("runs the text path on a photo caption and does not also send 'unsupported'", async () => {
    const repo = createUsersRepository(db);
    const chatSpy = vi.fn(async () => ({
      text: "Понял, это про фото.",
      modelUsed: "gpt-4o-mini",
    }));
    const assistant = createAssistantService({
      openai: { chat: chatSpy },
      defaultTimezone: TIMEZONE,
    });
    const { bot, handlerFor } = makeFakeBot();
    const { replySender, sent } = makeFakeReplySender();

    registerTelegramHandlers({
      bot,
      logger: pino({ level: "silent" }),
      assistant,
      usersRepository: repo,
      replySender,
      defaultTimezone: TIMEZONE,
    });

    const photoHandler = handlerFor("photo");
    expect(photoHandler).toBeDefined();
    if (!photoHandler) return;

    await photoHandler({
      chat: { id: 777 },
      from: { id: 8888 },
      message: {
        message_id: 9,
        photo: [{ file_id: "AgAD..." }],
        caption: "Привет, опиши это фото пожалуйста",
      },
    });

    expect(chatSpy).toHaveBeenCalledTimes(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toBe("Понял, это про фото.");
  });

  it("falls back to unsupported when photo has no caption", async () => {
    const repo = createUsersRepository(db);
    const chatSpy = vi.fn();
    const assistant = createAssistantService({
      openai: { chat: chatSpy as never },
      defaultTimezone: TIMEZONE,
    });
    const { bot, handlerFor } = makeFakeBot();
    const { replySender, sent } = makeFakeReplySender();

    registerTelegramHandlers({
      bot,
      logger: pino({ level: "silent" }),
      assistant,
      usersRepository: repo,
      replySender,
      defaultTimezone: TIMEZONE,
    });

    const photoHandler = handlerFor("photo");
    if (!photoHandler) return;

    await photoHandler({
      chat: { id: 778 },
      from: { id: 8889 },
      message: {
        message_id: 10,
        photo: [{ file_id: "AgAD..." }],
      },
    });

    expect(chatSpy).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toMatch(/только текст|only text/i);
  });
});

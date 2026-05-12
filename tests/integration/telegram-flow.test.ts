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

type TextHandler = (ctx: unknown) => Promise<void>;
type FilterFn = (update: unknown) => boolean;

interface RegisteredHandler {
  filter: FilterFn;
  handler: TextHandler;
}

function makeFakeBot() {
  const registered: RegisteredHandler[] = [];
  const fakeBot = {
    on: (filter: FilterFn, handler: TextHandler): void => {
      registered.push({ filter, handler });
    },
    telegram: {
      sendMessage: vi.fn(async () => undefined),
    },
  };
  return {
    bot: fakeBot as unknown as Telegraf,
    handlerFor: (inputType: string): TextHandler | undefined => {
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

describe("Telegram text flow integration", () => {
  let tmpDir: string;
  let db: Database.Database;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "khapai-flow-"));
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

  it("delivers a reply for a new user text message and creates a user row", async () => {
    const repo = createUsersRepository(db);
    const assistant = createAssistantService({
      openai: {
        chat: async () => ({
          text: "Привет! Чем могу помочь?",
          modelUsed: "gpt-4o-mini",
        }),
      },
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

    const handler = handlerFor("text");
    if (!handler) {
      throw new Error("text handler was not registered");
    }

    await handler({
      chat: { id: 100 },
      from: { id: 999 },
      message: { text: "Привет", message_id: 1 },
    });

    expect(sent).toHaveLength(1);
    expect(sent[0]?.chatId).toBe(100);
    expect(sent[0]?.text).toBe("Привет! Чем могу помочь?");

    const usersCount = db
      .prepare<[], { c: number }>("SELECT COUNT(*) AS c FROM users")
      .get();
    expect(usersCount?.c).toBe(1);

    const row = db
      .prepare<
        [number],
        { id: string; language_hint: string | null }
      >("SELECT id, language_hint FROM users WHERE telegram_user_id = ?")
      .get(999);
    expect(row?.language_hint).toBe("ru");
  });

  it("sends the empty-input prompt without invoking the assistant for whitespace-only input", async () => {
    const repo = createUsersRepository(db);
    const chatSpy = vi.fn(async () => ({
      text: "never",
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

    const handler = handlerFor("text");
    if (!handler) {
      throw new Error("text handler was not registered");
    }
    await handler({
      chat: { id: 200 },
      from: { id: 1001 },
      message: { text: "    ", message_id: 5 },
    });

    expect(chatSpy).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toMatch(/пустое/i);
  });
});

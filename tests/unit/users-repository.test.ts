import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createUsersRepository } from "../../src/core/storage/repositories/users.repository.js";

const TIMEZONE = "Europe/Belgrade";

describe("UsersRepository (against a temp SQLite file)", () => {
  let tmpDir: string;
  let dbPath: string;
  let db: Database.Database;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "khapai-test-"));
    dbPath = join(tmpDir, "users.sqlite");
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

  it("inserts a new row on first upsert and returns the same id on second upsert", () => {
    const repo = createUsersRepository(db);
    const first = repo.upsertByTelegramUserId({
      telegramUserId: 1001,
      now: new Date("2026-05-12T10:00:00Z"),
      defaultTimezone: TIMEZONE,
    });
    const second = repo.upsertByTelegramUserId({
      telegramUserId: 1001,
      now: new Date("2026-05-12T11:00:00Z"),
      defaultTimezone: TIMEZONE,
    });
    expect(first.id).toBe(second.id);
    expect(first.telegramUserId).toBe(1001);
    expect(first.languageHint).toBeNull();
  });

  it("updateLastSeenAndLanguageHint mutates the right row", () => {
    const repo = createUsersRepository(db);
    const user = repo.upsertByTelegramUserId({
      telegramUserId: 2002,
      now: new Date("2026-05-12T10:00:00Z"),
      defaultTimezone: TIMEZONE,
    });
    repo.updateLastSeenAndLanguageHint(
      user.id,
      "2026-05-12T12:00:00.000Z",
      "ru",
    );
    const fetched = repo.getById(user.id);
    expect(fetched?.lastSeenAt).toBe("2026-05-12T12:00:00.000Z");
    expect(fetched?.languageHint).toBe("ru");
  });

  it("getById returns null for unknown id", () => {
    const repo = createUsersRepository(db);
    expect(repo.getById("00000000-0000-0000-0000-000000000000")).toBeNull();
  });
});

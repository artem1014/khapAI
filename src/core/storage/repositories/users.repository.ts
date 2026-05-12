import { randomUUID } from "node:crypto";
import type { Database as DatabaseInstance } from "better-sqlite3";
import type { LanguageHint, User } from "../../../shared/types/user.js";

interface UserRow {
  id: string;
  telegram_user_id: number;
  first_seen_at: string;
  last_seen_at: string;
  timezone: string;
  language_hint: LanguageHint | null;
}

export interface UpsertByTelegramUserIdInput {
  telegramUserId: number;
  now: Date;
  defaultTimezone: string;
}

export interface UsersRepository {
  upsertByTelegramUserId(input: UpsertByTelegramUserIdInput): User;
  getById(id: string): User | null;
  updateLastSeenAndLanguageHint(
    id: string,
    lastSeenAt: string,
    languageHint: LanguageHint | null,
  ): void;
}

export function createUsersRepository(db: DatabaseInstance): UsersRepository {
  const selectByTelegramId = db.prepare<[number], UserRow>(
    "SELECT id, telegram_user_id, first_seen_at, last_seen_at, timezone, language_hint FROM users WHERE telegram_user_id = ?",
  );
  const selectById = db.prepare<[string], UserRow>(
    "SELECT id, telegram_user_id, first_seen_at, last_seen_at, timezone, language_hint FROM users WHERE id = ?",
  );
  const insertUser = db.prepare(
    "INSERT INTO users (id, telegram_user_id, first_seen_at, last_seen_at, timezone, language_hint) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const updateLastSeen = db.prepare(
    "UPDATE users SET last_seen_at = ?, language_hint = ? WHERE id = ?",
  );

  return {
    upsertByTelegramUserId(input: UpsertByTelegramUserIdInput): User {
      const existing = selectByTelegramId.get(input.telegramUserId);
      if (existing) {
        return rowToUser(existing);
      }
      const id = randomUUID();
      const iso = input.now.toISOString();
      insertUser.run(
        id,
        input.telegramUserId,
        iso,
        iso,
        input.defaultTimezone,
        null,
      );
      return {
        id,
        telegramUserId: input.telegramUserId,
        firstSeenAt: iso,
        lastSeenAt: iso,
        timezone: input.defaultTimezone,
        languageHint: null,
      };
    },
    getById(id: string): User | null {
      const row = selectById.get(id);
      return row ? rowToUser(row) : null;
    },
    updateLastSeenAndLanguageHint(
      id: string,
      lastSeenAt: string,
      languageHint: LanguageHint | null,
    ): void {
      updateLastSeen.run(lastSeenAt, languageHint, id);
    },
  };
}

function rowToUser(row: UserRow): User {
  return {
    id: row.id,
    telegramUserId: row.telegram_user_id,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    timezone: row.timezone,
    languageHint: row.language_hint,
  };
}

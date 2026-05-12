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

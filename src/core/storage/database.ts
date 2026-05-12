import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import type { Database as DatabaseInstance } from "better-sqlite3";
import { type Config, databaseFilePathFromUrl } from "../../app/config.js";
import type { AppLogger } from "../logging/logger.js";

const MIGRATIONS_DIR_NAME = "migrations";

export interface DatabaseHandle {
  db: DatabaseInstance;
  close(): void;
}

export function createDatabase(config: Config, logger: AppLogger): DatabaseHandle {
  const filePath = databaseFilePathFromUrl(config.databaseUrl);
  const db = new Database(filePath);
  db.pragma("journal_mode = WAL");

  runMigrations(db, logger);

  return {
    db,
    close: () => db.close(),
  };
}

function runMigrations(db: DatabaseInstance, logger: AppLogger): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS __migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    db
      .prepare<[], { version: string }>("SELECT version FROM __migrations")
      .all()
      .map((row) => row.version),
  );

  const migrationsDir = locateMigrationsDir();
  const files = readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();

  const insertVersion = db.prepare(
    "INSERT INTO __migrations (version, applied_at) VALUES (?, ?)",
  );

  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    if (applied.has(version)) {
      continue;
    }
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    db.transaction(() => {
      db.exec(sql);
      insertVersion.run(version, new Date().toISOString());
    })();
    logger.info({ migration: version }, "applied migration");
  }
}

function locateMigrationsDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  return resolve(here, MIGRATIONS_DIR_NAME);
}

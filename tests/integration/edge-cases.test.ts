import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pino } from "pino";
import { loadConfig } from "../../src/app/config.js";
import { createDatabase } from "../../src/core/storage/database.js";

describe("Edge cases", () => {
  describe("loadConfig fatal exit", () => {
    const exitSpy = vi.spyOn(process, "exit");
    const stderrSpy = vi.spyOn(process.stderr, "write");

    beforeEach(() => {
      exitSpy.mockImplementation(
        ((_code?: number) => undefined) as unknown as typeof process.exit,
      );
      stderrSpy.mockImplementation(() => true);
    });

    afterEach(() => {
      exitSpy.mockReset();
      stderrSpy.mockReset();
    });

    it("calls process.exit(1) with a structured fatal log when OPENAI_API_KEY is empty", () => {
      expect(() =>
        loadConfig({
          NODE_ENV: "development",
          TELEGRAM_BOT_TOKEN: "12345:abcdef_token",
          OPENAI_API_KEY: "",
        }),
      ).toThrow();
      expect(exitSpy).toHaveBeenCalledWith(1);
      const written = stderrSpy.mock.calls.map((c) => String(c[0])).join("\n");
      const lines = written
        .trim()
        .split("\n")
        .filter((l) => l.length > 0);
      expect(lines.length).toBeGreaterThan(0);
      const firstLine = lines[0];
      if (!firstLine) {
        throw new Error("expected at least one fatal log line");
      }
      const parsed = JSON.parse(firstLine) as {
        level?: string;
        msg?: string;
      };
      expect(parsed.level).toBe("fatal");
      expect(parsed.msg).toBe("config validation failed");
    });
  });

  describe("Temporary SQLite lifecycle", () => {
    let tmpDir: string;

    beforeEach(() => {
      tmpDir = mkdtempSync(join(tmpdir(), "khapai-edge-"));
    });

    afterEach(() => {
      rmSync(tmpDir, { recursive: true, force: true });
    });

    it("creates the SQLite file lazily, applies migrations, and cleans up via close", () => {
      const dbPath = join(tmpDir, "test.sqlite");
      expect(existsSync(dbPath)).toBe(false);

      const handle = createDatabase(
        {
          nodeEnv: "test",
          telegramBotToken: "12345:abcdef_token",
          openaiApiKey: "sk-test",
          databaseUrl: `file:${dbPath}`,
          defaultTimezone: "Europe/Belgrade",
          openaiChatModel: "gpt-4o-mini",
          openaiRequestTimeoutMs: 25000,
          logLevel: "silent",
          logBodies: false,
        },
        pino({ level: "silent" }),
      );

      expect(existsSync(dbPath)).toBe(true);

      const userTableInfo = handle.db
        .prepare<[], { name: string }>(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='users'",
        )
        .get();
      expect(userTableInfo?.name).toBe("users");

      const migrationsRow = handle.db
        .prepare<[], { version: string }>(
          "SELECT version FROM __migrations ORDER BY version",
        )
        .get();
      expect(migrationsRow?.version).toBe("001_users");

      handle.close();
    });

    it("running migrations twice is idempotent (re-open existing file)", () => {
      const dbPath = join(tmpDir, "rerun.sqlite");
      const cfg = {
        nodeEnv: "test" as const,
        telegramBotToken: "12345:abcdef_token",
        openaiApiKey: "sk-test",
        databaseUrl: `file:${dbPath}`,
        defaultTimezone: "Europe/Belgrade",
        openaiChatModel: "gpt-4o-mini",
        openaiRequestTimeoutMs: 25000,
        logLevel: "silent" as const,
        logBodies: false,
      };

      const first = createDatabase(cfg, pino({ level: "silent" }));
      first.close();
      const second = createDatabase(cfg, pino({ level: "silent" }));
      const count = second.db
        .prepare<[], { c: number }>(
          "SELECT COUNT(*) AS c FROM __migrations WHERE version = '001_users'",
        )
        .get();
      expect(count?.c).toBe(1);
      second.close();
    });
  });
});

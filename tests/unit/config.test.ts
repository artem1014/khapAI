import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../../src/app/config.js";

describe("loadConfig", () => {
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

  it("parses a complete environment with defaults applied", () => {
    const config = loadConfig({
      NODE_ENV: "development",
      TELEGRAM_BOT_TOKEN: "12345:ABCDEF_token_value",
      OPENAI_API_KEY: "sk-test-key-value",
    });
    expect(config.nodeEnv).toBe("development");
    expect(config.databaseUrl).toBe("file:./khapai.dev.sqlite");
    expect(config.defaultTimezone).toBe("Europe/Belgrade");
    expect(config.openaiChatModel).toBe("gpt-4o-mini");
    expect(config.openaiRequestTimeoutMs).toBe(25000);
    expect(config.logLevel).toBe("info");
    expect(config.logBodies).toBe(false);
  });

  it("calls process.exit(1) and writes a fatal log when TELEGRAM_BOT_TOKEN is missing", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "development",
        OPENAI_API_KEY: "sk-test-key-value",
      }),
    ).toThrow();
    expect(exitSpy).toHaveBeenCalledWith(1);
    const written = stderrSpy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(written).toContain("config validation failed");
    expect(written).toContain("TELEGRAM_BOT_TOKEN");
  });

  it("rejects LOG_BODIES=true in production", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        TELEGRAM_BOT_TOKEN: "12345:ABCDEF_token_value",
        OPENAI_API_KEY: "sk-test-key-value",
        LOG_BODIES: "true",
      }),
    ).toThrow();
    expect(exitSpy).toHaveBeenCalledWith(1);
    const written = stderrSpy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(written).toContain("LOG_BODIES");
  });

  it("coerces OPENAI_REQUEST_TIMEOUT_MS string to number", () => {
    const config = loadConfig({
      NODE_ENV: "development",
      TELEGRAM_BOT_TOKEN: "12345:ABCDEF_token_value",
      OPENAI_API_KEY: "sk-test-key-value",
      OPENAI_REQUEST_TIMEOUT_MS: "10000",
    });
    expect(config.openaiRequestTimeoutMs).toBe(10000);
  });
});

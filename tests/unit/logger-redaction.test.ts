import { describe, expect, it } from "vitest";
import { Writable } from "node:stream";
import { pino } from "pino";

function captureLogs(level: string, redactPaths: string[]) {
  const written: string[] = [];
  const sink = new Writable({
    write(chunk, _enc, cb): void {
      written.push(chunk.toString());
      cb();
    },
  });
  const logger = pino(
    {
      level,
      redact: { paths: redactPaths, censor: "[Redacted]", remove: false },
    },
    sink,
  );
  return { logger, written };
}

const REDACT_PATHS = [
  "*.body",
  "*.text",
  "*.userMessage",
  "*.apiKey",
  "*.token",
  "*.secret",
  "*.password",
  "*.transcription",
  "*.telegramBotToken",
  "*.openaiApiKey",
];

describe("Pino redaction", () => {
  it("redacts every sensitive field name in the configured paths", async () => {
    const { logger, written } = captureLogs("info", REDACT_PATHS);
    logger.info({
      payload: {
        body: "user message body",
        text: "raw user text",
        userMessage: "localized fallback",
        apiKey: "sk-xxx",
        token: "abc",
        secret: "shh",
        password: "hunter2",
        transcription: "voice content",
        telegramBotToken: "12345:ABC",
        openaiApiKey: "sk-yyy",
      },
    });
    await new Promise((r) => setImmediate(r));
    const line = written.join("");
    expect(line).toContain("[Redacted]");
    expect(line).not.toContain("user message body");
    expect(line).not.toContain("raw user text");
    expect(line).not.toContain("localized fallback");
    expect(line).not.toContain("sk-xxx");
    expect(line).not.toContain("hunter2");
    expect(line).not.toContain("12345:ABC");
    expect(line).not.toContain("sk-yyy");
  });

  it("passes through whitelisted fields (userId, latencyMs, status, etc.)", async () => {
    const { logger, written } = captureLogs("info", REDACT_PATHS);
    logger.info({
      userId: "f3c5d2e1-7a6f-4b8d-9d2a-2c1e5f7b8a90",
      latencyMs: 1234,
      status: "delivered",
      detectedLanguage: "ru",
    });
    await new Promise((r) => setImmediate(r));
    const line = written.join("");
    expect(line).toContain("f3c5d2e1-7a6f-4b8d-9d2a-2c1e5f7b8a90");
    expect(line).toContain("delivered");
    expect(line).toContain("ru");
  });
});

import { describe, expect, it } from "vitest";
import { normalizeText } from "../../src/core/input/input-normalizer.js";

const SAMPLE_USER_ID = "f3c5d2e1-7a6f-4b8d-9d2a-2c1e5f7b8a90";
const SAMPLE_CHAT_ID = 123456789;
const SAMPLE_MESSAGE_ID = 42;

const baseArgs = {
  userId: SAMPLE_USER_ID,
  telegramChatId: SAMPLE_CHAT_ID,
  telegramMessageId: SAMPLE_MESSAGE_ID,
};

describe("normalizeText", () => {
  it("accepts a happy-path text message", () => {
    const result = normalizeText({ ...baseArgs, rawText: "Привет!" });
    expect(result.kind).toBe("ok");
    if (result.kind === "ok") {
      expect(result.input.text).toBe("Привет!");
      expect(result.input.channel).toBe("telegram");
      expect(result.input.inputType).toBe("text");
      expect(result.input.metadata).toMatchObject({
        telegramChatId: SAMPLE_CHAT_ID,
        telegramMessageId: SAMPLE_MESSAGE_ID,
      });
    }
  });

  it("trims surrounding whitespace and records originalText", () => {
    const result = normalizeText({
      ...baseArgs,
      rawText: "   hello world   ",
    });
    expect(result.kind).toBe("ok");
    if (result.kind === "ok") {
      expect(result.input.text).toBe("hello world");
      expect(result.input.originalText).toBe("   hello world   ");
    }
  });

  it("omits originalText when no trim happened", () => {
    const result = normalizeText({ ...baseArgs, rawText: "no trim" });
    if (result.kind === "ok") {
      expect(result.input.originalText).toBeUndefined();
    }
  });

  it("rejects empty after trim with 'empty'", () => {
    const result = normalizeText({ ...baseArgs, rawText: "   " });
    expect(result).toEqual({ kind: "rejected", rejection: { kind: "empty" } });
  });

  it("rejects oversize text with 'too-long' and reports length", () => {
    const oversize = "a".repeat(4001);
    const result = normalizeText({ ...baseArgs, rawText: oversize });
    expect(result.kind).toBe("rejected");
    if (result.kind === "rejected") {
      expect(result.rejection).toEqual({ kind: "too-long", receivedLength: 4001 });
    }
  });

  it("carries detected language in metadata", () => {
    const result = normalizeText({ ...baseArgs, rawText: "Привет всем" });
    if (result.kind === "ok") {
      expect(result.input.metadata?.["detectedLanguage"]).toBe("ru");
    }
  });
});

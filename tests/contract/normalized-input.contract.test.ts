import { describe, expect, it } from "vitest";
import { NormalizedUserInputSchema } from "../../src/core/input/normalized-input.schema.js";

const VALID_UUID = "f3c5d2e1-7a6f-4b8d-9d2a-2c1e5f7b8a90";

describe("NormalizedUserInputSchema accepted examples", () => {
  it("accepts a plain Russian text message", () => {
    const parsed = NormalizedUserInputSchema.safeParse({
      userId: VALID_UUID,
      channel: "telegram",
      inputType: "text",
      text: "Привет, как дела?",
      metadata: {
        telegramChatId: 123456789,
        telegramMessageId: 42,
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts a trimmed text with originalText recorded", () => {
    const parsed = NormalizedUserInputSchema.safeParse({
      userId: VALID_UUID,
      channel: "telegram",
      inputType: "text",
      text: "remind me tomorrow to call mom",
      originalText: "  remind me tomorrow to call mom  ",
      metadata: {
        telegramChatId: 123456789,
        telegramMessageId: 43,
      },
    });
    expect(parsed.success).toBe(true);
  });
});

describe("NormalizedUserInputSchema rejected examples", () => {
  it("rejects empty text", () => {
    const parsed = NormalizedUserInputSchema.safeParse({
      userId: VALID_UUID,
      channel: "telegram",
      inputType: "text",
      text: "",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects text exceeding 4000 characters", () => {
    const parsed = NormalizedUserInputSchema.safeParse({
      userId: VALID_UUID,
      channel: "telegram",
      inputType: "text",
      text: "x".repeat(4001),
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects an unknown inputType", () => {
    const parsed = NormalizedUserInputSchema.safeParse({
      userId: VALID_UUID,
      channel: "telegram",
      inputType: "image",
      text: "irrelevant",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects a transcription set on text input", () => {
    const parsed = NormalizedUserInputSchema.safeParse({
      userId: VALID_UUID,
      channel: "telegram",
      inputType: "text",
      text: "hi",
      transcription: { provider: "openai" },
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.includes("transcription"))).toBe(
        true,
      );
    }
  });

  it("rejects a non-UUID userId", () => {
    const parsed = NormalizedUserInputSchema.safeParse({
      userId: "abc",
      channel: "telegram",
      inputType: "text",
      text: "hi",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects a channel other than 'telegram'", () => {
    const parsed = NormalizedUserInputSchema.safeParse({
      userId: VALID_UUID,
      channel: "discord",
      inputType: "text",
      text: "hi",
    });
    expect(parsed.success).toBe(false);
  });
});

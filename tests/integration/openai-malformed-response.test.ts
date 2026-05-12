import { describe, expect, it } from "vitest";
import { createAssistantService } from "../../src/core/assistant/assistant.service.js";
import { createOpenAiService } from "../../src/core/ai/openai.service.js";

const RU_INPUT = {
  userId: "f3c5d2e1-7a6f-4b8d-9d2a-2c1e5f7b8a90",
  channel: "telegram" as const,
  inputType: "text" as const,
  text: "Привет",
  metadata: {
    telegramChatId: 100,
    telegramMessageId: 1,
    detectedLanguage: "ru" as const,
  },
};

function makeClientReturning(value: unknown): {
  raw: { chat: { completions: { create: () => Promise<unknown> } } };
  model: string;
  timeoutMs: number;
} {
  return {
    raw: {
      chat: {
        completions: {
          create: async () => value,
        },
      },
    },
    model: "gpt-4o-mini",
    timeoutMs: 25000,
  };
}

describe("OpenAI malformed response integration", () => {
  it("maps a payload that fails ChatResponseSchema to OPENAI_PARSE_ERROR", async () => {
    const client = makeClientReturning({ choices: [] });
    const openai = createOpenAiService(
      client as unknown as Parameters<typeof createOpenAiService>[0],
    );
    const assistant = createAssistantService({
      openai,
      defaultTimezone: "Europe/Belgrade",
    });
    const result = await assistant.handleInput(RU_INPUT);
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.errorCode).toBe("OPENAI_PARSE_ERROR");
      expect(result.userMessage).toMatch(/странно|оддл|odd/i);
    }
  });

  it("maps a missing message.content to OPENAI_PARSE_ERROR", async () => {
    const client = makeClientReturning({
      model: "gpt-4o-mini",
      choices: [{ message: { role: "assistant" } }],
    });
    const openai = createOpenAiService(
      client as unknown as Parameters<typeof createOpenAiService>[0],
    );
    const assistant = createAssistantService({
      openai,
      defaultTimezone: "Europe/Belgrade",
    });
    const result = await assistant.handleInput(RU_INPUT);
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.errorCode).toBe("OPENAI_PARSE_ERROR");
    }
  });
});

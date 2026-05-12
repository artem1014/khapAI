import { describe, expect, it } from "vitest";
import { createAssistantService } from "../../src/core/assistant/assistant.service.js";
import { createOpenAiService } from "../../src/core/ai/openai.service.js";

class FakeTimeoutError extends Error {
  public constructor() {
    super("Request aborted by timeout");
    this.name = "APIConnectionTimeoutError";
  }
}

const SLOW_FAIL_TIMEOUT_MS = 100;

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

describe("OpenAI slow-fail integration (SC-003a)", () => {
  it("maps APIConnectionTimeoutError to PROVIDER_UNAVAILABLE and stays within timeout + 5 s slow-fail budget", async () => {
    const client = {
      raw: {
        chat: {
          completions: {
            create: () =>
              new Promise((_resolve, reject) => {
                setTimeout(
                  () => reject(new FakeTimeoutError()),
                  SLOW_FAIL_TIMEOUT_MS,
                );
              }),
          },
        },
      },
      model: "gpt-4o-mini",
      timeoutMs: SLOW_FAIL_TIMEOUT_MS,
    };
    const openai = createOpenAiService(
      client as unknown as Parameters<typeof createOpenAiService>[0],
    );
    const assistant = createAssistantService({
      openai,
      defaultTimezone: "Europe/Belgrade",
    });

    const start = Date.now();
    const result = await assistant.handleInput(RU_INPUT);
    const elapsed = Date.now() - start;

    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.errorCode).toBe("PROVIDER_UNAVAILABLE");
    }
    expect(elapsed).toBeGreaterThanOrEqual(SLOW_FAIL_TIMEOUT_MS - 10);
    expect(elapsed).toBeLessThan(SLOW_FAIL_TIMEOUT_MS + 5000);
  });

  it("maps a generic AbortError to PROVIDER_UNAVAILABLE", async () => {
    const client = {
      raw: {
        chat: {
          completions: {
            create: async () => {
              const e = new Error("aborted");
              e.name = "AbortError";
              throw e;
            },
          },
        },
      },
      model: "gpt-4o-mini",
      timeoutMs: 1000,
    };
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
      expect(result.errorCode).toBe("PROVIDER_UNAVAILABLE");
    }
  });
});

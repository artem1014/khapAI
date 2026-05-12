import { describe, expect, it } from "vitest";
import { createAssistantService } from "../../src/core/assistant/assistant.service.js";
import { createOpenAiService } from "../../src/core/ai/openai.service.js";

class FakeApiError extends Error {
  public readonly status: number;
  public constructor(status: number, message: string) {
    super(message);
    this.name = "APIError";
    this.status = status;
  }
}

function makeClient(behaviour: () => Promise<unknown>): {
  raw: { chat: { completions: { create: () => Promise<unknown> } } };
  model: string;
  timeoutMs: number;
} {
  return {
    raw: {
      chat: {
        completions: {
          create: behaviour,
        },
      },
    },
    model: "gpt-4o-mini",
    timeoutMs: 25000,
  };
}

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

describe("OpenAI fast-fail integration (SC-003)", () => {
  it("maps a 429 rate-limit to PROVIDER_UNAVAILABLE within the 5 s fast-fail budget", async () => {
    const client = makeClient(async () => {
      throw new FakeApiError(429, "rate limited");
    });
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
      expect(result.userMessage).toMatch(/недоступен/);
    }
    expect(elapsed).toBeLessThan(5000);
  });

  it("maps a 503 to PROVIDER_UNAVAILABLE (fast-fail, SC-003)", async () => {
    const client = makeClient(async () => {
      throw new FakeApiError(503, "service unavailable");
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
      expect(result.errorCode).toBe("PROVIDER_UNAVAILABLE");
    }
  });

  it("maps a 401 auth error to PROVIDER_UNAVAILABLE (fast-fail surfaces as 'unavailable' UX)", async () => {
    const client = makeClient(async () => {
      throw new FakeApiError(401, "invalid api key");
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
      expect(result.errorCode).toBe("PROVIDER_UNAVAILABLE");
    }
  });

  it("does NOT leak the raw provider error message in userMessage", async () => {
    const SECRET_TOKEN_LIKE = "sk-this-must-not-leak";
    const client = makeClient(async () => {
      throw new FakeApiError(500, `internal error with ${SECRET_TOKEN_LIKE}`);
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
      expect(result.userMessage).not.toContain(SECRET_TOKEN_LIKE);
      expect(result.userMessage).not.toContain("500");
      expect(result.userMessage).not.toContain("internal error");
    }
  });
});

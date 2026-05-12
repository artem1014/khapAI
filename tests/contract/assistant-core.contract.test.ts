import { describe, expect, it } from "vitest";
import { createAssistantService } from "../../src/core/assistant/assistant.service.js";
import { AppError } from "../../src/shared/errors/app-error.js";
import type { NormalizedUserInput } from "../../src/core/input/input.types.js";
import type { OpenAiService } from "../../src/core/ai/openai.service.js";

const VALID_UUID = "f3c5d2e1-7a6f-4b8d-9d2a-2c1e5f7b8a90";

function makeInput(
  overrides: Partial<NormalizedUserInput> = {},
): NormalizedUserInput {
  return {
    userId: VALID_UUID,
    channel: "telegram",
    inputType: "text",
    text: "Hello there",
    metadata: {
      telegramChatId: 100,
      telegramMessageId: 1,
      detectedLanguage: "en",
    },
    ...overrides,
  } as NormalizedUserInput;
}

function makeService(impl: Pick<OpenAiService, "chat">): OpenAiService {
  return { chat: impl.chat };
}

describe("AssistantCore.handleInput (contract)", () => {
  it("returns kind:ok with matching replyLanguage on success", async () => {
    const service = createAssistantService({
      openai: makeService({
        chat: async () => ({ text: "Hi back", modelUsed: "gpt-4o-mini" }),
      }),
      defaultTimezone: "Europe/Belgrade",
    });

    const result = await service.handleInput(makeInput());

    expect(result.kind).toBe("ok");
    if (result.kind === "ok") {
      expect(result.text).toBe("Hi back");
      expect(result.replyLanguage).toBe("en");
      expect(result.modelUsed).toBe("gpt-4o-mini");
    }
  });

  it("maps PROVIDER_UNAVAILABLE thrown by OpenAI service to kind:error with localized userMessage", async () => {
    const service = createAssistantService({
      openai: makeService({
        chat: async () => {
          throw new AppError("PROVIDER_UNAVAILABLE", "downstream off");
        },
      }),
      defaultTimezone: "Europe/Belgrade",
    });

    const ruInput = makeInput({
      text: "Привет",
      metadata: {
        telegramChatId: 100,
        telegramMessageId: 1,
        detectedLanguage: "ru",
      },
    });
    const result = await service.handleInput(ruInput);
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.errorCode).toBe("PROVIDER_UNAVAILABLE");
      expect(result.userMessage).toMatch(/недоступен/);
    }
  });

  it("maps OPENAI_PARSE_ERROR to kind:error with the parse-error copy", async () => {
    const service = createAssistantService({
      openai: makeService({
        chat: async () => {
          throw new AppError("OPENAI_PARSE_ERROR", "bad response");
        },
      }),
      defaultTimezone: "Europe/Belgrade",
    });
    const result = await service.handleInput(makeInput());
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.errorCode).toBe("OPENAI_PARSE_ERROR");
    }
  });

  it("wraps unknown throws as UNKNOWN_ERROR", async () => {
    const service = createAssistantService({
      openai: makeService({
        chat: async () => {
          throw new Error("boom");
        },
      }),
      defaultTimezone: "Europe/Belgrade",
    });
    const result = await service.handleInput(makeInput());
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.errorCode).toBe("UNKNOWN_ERROR");
    }
  });
});

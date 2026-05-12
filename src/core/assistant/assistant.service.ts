import { AppError, isAppError } from "../../shared/errors/app-error.js";
import type { NormalizedUserInput } from "../input/input.types.js";
import type { OpenAiService } from "../ai/openai.service.js";
import { buildSystemPrompt } from "./system-prompt.js";
import { getUserMessage } from "./user-messages.js";
import type {
  AssistantCore,
  AssistantReplyResult,
  ReplyLanguage,
} from "./assistant.types.js";

export interface AssistantServiceDeps {
  openai: OpenAiService;
  defaultTimezone: string;
}

export function createAssistantService(
  deps: AssistantServiceDeps,
): AssistantCore {
  return {
    async handleInput(
      input: NormalizedUserInput,
    ): Promise<AssistantReplyResult> {
      const detected = extractDetectedLanguage(input);
      const replyLanguage: ReplyLanguage =
        detected === "ru" || detected === "en" ? detected : "ru";

      const systemPrompt = buildSystemPrompt({
        languageHint: detected,
        timezone: deps.defaultTimezone,
      });

      try {
        const result = await deps.openai.chat({
          systemPrompt,
          userText: input.text,
          languageHint: detected,
        });
        return {
          kind: "ok",
          text: result.text,
          replyLanguage,
          modelUsed: result.modelUsed,
        };
      } catch (error: unknown) {
        const normalized = toAppError(error);
        return {
          kind: "error",
          errorCode: normalized.errorCode,
          userMessage: getUserMessage(normalized.errorCode, replyLanguage),
        };
      }
    },
  };
}

function extractDetectedLanguage(
  input: NormalizedUserInput,
): "ru" | "en" | "other" {
  const raw = input.metadata?.["detectedLanguage"];
  if (raw === "ru" || raw === "en" || raw === "other") {
    return raw;
  }
  return "other";
}

function toAppError(error: unknown): AppError {
  if (isAppError(error)) {
    return error;
  }
  return new AppError("UNKNOWN_ERROR", "Unexpected assistant failure", {
    cause: error,
  });
}

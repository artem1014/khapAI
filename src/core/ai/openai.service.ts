import { AppError } from "../../shared/errors/app-error.js";
import { ChatResponseSchema } from "./chat-response.schema.js";
import type { OpenAiClient } from "./openai.client.js";
import type { DetectedLanguage } from "../input/input.types.js";

export interface ChatArgs {
  systemPrompt: string;
  userText: string;
  languageHint: DetectedLanguage;
}

export interface ChatResult {
  text: string;
  modelUsed: string;
}

export interface OpenAiService {
  chat(args: ChatArgs): Promise<ChatResult>;
}

const UNAVAILABLE_MSG =
  "OpenAI provider is currently unavailable";
const PARSE_ERROR_MSG = "OpenAI response failed validation";

export function createOpenAiService(client: OpenAiClient): OpenAiService {
  return {
    async chat(args: ChatArgs): Promise<ChatResult> {
      let completion: unknown;
      try {
        completion = await client.raw.chat.completions.create({
          model: client.model,
          messages: [
            { role: "system", content: args.systemPrompt },
            { role: "user", content: args.userText },
          ],
        });
      } catch (error: unknown) {
        throw mapOpenAiError(error);
      }

      const parsed = ChatResponseSchema.safeParse(completion);
      if (!parsed.success) {
        throw new AppError("OPENAI_PARSE_ERROR", PARSE_ERROR_MSG, {
          cause: parsed.error,
        });
      }
      const first = parsed.data.choices[0];
      if (!first) {
        throw new AppError("OPENAI_PARSE_ERROR", PARSE_ERROR_MSG);
      }
      return {
        text: first.message.content,
        modelUsed: parsed.data.model,
      };
    },
  };
}

function mapOpenAiError(error: unknown): AppError {
  if (!(error instanceof Error)) {
    return new AppError("PROVIDER_UNAVAILABLE", UNAVAILABLE_MSG, { cause: error });
  }
  if (
    error.name === "AbortError" ||
    error.name === "APIConnectionTimeoutError" ||
    error.name === "APIUserAbortError"
  ) {
    return new AppError("PROVIDER_UNAVAILABLE", UNAVAILABLE_MSG, { cause: error });
  }
  if (error.name === "APIConnectionError") {
    return new AppError("PROVIDER_UNAVAILABLE", UNAVAILABLE_MSG, { cause: error });
  }
  const status = readNumericStatus(error);
  if (status !== undefined) {
    if (status === 429 || status >= 500 || status === 401 || status === 403) {
      return new AppError("PROVIDER_UNAVAILABLE", UNAVAILABLE_MSG, { cause: error });
    }
    if (status === 400 || status === 404 || status === 422) {
      return new AppError("OPENAI_PARSE_ERROR", PARSE_ERROR_MSG, { cause: error });
    }
  }
  return new AppError("UNKNOWN_ERROR", "Unexpected OpenAI failure", { cause: error });
}

function readNumericStatus(error: Error): number | undefined {
  const maybe = (error as unknown as { status?: unknown }).status;
  return typeof maybe === "number" ? maybe : undefined;
}

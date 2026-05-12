import OpenAI from "openai";
import type { Config } from "../../app/config.js";

export interface OpenAiClient {
  readonly model: string;
  readonly timeoutMs: number;
  readonly raw: OpenAI;
}

export function createOpenAiClient(config: Config): OpenAiClient {
  const raw = new OpenAI({
    apiKey: config.openaiApiKey,
    timeout: config.openaiRequestTimeoutMs,
    maxRetries: 0,
  });
  return {
    raw,
    model: config.openaiChatModel,
    timeoutMs: config.openaiRequestTimeoutMs,
  };
}

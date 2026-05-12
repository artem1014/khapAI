import { detectLanguage } from "../ai/language-detect.js";
import {
  NormalizedUserInputSchema,
  type NormalizedUserInput,
} from "./normalized-input.schema.js";
import type {
  NormalizationRejection,
  NormalizeTextArgs,
} from "./input.types.js";

const MAX_TEXT_LENGTH = 4000;

export type NormalizeResult =
  | { kind: "ok"; input: NormalizedUserInput }
  | { kind: "rejected"; rejection: NormalizationRejection };

export function normalizeText(args: NormalizeTextArgs): NormalizeResult {
  const trimmed = args.rawText.trim();

  if (trimmed.length === 0) {
    return { kind: "rejected", rejection: { kind: "empty" } };
  }

  if (trimmed.length > MAX_TEXT_LENGTH) {
    return {
      kind: "rejected",
      rejection: { kind: "too-long", receivedLength: trimmed.length },
    };
  }

  const detectedLanguage = detectLanguage(trimmed);
  const originalText = trimmed === args.rawText ? undefined : args.rawText;

  const candidate = {
    userId: args.userId,
    channel: "telegram" as const,
    inputType: "text" as const,
    text: trimmed,
    ...(originalText !== undefined ? { originalText } : {}),
    metadata: {
      telegramChatId: args.telegramChatId,
      telegramMessageId: args.telegramMessageId,
      detectedLanguage,
    },
  };

  const parsed = NormalizedUserInputSchema.safeParse(candidate);
  if (!parsed.success) {
    return { kind: "rejected", rejection: { kind: "empty" } };
  }
  return { kind: "ok", input: parsed.data };
}

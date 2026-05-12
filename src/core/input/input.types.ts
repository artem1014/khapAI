export type {
  NormalizedUserInput,
  Transcription,
} from "./normalized-input.schema.js";

export type DetectedLanguage = "ru" | "en" | "other";

export type NormalizationRejection =
  | { kind: "empty" }
  | { kind: "too-long"; receivedLength: number };

export interface NormalizeTextArgs {
  rawText: string;
  userId: string;
  telegramChatId: number;
  telegramMessageId: number;
}

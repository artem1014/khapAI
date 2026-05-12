import type { AppErrorCode } from "../../shared/errors/error-codes.js";
import type { NormalizedUserInput } from "../input/input.types.js";

export type ReplyLanguage = "ru" | "en" | "other";

export type AssistantReplyResult =
  | {
      kind: "ok";
      text: string;
      replyLanguage: ReplyLanguage;
      modelUsed: string;
    }
  | {
      kind: "error";
      errorCode: AppErrorCode;
      userMessage: string;
    };

export interface AssistantCore {
  handleInput(input: NormalizedUserInput): Promise<AssistantReplyResult>;
}

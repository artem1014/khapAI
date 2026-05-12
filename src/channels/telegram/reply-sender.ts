import type { Telegraf } from "telegraf";
import { AppError } from "../../shared/errors/app-error.js";
import type { TelegramChatId } from "./telegram.types.js";

const TELEGRAM_MAX_LENGTH = 4096;
const TRUNCATION_SUFFIX = "…";

export interface ReplySender {
  send(chatId: TelegramChatId, text: string): Promise<void>;
}

export function createReplySender(bot: Telegraf): ReplySender {
  return {
    async send(chatId: TelegramChatId, text: string): Promise<void> {
      const safeText = truncateForTelegram(text);
      try {
        await bot.telegram.sendMessage(chatId, safeText);
      } catch (error: unknown) {
        throw new AppError("UNKNOWN_ERROR", "Failed to send Telegram reply", {
          cause: error,
        });
      }
    },
  };
}

function truncateForTelegram(text: string): string {
  if (text.length <= TELEGRAM_MAX_LENGTH) {
    return text;
  }
  return (
    text.slice(0, TELEGRAM_MAX_LENGTH - TRUNCATION_SUFFIX.length) +
    TRUNCATION_SUFFIX
  );
}

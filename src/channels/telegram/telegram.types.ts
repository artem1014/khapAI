import type { Telegraf } from "telegraf";
import type { AppLogger } from "../../core/logging/logger.js";
import type { AssistantCore } from "../../core/assistant/assistant.types.js";
import type { UsersRepository } from "../../core/storage/repositories/users.repository.js";
import type { ReplySender } from "./reply-sender.js";

export type TelegramChatId = number;
export type TelegramMessageId = number;
export type TelegramUserId = number;

export interface TelegramHandlerDeps {
  bot: Telegraf;
  logger: AppLogger;
  assistant: AssistantCore;
  usersRepository: UsersRepository;
  replySender: ReplySender;
  defaultTimezone: string;
}

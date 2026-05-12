import { Telegraf } from "telegraf";
import type { Config } from "../../app/config.js";

export function createTelegramBot(config: Config): Telegraf {
  return new Telegraf(config.telegramBotToken, {
    handlerTimeout: config.openaiRequestTimeoutMs + 10_000,
  });
}

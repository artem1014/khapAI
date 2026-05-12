import { loadConfig, type Config } from "./config.js";
import { createLogger, type AppLogger } from "../core/logging/logger.js";
import { createDatabase, type DatabaseHandle } from "../core/storage/database.js";
import { createUsersRepository } from "../core/storage/repositories/users.repository.js";
import { createOpenAiClient } from "../core/ai/openai.client.js";
import { createOpenAiService } from "../core/ai/openai.service.js";
import { createAssistantService } from "../core/assistant/assistant.service.js";
import { createPluginRegistry } from "../core/plugins/plugin.registry.js";
import { createTelegramBot } from "../channels/telegram/telegram.bot.js";
import { createReplySender } from "../channels/telegram/reply-sender.js";
import { registerTelegramHandlers } from "../channels/telegram/telegram.adapter.js";

export interface BootstrappedApp {
  config: Config;
  logger: AppLogger;
  start(): Promise<void>;
  stop(): Promise<void>;
}

export async function bootstrap(): Promise<BootstrappedApp> {
  const config = loadConfig();
  const logger = createLogger(config);

  logger.info({ nodeEnv: config.nodeEnv }, "khapai bootstrapping");

  const databaseHandle: DatabaseHandle = createDatabase(config, logger);
  const usersRepository = createUsersRepository(databaseHandle.db);

  const openaiClient = createOpenAiClient(config);
  const openaiService = createOpenAiService(openaiClient);

  createPluginRegistry();

  const assistant = createAssistantService({
    openai: openaiService,
    defaultTimezone: config.defaultTimezone,
  });

  const bot = createTelegramBot(config);
  const replySender = createReplySender(bot);

  registerTelegramHandlers({
    bot,
    logger,
    assistant,
    usersRepository,
    replySender,
    defaultTimezone: config.defaultTimezone,
  });

  let launchPromise: Promise<void> | null = null;
  let stopped = false;

  return {
    config,
    logger,
    async start(): Promise<void> {
      logger.info("starting telegram long-polling");
      launchPromise = bot.launch();
      launchPromise.catch((error: unknown) => {
        if (!stopped) {
          logger.error({ err: serializeError(error) }, "telegram polling failed");
        }
      });
    },
    async stop(): Promise<void> {
      if (stopped) {
        return;
      }
      stopped = true;
      logger.info("stopping khapai");
      try {
        bot.stop("SIGTERM");
      } catch (error: unknown) {
        logger.warn({ err: serializeError(error) }, "bot.stop threw");
      }
      try {
        databaseHandle.close();
      } catch (error: unknown) {
        logger.warn({ err: serializeError(error) }, "database close threw");
      }
    },
  };
}

function serializeError(error: unknown): { name: string; message: string } {
  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }
  return { name: "Unknown", message: String(error) };
}

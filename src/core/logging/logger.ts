import { pino } from "pino";
import type { Logger } from "pino";
import type { Config } from "../../app/config.js";

const BASE_REDACT_PATHS = [
  "*.body",
  "*.text",
  "*.userMessage",
  "*.apiKey",
  "*.token",
  "*.secret",
  "*.password",
  "*.transcription",
  "*.telegramBotToken",
  "*.openaiApiKey",
];

const PRODUCTION_EXTRA_REDACT_PATHS = ["*.telegramUserId"];

export function createLogger(config: Config): Logger {
  const isDev = config.nodeEnv !== "production";
  const redactPaths = isDev
    ? BASE_REDACT_PATHS
    : [...BASE_REDACT_PATHS, ...PRODUCTION_EXTRA_REDACT_PATHS];

  return pino({
    level: config.logLevel,
    redact: {
      paths: redactPaths,
      censor: "[Redacted]",
      remove: false,
    },
    ...(isDev && {
      transport: {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:HH:MM:ss.l",
          ignore: "pid,hostname",
        },
      },
    }),
  });
}

export type AppLogger = Logger;

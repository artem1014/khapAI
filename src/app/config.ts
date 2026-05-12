import { z } from "zod";

const NodeEnvSchema = z.enum(["development", "production", "test"]).default("development");

const BoolFromStringSchema = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((v) => v === true || v === "true" || v === "1");

const PositiveIntFromStringSchema = z
  .union([z.number().int().positive(), z.string().regex(/^[1-9]\d*$/)])
  .transform((v) => (typeof v === "number" ? v : Number.parseInt(v, 10)));

const RawConfigSchema = z
  .object({
    NODE_ENV: NodeEnvSchema,
    TELEGRAM_BOT_TOKEN: z.string().min(10),
    OPENAI_API_KEY: z.string().min(10),
    DATABASE_URL: z.string().min(1).default("file:./khapai.dev.sqlite"),
    DEFAULT_TIMEZONE: z.string().min(1).default("Europe/Belgrade"),
    OPENAI_CHAT_MODEL: z.string().min(1).default("gpt-4o-mini"),
    OPENAI_REQUEST_TIMEOUT_MS: PositiveIntFromStringSchema.default(25000),
    LOG_LEVEL: z
      .enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"])
      .default("info"),
    LOG_BODIES: BoolFromStringSchema.default(false),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === "production" && v.LOG_BODIES === true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["LOG_BODIES"],
        message: "LOG_BODIES MUST be false in production (Principle VII)",
      });
    }
  });

export interface Config {
  nodeEnv: "development" | "production" | "test";
  telegramBotToken: string;
  openaiApiKey: string;
  databaseUrl: string;
  defaultTimezone: string;
  openaiChatModel: string;
  openaiRequestTimeoutMs: number;
  logLevel: "trace" | "debug" | "info" | "warn" | "error" | "fatal" | "silent";
  logBodies: boolean;
}

export class ConfigValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ConfigValidationError";
  }
}

function exitWithConfigFailure(): never {
  process.exit(1);
  throw new ConfigValidationError("config validation failed");
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = RawConfigSchema.safeParse(env);
  if (!parsed.success) {
    emitFatalConfigFailure(parsed.error);
    exitWithConfigFailure();
  }
  const v = parsed.data;
  return {
    nodeEnv: v.NODE_ENV,
    telegramBotToken: v.TELEGRAM_BOT_TOKEN,
    openaiApiKey: v.OPENAI_API_KEY,
    databaseUrl: v.DATABASE_URL,
    defaultTimezone: v.DEFAULT_TIMEZONE,
    openaiChatModel: v.OPENAI_CHAT_MODEL,
    openaiRequestTimeoutMs: v.OPENAI_REQUEST_TIMEOUT_MS,
    logLevel: v.LOG_LEVEL,
    logBodies: v.LOG_BODIES,
  };
}

function emitFatalConfigFailure(error: z.ZodError): void {
  const issues = error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
    code: issue.code,
  }));
  const line = {
    level: "fatal",
    msg: "config validation failed",
    issues,
  };
  process.stderr.write(`${JSON.stringify(line)}\n`);
}

export function databaseFilePathFromUrl(url: string): string {
  if (url.startsWith("file:")) {
    return url.slice("file:".length);
  }
  return url;
}

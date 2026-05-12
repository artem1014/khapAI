import { message } from "telegraf/filters";
import { AppError, isAppError } from "../../shared/errors/app-error.js";
import type { AppErrorCode } from "../../shared/errors/error-codes.js";
import { normalizeText } from "../../core/input/input-normalizer.js";
import type { DetectedLanguage } from "../../core/input/input.types.js";
import { getUserMessage } from "../../core/assistant/user-messages.js";
import type { ReplyLanguage } from "../../core/assistant/assistant.types.js";
import type { User } from "../../shared/types/user.js";
import type { TelegramHandlerDeps } from "./telegram.types.js";

const FALLBACK_REPLY_LANGUAGE: ReplyLanguage = "ru";

type TelegramInputTypeLabel =
  | "text"
  | "photo"
  | "video"
  | "animation"
  | "document"
  | "audio"
  | "voice"
  | "video_note"
  | "sticker"
  | "poll"
  | "contact"
  | "location"
  | "dice"
  | "venue";

interface TextLikeArgs {
  chatId: number;
  telegramUserId: number | undefined;
  telegramMessageId: number;
  rawText: string;
  originLabel: TelegramInputTypeLabel;
}

interface UnsupportedArgs {
  chatId: number;
  telegramUserId: number | undefined;
  label: TelegramInputTypeLabel;
}

export function registerTelegramHandlers(deps: TelegramHandlerDeps): void {
  const { bot } = deps;

  bot.on(message("text"), async (ctx) => {
    await processTextLike(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      telegramMessageId: ctx.message.message_id,
      rawText: ctx.message.text,
      originLabel: "text",
    });
  });

  bot.on(message("photo"), async (ctx) =>
    routeCaptionable(deps, ctx, "photo"),
  );
  bot.on(message("video"), async (ctx) =>
    routeCaptionable(deps, ctx, "video"),
  );
  bot.on(message("animation"), async (ctx) =>
    routeCaptionable(deps, ctx, "animation"),
  );
  bot.on(message("document"), async (ctx) =>
    routeCaptionable(deps, ctx, "document"),
  );
  bot.on(message("audio"), async (ctx) =>
    routeCaptionable(deps, ctx, "audio"),
  );
  bot.on(message("voice"), async (ctx) =>
    routeCaptionable(deps, ctx, "voice"),
  );

  bot.on(message("video_note"), async (ctx) =>
    processUnsupported(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      label: "video_note",
    }),
  );
  bot.on(message("sticker"), async (ctx) =>
    processUnsupported(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      label: "sticker",
    }),
  );
  bot.on(message("poll"), async (ctx) =>
    processUnsupported(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      label: "poll",
    }),
  );
  bot.on(message("contact"), async (ctx) =>
    processUnsupported(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      label: "contact",
    }),
  );
  bot.on(message("location"), async (ctx) =>
    processUnsupported(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      label: "location",
    }),
  );
  bot.on(message("dice"), async (ctx) =>
    processUnsupported(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      label: "dice",
    }),
  );
  bot.on(message("venue"), async (ctx) =>
    processUnsupported(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      label: "venue",
    }),
  );
}

async function routeCaptionable(
  deps: TelegramHandlerDeps,
  ctx: {
    chat: { id: number };
    from?: { id: number };
    message: { message_id: number; caption?: string };
  },
  label: TelegramInputTypeLabel,
): Promise<void> {
  const caption = ctx.message.caption?.trim();
  if (caption && caption.length > 0) {
    await processTextLike(deps, {
      chatId: ctx.chat.id,
      telegramUserId: ctx.from?.id,
      telegramMessageId: ctx.message.message_id,
      rawText: ctx.message.caption ?? "",
      originLabel: label,
    });
    return;
  }
  await processUnsupported(deps, {
    chatId: ctx.chat.id,
    telegramUserId: ctx.from?.id,
    label,
  });
}

async function processTextLike(
  deps: TelegramHandlerDeps,
  args: TextLikeArgs,
): Promise<void> {
  const { logger, assistant, usersRepository, replySender, defaultTimezone } =
    deps;
  const startedAt = Date.now();

  let user: User | null = null;
  let detectedLanguage: DetectedLanguage = "other";
  let replyLanguage: ReplyLanguage = FALLBACK_REPLY_LANGUAGE;
  let inputLength = 0;
  let status: "delivered" | "failed" | "rejected" = "failed";
  let appErrorCode: AppErrorCode | undefined;
  let modelUsed: string | undefined;

  try {
    if (!args.telegramUserId) {
      logger.warn(
        { telegramPayload: args.originLabel },
        "dropping text message: missing telegram user id",
      );
      return;
    }

    user = usersRepository.upsertByTelegramUserId({
      telegramUserId: args.telegramUserId,
      now: new Date(),
      defaultTimezone,
    });

    const result = normalizeText({
      rawText: args.rawText,
      userId: user.id,
      telegramChatId: args.chatId,
      telegramMessageId: args.telegramMessageId,
    });

    const persistedHint: ReplyLanguage =
      user.languageHint ?? FALLBACK_REPLY_LANGUAGE;

    if (result.kind === "rejected") {
      const key =
        result.rejection.kind === "empty"
          ? "EMPTY_INPUT_PROMPT"
          : "TOO_LONG_PROMPT";
      await replySender.send(args.chatId, getUserMessage(key, persistedHint));
      status = "rejected";
      replyLanguage = persistedHint;
      return;
    }

    const input = result.input;
    inputLength = input.text.length;
    detectedLanguage = extractDetectedLanguage(input.metadata);

    const reply = await assistant.handleInput(input);

    if (reply.kind === "ok") {
      await replySender.send(args.chatId, reply.text);
      status = "delivered";
      replyLanguage =
        reply.replyLanguage === "other"
          ? FALLBACK_REPLY_LANGUAGE
          : reply.replyLanguage;
      modelUsed = reply.modelUsed;
    } else {
      await replySender.send(args.chatId, reply.userMessage);
      status = "failed";
      replyLanguage = pickReplyLanguage(detectedLanguage);
      appErrorCode = reply.errorCode;
    }

    const updatedHint =
      detectedLanguage === "ru" || detectedLanguage === "en"
        ? detectedLanguage
        : user.languageHint;
    usersRepository.updateLastSeenAndLanguageHint(
      user.id,
      new Date().toISOString(),
      updatedHint,
    );
  } catch (error: unknown) {
    const wrapped = toAppError(error);
    appErrorCode = wrapped.errorCode;
    status = "failed";
    logger.error(
      { errorCode: wrapped.errorCode },
      "telegram text handler failed",
    );
    try {
      await replySender.send(
        args.chatId,
        getUserMessage(wrapped.errorCode, replyLanguage),
      );
    } catch {
      logger.error("failed to send fallback reply");
    }
  } finally {
    logger.info(
      {
        ...(user?.id ? { userId: user.id } : {}),
        channel: "telegram",
        inputType: "text",
        originLabel: args.originLabel,
        inputLength,
        detectedLanguage,
        replyLanguage,
        ...(modelUsed !== undefined ? { modelUsed } : {}),
        status,
        ...(appErrorCode !== undefined ? { appErrorCode } : {}),
        latencyMs: Date.now() - startedAt,
      },
      "telegram_text_processed",
    );
  }
}

async function processUnsupported(
  deps: TelegramHandlerDeps,
  args: UnsupportedArgs,
): Promise<void> {
  const { logger, usersRepository, replySender, defaultTimezone } = deps;
  const startedAt = Date.now();

  let user: User | null = null;
  let replyLanguage: ReplyLanguage = FALLBACK_REPLY_LANGUAGE;

  try {
    if (!args.telegramUserId) {
      logger.warn(
        { telegramPayload: args.label },
        "dropping non-text message: missing telegram user id",
      );
      return;
    }

    user = usersRepository.upsertByTelegramUserId({
      telegramUserId: args.telegramUserId,
      now: new Date(),
      defaultTimezone,
    });

    replyLanguage = user.languageHint ?? FALLBACK_REPLY_LANGUAGE;

    await replySender.send(
      args.chatId,
      getUserMessage("UNSUPPORTED_INPUT_TYPE", replyLanguage),
    );
  } catch (error: unknown) {
    const wrapped = toAppError(error);
    logger.error(
      { errorCode: wrapped.errorCode, telegramPayload: args.label },
      "telegram unsupported handler failed",
    );
  } finally {
    logger.info(
      {
        ...(user?.id ? { userId: user.id } : {}),
        channel: "telegram",
        inputType: "unsupported",
        telegramPayload: args.label,
        replyLanguage,
        status: "unsupported",
        latencyMs: Date.now() - startedAt,
      },
      "telegram_unsupported_processed",
    );
  }
}

function extractDetectedLanguage(
  metadata: Record<string, unknown> | undefined,
): DetectedLanguage {
  const raw = metadata?.["detectedLanguage"];
  if (raw === "ru" || raw === "en" || raw === "other") {
    return raw;
  }
  return "other";
}

function pickReplyLanguage(detected: DetectedLanguage): ReplyLanguage {
  if (detected === "en") {
    return "en";
  }
  return FALLBACK_REPLY_LANGUAGE;
}

function toAppError(error: unknown): AppError {
  if (isAppError(error)) {
    return error;
  }
  return new AppError("UNKNOWN_ERROR", "Telegram handler failure", {
    cause: error,
  });
}

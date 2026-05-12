import type { AppErrorCode } from "../../shared/errors/error-codes.js";
import type { DetectedLanguage } from "../input/input.types.js";

export type UserMessageKey =
  | AppErrorCode
  | "EMPTY_INPUT_PROMPT"
  | "TOO_LONG_PROMPT"
  | "UNSUPPORTED_INPUT_TYPE";

export type ReplyLanguage = "ru" | "en";

type MessageTable = Record<UserMessageKey, Record<ReplyLanguage, string>>;

const MESSAGES: MessageTable = {
  VALIDATION_ERROR: {
    ru: "Не удалось обработать сообщение. Попробуй ещё раз.",
    en: "Could not process the message. Please try again.",
  },
  OPENAI_PARSE_ERROR: {
    ru: "Сервис ассистента сейчас отвечает странно. Попробуй ещё раз позже.",
    en: "The assistant service is responding oddly right now. Please try again later.",
  },
  PROVIDER_UNAVAILABLE: {
    ru: "Сервис ассистента сейчас недоступен. Попробуй ещё раз через минуту.",
    en: "The assistant service is currently unavailable. Please try again in a minute.",
  },
  PROVIDER_AUTH_REQUIRED: {
    ru: "Сервис ассистента сейчас недоступен. Попробуй ещё раз через минуту.",
    en: "The assistant service is currently unavailable. Please try again in a minute.",
  },
  N8N_MCP_UNAVAILABLE: {
    ru: "Сервис автоматизации сейчас недоступен. Попробуй позже.",
    en: "The automation service is currently unavailable. Please try later.",
  },
  N8N_MCP_TOOL_NOT_FOUND: {
    ru: "Этот сценарий пока не настроен. Попробуй другой запрос.",
    en: "This action is not configured yet. Please try a different request.",
  },
  N8N_MCP_TOOL_FAILED: {
    ru: "Сервис автоматизации не смог выполнить действие. Попробуй ещё раз позже.",
    en: "The automation service could not complete the action. Please try again later.",
  },
  N8N_WEBHOOK_FAILED: {
    ru: "Сервис автоматизации не смог выполнить действие. Попробуй ещё раз позже.",
    en: "The automation service could not complete the action. Please try again later.",
  },
  OPENAI_TRANSCRIPTION_ERROR: {
    ru: "Не смог разобрать голосовое. Можешь повторить или написать текстом?",
    en: "Could not transcribe the voice message. Please retry or send as text.",
  },
  TELEGRAM_AUDIO_DOWNLOAD_FAILED: {
    ru: "Не смог скачать голосовое сообщение. Попробуй ещё раз.",
    en: "Could not download the voice message. Please try again.",
  },
  USER_CONFIRMATION_REQUIRED: {
    ru: "Нужно твоё подтверждение для этого действия.",
    en: "This action requires your confirmation.",
  },
  UNKNOWN_ERROR: {
    ru: "Что-то пошло не так. Попробуй ещё раз.",
    en: "Something went wrong. Please try again.",
  },
  EMPTY_INPUT_PROMPT: {
    ru: "Сообщение пустое — напиши, пожалуйста, что нужно сделать.",
    en: "The message is empty — please tell me what you need.",
  },
  TOO_LONG_PROMPT: {
    ru: "Сообщение слишком длинное. Можешь сократить и отправить ещё раз?",
    en: "The message is too long. Could you shorten it and send again?",
  },
  UNSUPPORTED_INPUT_TYPE: {
    ru:
      "Пока я понимаю только текст. Голосовые добавлю позже — а сейчас напиши, пожалуйста, текстом.",
    en:
      "Only text is supported in this version. Voice and attachments will be added later — please send text for now.",
  },
};

export function getUserMessage(
  key: UserMessageKey,
  language: DetectedLanguage | ReplyLanguage,
): string {
  const lang: ReplyLanguage = language === "en" ? "en" : "ru";
  return MESSAGES[key][lang];
}

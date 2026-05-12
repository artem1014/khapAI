import type { DetectedLanguage } from "../input/input.types.js";

export interface BuildSystemPromptArgs {
  languageHint: DetectedLanguage;
  timezone: string;
}

const BASE_INSTRUCTIONS = [
  "You are KhapAI, a concise personal assistant accessible via Telegram.",
  "Always reply in the user's input language.",
  "Keep replies short, friendly, and focused on the user's request.",
  "If a request requires creating reminders, notes, or calendar events,",
  "explain that those capabilities are coming in a later release and offer to help conversationally for now.",
  "Refuse politely if asked to perform unsafe, harmful, or off-mission tasks.",
].join(" ");

function languageInstruction(hint: DetectedLanguage): string {
  if (hint === "ru") {
    return "The user's most recent message is in Russian; reply in Russian.";
  }
  if (hint === "en") {
    return "The user's most recent message is in English; reply in English.";
  }
  return "If the user's language is unclear, default to Russian.";
}

export function buildSystemPrompt(args: BuildSystemPromptArgs): string {
  const lang = languageInstruction(args.languageHint);
  const tz = `User's default timezone is ${args.timezone}.`;
  return `${BASE_INSTRUCTIONS} ${lang} ${tz}`;
}

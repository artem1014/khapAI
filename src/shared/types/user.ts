export type LanguageHint = "ru" | "en";

export interface User {
  id: string;
  telegramUserId: number;
  firstSeenAt: string;
  lastSeenAt: string;
  timezone: string;
  languageHint: LanguageHint | null;
}

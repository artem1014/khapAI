import type { DetectedLanguage } from "../input/input.types.js";

const CYRILLIC_RANGE = /[\u0400-\u04FF]/;
const LETTER_RANGE = /\p{L}/u;
const SAMPLE_CHARS = 200;
const CYRILLIC_THRESHOLD = 0.3;

export function detectLanguage(text: string): DetectedLanguage {
  const sample = text.slice(0, SAMPLE_CHARS);
  let letters = 0;
  let cyrillic = 0;

  for (const char of sample) {
    if (LETTER_RANGE.test(char)) {
      letters += 1;
      if (CYRILLIC_RANGE.test(char)) {
        cyrillic += 1;
      }
    }
  }

  if (letters === 0) {
    return "other";
  }

  const ratio = cyrillic / letters;
  if (ratio >= CYRILLIC_THRESHOLD) {
    return "ru";
  }
  return "en";
}

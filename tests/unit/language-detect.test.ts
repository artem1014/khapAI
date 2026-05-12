import { describe, expect, it } from "vitest";
import { detectLanguage } from "../../src/core/ai/language-detect.js";

describe("detectLanguage", () => {
  it("returns 'ru' for Cyrillic-heavy text", () => {
    expect(detectLanguage("Привет, как дела?")).toBe("ru");
  });

  it("returns 'en' for ASCII Latin text", () => {
    expect(detectLanguage("Hello, how are you doing today?")).toBe("en");
  });

  it("returns 'en' for mixed text below the 0.30 Cyrillic threshold", () => {
    expect(
      detectLanguage("This is mostly English with a tiny Привет inside"),
    ).toBe("en");
  });

  it("returns 'other' for emoji-only / non-letter input", () => {
    expect(detectLanguage("🚀🎉🔥")).toBe("other");
  });

  it("returns 'other' for empty string", () => {
    expect(detectLanguage("")).toBe("other");
  });
});

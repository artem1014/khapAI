import { describe, expect, it } from "vitest";
import { AppError, isAppError } from "../../src/shared/errors/app-error.js";
import { APP_ERROR_CODES } from "../../src/shared/errors/error-codes.js";
import { getUserMessage } from "../../src/core/assistant/user-messages.js";

describe("AppError", () => {
  it("carries errorCode and userMessage", () => {
    const err = new AppError("PROVIDER_UNAVAILABLE", "service down");
    expect(err.errorCode).toBe("PROVIDER_UNAVAILABLE");
    expect(err.userMessage).toBe("service down");
    expect(err.name).toBe("AppError");
    expect(err.message).toContain("PROVIDER_UNAVAILABLE");
  });

  it("isAppError narrows correctly", () => {
    const err: unknown = new AppError("UNKNOWN_ERROR", "boom");
    expect(isAppError(err)).toBe(true);
    expect(isAppError(new Error("plain"))).toBe(false);
    expect(isAppError("string")).toBe(false);
  });

  it("preserves cause", () => {
    const cause = new Error("root");
    const err = new AppError("UNKNOWN_ERROR", "wrap", { cause });
    expect(err.cause).toBe(cause);
  });
});

describe("getUserMessage", () => {
  it("returns a non-empty RU and EN copy for every AppErrorCode", () => {
    for (const code of APP_ERROR_CODES) {
      const ru = getUserMessage(code, "ru");
      const en = getUserMessage(code, "en");
      expect(ru.length).toBeGreaterThan(0);
      expect(en.length).toBeGreaterThan(0);
      expect(ru).not.toBe(en);
    }
  });

  it("returns RU for unknown language preferences", () => {
    const ru = getUserMessage("PROVIDER_UNAVAILABLE", "ru");
    const other = getUserMessage("PROVIDER_UNAVAILABLE", "other");
    expect(other).toBe(ru);
  });

  it("returns non-empty copy for transient prompts (empty/too-long/unsupported)", () => {
    for (const key of ["EMPTY_INPUT_PROMPT", "TOO_LONG_PROMPT", "UNSUPPORTED_INPUT_TYPE"] as const) {
      expect(getUserMessage(key, "ru").length).toBeGreaterThan(0);
      expect(getUserMessage(key, "en").length).toBeGreaterThan(0);
    }
  });
});

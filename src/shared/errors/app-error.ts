import type { AppErrorCode } from "./error-codes.js";

export class AppError extends Error {
  public readonly errorCode: AppErrorCode;
  public readonly userMessage: string;
  public override readonly cause: unknown;

  public constructor(
    errorCode: AppErrorCode,
    userMessage: string,
    options?: { cause?: unknown },
  ) {
    super(`${errorCode}: ${userMessage}`);
    this.name = "AppError";
    this.errorCode = errorCode;
    this.userMessage = userMessage;
    this.cause = options?.cause;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

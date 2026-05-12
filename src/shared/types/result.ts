export type Result<T, E> =
  | { kind: "ok"; value: T }
  | { kind: "err"; error: E };

export function ok<T>(value: T): { kind: "ok"; value: T } {
  return { kind: "ok", value };
}

export function err<E>(error: E): { kind: "err"; error: E } {
  return { kind: "err", error };
}

export function isOk<T, E>(
  result: Result<T, E>,
): result is { kind: "ok"; value: T } {
  return result.kind === "ok";
}

export function isErr<T, E>(
  result: Result<T, E>,
): result is { kind: "err"; error: E } {
  return result.kind === "err";
}

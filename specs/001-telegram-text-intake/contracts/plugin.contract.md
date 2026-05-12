# Contract: `AssistantPlugin` (scaffolding)

This feature ships the plugin contract and an empty registry so that later
features (`002-reminders`, `003-notes`, `004-calendar`, …) plug in without
modifying the assistant core. There are **zero plugins registered** in this
feature; the contract exists to lock the shape in early.

This contract is copied verbatim from the constitution (Principle I and the
Technology Stack & Architecture section). It is reproduced here so consumers do
not need to chase definitions across files.

## Interface

```ts
import type { z } from "zod";

export interface PluginExecutionContext {
  userId: string;
  channel: "telegram";
  inputType: "text" | "voice";
  now: () => Date;
}

export interface AssistantPlugin<TInput, TResult> {
  name: string;
  description: string;
  toolName: string;
  inputSchema: z.ZodSchema<TInput>;
  requiresConfirmation(input: TInput): boolean;
  execute(input: TInput, context: PluginExecutionContext): Promise<TResult>;
}
```

## Registry contract

```ts
export interface PluginRegistry {
  register<TInput, TResult>(plugin: AssistantPlugin<TInput, TResult>): void;
  get(toolName: string): AssistantPlugin<unknown, unknown> | undefined;
  list(): ReadonlyArray<AssistantPlugin<unknown, unknown>>;
}
```

**Invariants:**

- `register` MUST reject a plugin whose `toolName` is already registered (throw
  `AppError(VALIDATION_ERROR, "duplicate toolName")`).
- `register` MUST reject a plugin whose `toolName` does not match the
  constitution's MCP naming convention
  `khapai_<plugin>_<provider>_<operation>` (regex enforced at registration).
- `get` is a pure lookup; it MUST NOT execute the plugin.
- `list` returns plugins in registration order; useful for generating OpenAI
  tool definitions in later features.

## Runner contract

```ts
export interface PluginRunner {
  run<TInput, TResult>(
    toolName: string,
    rawInput: unknown,
    context: PluginExecutionContext,
  ): Promise<
    | { kind: "ok"; result: TResult }
    | { kind: "needs-confirmation"; reason: string }
    | { kind: "error"; errorCode: AppErrorCode; userMessage: string }
  >;
}
```

The runner is the only allowed call path from the assistant core to a plugin.
It MUST:

1. Look up the plugin by `toolName` (return `error: VALIDATION_ERROR` if unknown).
2. Validate `rawInput` against the plugin's `inputSchema` (return
   `error: VALIDATION_ERROR` on failure).
3. Call `requiresConfirmation(input)`; if `true` AND the context lacks an
   approval token, return `kind: "needs-confirmation"`.
4. Call `execute(input, context)`; wrap thrown errors as
   `error: UNKNOWN_ERROR` after sanitising the message.

In this feature the runner is **defined and unit-tested but never invoked at
runtime** because the registry is empty.

## Tests in this feature

- `tests/unit/plugin-registry.test.ts`
  - Register a fake plugin → `get` and `list` return it.
  - Register two plugins with the same `toolName` → throws
    `VALIDATION_ERROR`.
  - Register a plugin whose `toolName` violates the naming regex → throws
    `VALIDATION_ERROR`.
  - Empty registry: `list()` returns `[]`, `get("anything")` returns `undefined`.
- `tests/unit/plugin-runner.test.ts` (smoke level only; live invocation tests
  arrive with the first real plugin feature):
  - Unknown `toolName` → returns `error: VALIDATION_ERROR`.
  - `rawInput` failing schema → returns `error: VALIDATION_ERROR`.

## Why ship this in the foundation feature

Adding `plugin.interface.ts` / `plugin.registry.ts` / `plugin-runner.ts` later
would force every later feature to also touch the assistant core to wire in
plugin dispatch. By committing the contract here, plugin features become purely
additive: register a new plugin module, write its provider adapter, done.

import { AppError, isAppError } from "../../shared/errors/app-error.js";
import type { AppErrorCode } from "../../shared/errors/error-codes.js";
import type { PluginExecutionContext } from "./plugin.interface.js";
import type { PluginRegistry } from "./plugin.registry.js";

export type PluginRunResult<TResult> =
  | { kind: "ok"; result: TResult }
  | { kind: "needs-confirmation"; reason: string }
  | { kind: "error"; errorCode: AppErrorCode; userMessage: string };

export interface PluginRunner {
  run<TResult>(
    toolName: string,
    rawInput: unknown,
    context: PluginExecutionContext,
  ): Promise<PluginRunResult<TResult>>;
}

export interface PluginRunnerDeps {
  registry: PluginRegistry;
  confirmationToken?: string | undefined;
}

export function createPluginRunner(deps: PluginRunnerDeps): PluginRunner {
  return {
    async run<TResult>(
      toolName: string,
      rawInput: unknown,
      context: PluginExecutionContext,
    ): Promise<PluginRunResult<TResult>> {
      const plugin = deps.registry.get(toolName);
      if (!plugin) {
        return {
          kind: "error",
          errorCode: "VALIDATION_ERROR",
          userMessage: `Unknown tool: ${toolName}`,
        };
      }

      const parsed = plugin.inputSchema.safeParse(rawInput);
      if (!parsed.success) {
        return {
          kind: "error",
          errorCode: "VALIDATION_ERROR",
          userMessage: "Invalid plugin input",
        };
      }

      if (plugin.requiresConfirmation(parsed.data) && !deps.confirmationToken) {
        return {
          kind: "needs-confirmation",
          reason: `Plugin ${plugin.toolName} requires explicit confirmation`,
        };
      }

      try {
        const result = (await plugin.execute(parsed.data, context)) as TResult;
        return { kind: "ok", result };
      } catch (error: unknown) {
        if (isAppError(error)) {
          return {
            kind: "error",
            errorCode: error.errorCode,
            userMessage: error.userMessage,
          };
        }
        return {
          kind: "error",
          errorCode: "UNKNOWN_ERROR",
          userMessage: "Plugin execution failed",
        };
      }
    },
  };
}

export { AppError };

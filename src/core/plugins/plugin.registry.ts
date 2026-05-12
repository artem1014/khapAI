import { AppError } from "../../shared/errors/app-error.js";
import type { AssistantPlugin } from "./plugin.interface.js";

const TOOL_NAME_PATTERN = /^khapai_[a-z0-9]+_[a-z0-9]+_[a-z0-9_]+$/;

export interface PluginRegistry {
  register<TInput, TResult>(plugin: AssistantPlugin<TInput, TResult>): void;
  get(toolName: string): AssistantPlugin<unknown, unknown> | undefined;
  list(): readonly AssistantPlugin<unknown, unknown>[];
}

export function createPluginRegistry(): PluginRegistry {
  const plugins = new Map<string, AssistantPlugin<unknown, unknown>>();
  const orderedToolNames: string[] = [];

  return {
    register<TInput, TResult>(plugin: AssistantPlugin<TInput, TResult>): void {
      if (!TOOL_NAME_PATTERN.test(plugin.toolName)) {
        throw new AppError(
          "VALIDATION_ERROR",
          `plugin toolName "${plugin.toolName}" does not match khapai_<plugin>_<provider>_<operation>`,
        );
      }
      if (plugins.has(plugin.toolName)) {
        throw new AppError(
          "VALIDATION_ERROR",
          `duplicate toolName "${plugin.toolName}"`,
        );
      }
      plugins.set(
        plugin.toolName,
        plugin as unknown as AssistantPlugin<unknown, unknown>,
      );
      orderedToolNames.push(plugin.toolName);
    },
    get(toolName: string): AssistantPlugin<unknown, unknown> | undefined {
      return plugins.get(toolName);
    },
    list(): readonly AssistantPlugin<unknown, unknown>[] {
      return orderedToolNames.map((name) => {
        const plugin = plugins.get(name);
        if (!plugin) {
          throw new AppError("UNKNOWN_ERROR", "plugin registry index drift");
        }
        return plugin;
      });
    },
  };
}

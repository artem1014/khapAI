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

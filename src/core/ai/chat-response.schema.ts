import { z } from "zod";

export const ChatResponseSchema = z.object({
  model: z.string().min(1),
  choices: z
    .array(
      z.object({
        message: z.object({
          role: z.string().optional(),
          content: z.string().min(1),
        }),
      }),
    )
    .min(1),
});

export type ChatResponse = z.infer<typeof ChatResponseSchema>;

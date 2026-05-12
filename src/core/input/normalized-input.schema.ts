import { z } from "zod";

export const TranscriptionSchema = z.object({
  provider: z.literal("openai"),
  confidence: z.number().min(0).max(1).optional(),
  language: z.string().min(2).max(8).optional(),
});

export const NormalizedUserInputSchema = z
  .object({
    userId: z.string().uuid(),
    channel: z.literal("telegram"),
    inputType: z.enum(["text", "voice"]),
    text: z.string().min(1).max(4000),
    originalText: z.string().optional(),
    transcription: TranscriptionSchema.optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((v) => v.inputType === "voice" || v.transcription === undefined, {
    message: "transcription MUST be absent when inputType is 'text'",
    path: ["transcription"],
  });

export type NormalizedUserInput = z.infer<typeof NormalizedUserInputSchema>;
export type Transcription = z.infer<typeof TranscriptionSchema>;

import { z } from "zod";

export const UuidSchema = z.string().uuid();

export const IsoDateSchema = z.string().refine(
  (v) => !Number.isNaN(Date.parse(v)),
  { message: "must be an ISO-8601 date string" },
);

export const TimezoneSchema = z.string().default("Europe/Belgrade");

export const LanguageHintSchema = z.enum(["ru", "en"]).optional();

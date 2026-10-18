import { z } from "zod";

const childSchema = z.object({
  name: z.string().min(1, "Child name is required"),
  aliases: z.array(z.string()).default([]),
  school: z.string().min(1, "Child school is required"),
  startedKindergarten: z
    .number()
    .int("startedKindergarten must be a whole year")
    .min(1990, "startedKindergarten must be 1990 or later")
    .max(2100, "startedKindergarten must be 2100 or earlier"),
});

const reviewHintsSchema = z
  .object({
    lowConfidenceThreshold: z.number().min(0).max(1).default(0.8),
    priorityActionTypes: z.array(z.string()).default([]),
  })
  .optional();

export const familyConfigSchema = z.object({
  timezone: z.string().min(1, "timezone is required"),
  schoolCalendarId: z.string().min(1, "schoolCalendarId is required"),
  gmailLabel: z.string().min(1, "gmailLabel is required"),
  children: z.array(childSchema).min(1, "At least one child must be configured"),
  defaultEventDurationMinutes: z.number().int().positive(),
  defaultAllDayReminderMinutes: z.array(z.number().int()),
  defaultTimedEventReminderMinutes: z.array(z.number().int()),
  interpretationGuidelines: z.array(z.string()).default([]),
  reviewHints: reviewHintsSchema,
});

export type FamilyConfig = z.infer<typeof familyConfigSchema>;

export const cloudFamilyConfigSchema = familyConfigSchema.omit({ gmailLabel: true });
export type CloudFamilyConfig = z.infer<typeof cloudFamilyConfigSchema>;

import { z } from "zod";
import { BOOKING_FIELDS, VALIDATION_CODES, type ValidationIssue } from "./types";

/**
 * Wire-format schemas. They check only the *shape* of the data; business rules
 * (formats, durations, overlaps…) live in `rules.ts` so that they produce
 * user-facing messages.
 */
export const bookingInputSchema = z.object({
  date: z.string(),
  start: z.string(),
  end: z.string(),
  title: z.string().optional(),
});

export const bookingPatchSchema = bookingInputSchema.partial();

export const bookingSchema = bookingInputSchema.extend({ id: z.string() });

export const bookingListSchema = z.array(bookingSchema);

export const validationIssueSchema = z.object({
  code: z.enum(VALIDATION_CODES),
  field: z.enum([...BOOKING_FIELDS, "form"]),
  message: z.string(),
  conflicts: bookingListSchema.optional(),
}) satisfies z.ZodType<ValidationIssue>;

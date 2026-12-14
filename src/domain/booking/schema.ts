import { z } from "zod";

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

import type { DateString, TimeString } from "./time";

export type Booking = {
  id: string;
  date: DateString;
  start: TimeString;
  end: TimeString;
  title?: string;
};

/** Payload for creating a booking (and the full shape of an update). */
export type BookingInput = Omit<Booking, "id">;

/** PATCH payload: any subset of the editable fields. */
export type BookingPatch = Partial<BookingInput>;

export type BookingStatus = "past" | "ongoing" | "upcoming";

export const BOOKING_FIELDS = ["date", "start", "end", "title"] as const;
export type BookingField = (typeof BOOKING_FIELDS)[number];

export const VALIDATION_CODES = [
  "INVALID_DATE",
  "INVALID_TIME",
  "OUTSIDE_WORKDAY",
  "END_NOT_AFTER_START",
  "TOO_SHORT",
  "TOO_LONG",
  "PAST_DATE",
  "PAST_TIME",
  "TITLE_TOO_LONG",
  "BOOKING_STARTED",
  "BOOKING_FINISHED",
  "OVERLAP",
] as const;
export type ValidationCode = (typeof VALIDATION_CODES)[number];

export type ValidationIssue = {
  code: ValidationCode;
  /** `form` is used for issues that concern the whole booking (overlaps, locks). */
  field: BookingField | "form";
  message: string;
  /** Present for `OVERLAP`: the bookings the interval collides with. */
  conflicts?: Booking[];
};

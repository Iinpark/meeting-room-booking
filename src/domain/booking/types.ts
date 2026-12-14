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

export type BookingField = "date" | "start" | "end" | "title";

export type ValidationCode =
  | "INVALID_DATE"
  | "INVALID_TIME"
  | "OUTSIDE_WORKDAY"
  | "END_NOT_AFTER_START"
  | "TOO_SHORT"
  | "TOO_LONG"
  | "PAST_DATE"
  | "PAST_TIME"
  | "TITLE_TOO_LONG"
  | "OVERLAP";

export type ValidationIssue = {
  code: ValidationCode;
  /** `form` is used for issues that concern the whole interval (overlaps). */
  field: BookingField | "form";
  message: string;
  /** Present for `OVERLAP`: the bookings the interval collides with. */
  conflicts?: Booking[];
};

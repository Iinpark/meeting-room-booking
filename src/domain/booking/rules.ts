import { BOOKING_RULES } from "./constants";
import {
  formatTimeRange,
  isDateString,
  isTimeString,
  timeToMinutes,
  type ZonedNow,
} from "./time";
import type {
  Booking,
  BookingInput,
  BookingStatus,
  ValidationIssue,
} from "./types";

const WORKDAY_START = timeToMinutes(BOOKING_RULES.workdayStart);
const WORKDAY_END = timeToMinutes(BOOKING_RULES.workdayEnd);

/** Half-open intervals: touching boundaries (10:00–11:00 / 11:00–12:00) do not overlap. */
export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function findConflicts(
  interval: Pick<Booking, "date" | "start" | "end">,
  existing: readonly Booking[],
  excludeId?: string,
): Booking[] {
  const start = timeToMinutes(interval.start);
  const end = timeToMinutes(interval.end);
  return existing.filter(
    (booking) =>
      booking.id !== excludeId &&
      booking.date === interval.date &&
      intervalsOverlap(
        start,
        end,
        timeToMinutes(booking.start),
        timeToMinutes(booking.end),
      ),
  );
}

export function getBookingStatus(booking: Booking, now: ZonedNow): BookingStatus {
  if (booking.date < now.date) return "past";
  if (booking.date > now.date) return "upcoming";
  if (timeToMinutes(booking.end) <= now.minutes) return "past";
  if (timeToMinutes(booking.start) <= now.minutes) return "ongoing";
  return "upcoming";
}

/** Finished bookings are history and stay read-only. */
export function canEditBooking(booking: Booking, now: ZonedNow): boolean {
  return getBookingStatus(booking, now) !== "past";
}

/** A meeting that has already started cannot be erased from the schedule. */
export function canDeleteBooking(booking: Booking, now: ZonedNow): boolean {
  return getBookingStatus(booking, now) === "upcoming";
}

export function describeBooking(booking: Booking): string {
  const range = formatTimeRange(booking.start, booking.end);
  return booking.title ? `${range} «${booking.title}»` : range;
}

export type ValidationContext = {
  now: ZonedNow;
  /** Known bookings; only those on the input's date are considered. */
  existing: readonly Booking[];
  /** The booking being edited, if any. It never conflicts with itself. */
  original?: Booking;
};

/**
 * Validates a booking against every business rule and returns all issues
 * (an empty array means the booking is valid). Pure and deterministic:
 * the caller supplies "now" and the known bookings.
 */
export function validateBooking(
  input: BookingInput,
  { now, existing, original }: ValidationContext,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isDateString(input.date)) {
    issues.push({
      code: "INVALID_DATE",
      field: "date",
      message: "Укажите корректную дату",
    });
  }
  if (!isTimeString(input.start)) {
    issues.push({
      code: "INVALID_TIME",
      field: "start",
      message: "Укажите время начала в формате ЧЧ:ММ",
    });
  }
  if (!isTimeString(input.end)) {
    issues.push({
      code: "INVALID_TIME",
      field: "end",
      message: "Укажите время окончания в формате ЧЧ:ММ",
    });
  }
  if (input.title && input.title.length > BOOKING_RULES.titleMaxLength) {
    issues.push({
      code: "TITLE_TOO_LONG",
      field: "title",
      message: `Название — не длиннее ${BOOKING_RULES.titleMaxLength} символов`,
    });
  }
  // Interval rules make no sense on malformed values.
  if (issues.some((issue) => issue.field !== "title")) return issues;

  const start = timeToMinutes(input.start);
  const end = timeToMinutes(input.end);
  const workday = formatTimeRange(
    BOOKING_RULES.workdayStart,
    BOOKING_RULES.workdayEnd,
  );

  // Rule 1: inside the working day.
  if (start < WORKDAY_START || start >= WORKDAY_END) {
    issues.push({
      code: "OUTSIDE_WORKDAY",
      field: "start",
      message: `Начало — в пределах рабочего дня (${workday})`,
    });
  }
  if (end <= WORKDAY_START || end > WORKDAY_END) {
    issues.push({
      code: "OUTSIDE_WORKDAY",
      field: "end",
      message: `Окончание — в пределах рабочего дня (${workday})`,
    });
  }

  // Rules 2–4: order and duration.
  const duration = end - start;
  if (duration <= 0) {
    issues.push({
      code: "END_NOT_AFTER_START",
      field: "end",
      message: "Окончание должно быть позже начала",
    });
  } else if (duration < BOOKING_RULES.minDurationMinutes) {
    issues.push({
      code: "TOO_SHORT",
      field: "end",
      message: `Минимальная длительность — ${BOOKING_RULES.minDurationMinutes} минут`,
    });
  } else if (duration > BOOKING_RULES.maxDurationMinutes) {
    issues.push({
      code: "TOO_LONG",
      field: "end",
      message: `Максимальная длительность — ${BOOKING_RULES.maxDurationMinutes / 60} часа`,
    });
  }

  // Edited bookings that already started: history stays intact.
  const originalStatus = original ? getBookingStatus(original, now) : undefined;
  if (originalStatus === "past") {
    issues.push({
      code: "BOOKING_FINISHED",
      field: "form",
      message: "Встреча уже завершилась — изменить её нельзя",
    });
    return issues;
  }
  if (original && originalStatus === "ongoing") {
    const movedField =
      input.date !== original.date ? "date" : input.start !== original.start ? "start" : null;
    if (movedField) {
      issues.push({
        code: "BOOKING_STARTED",
        field: movedField,
        message: "Встреча уже идёт — дату и время начала изменить нельзя",
      });
    }
  }

  // Rule 6: no booking in the past.
  if (input.date < now.date) {
    issues.push({
      code: "PAST_DATE",
      field: "date",
      message: "Нельзя бронировать на прошедшую дату",
    });
  } else if (input.date === now.date) {
    // An in-progress meeting keeps its (already past) start when edited,
    // e.g. to extend it.
    const keepsOriginalStart =
      originalStatus === "ongoing" &&
      original?.date === input.date &&
      original.start === input.start;

    const startAlreadyReported = issues.some((issue) => issue.field === "start");
    if (start < now.minutes && !keepsOriginalStart && !startAlreadyReported) {
      issues.push({
        code: "PAST_TIME",
        field: "start",
        message: "Время начала уже прошло",
      });
    } else if (end <= now.minutes) {
      issues.push({
        code: "PAST_TIME",
        field: "end",
        message: "Время окончания уже прошло",
      });
    }
  }

  // Rules 5 & 7: no overlaps, the edited booking excluded.
  if (duration > 0) {
    const conflicts = findConflicts(input, existing, original?.id);
    if (conflicts.length > 0) {
      issues.push({
        code: "OVERLAP",
        field: "form",
        message: `Время пересекается с бронью ${conflicts.map(describeBooking).join(", ")}`,
        conflicts,
      });
    }
  }

  return issues;
}

/** Trims the title and drops it when empty, so "   " is stored as no title. */
export function normalizeBookingInput(input: BookingInput): BookingInput {
  const title = input.title?.trim();
  return {
    date: input.date.trim(),
    start: input.start.trim(),
    end: input.end.trim(),
    ...(title ? { title } : {}),
  };
}

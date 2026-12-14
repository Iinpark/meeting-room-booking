import { BOOKING_RULES } from "./constants";
import { findConflicts } from "./rules";
import {
  isTimeString,
  minutesToTime,
  timeToMinutes,
  type DateString,
  type TimeString,
  type ZonedNow,
} from "./time";
import type { Booking } from "./types";

const WORKDAY_START = timeToMinutes(BOOKING_RULES.workdayStart);
const WORKDAY_END = timeToMinutes(BOOKING_RULES.workdayEnd);
const STEP = BOOKING_RULES.slotStepMinutes;
const MIN = BOOKING_RULES.minDurationMinutes;
const MAX = BOOKING_RULES.maxDurationMinutes;

export type UnavailableReason = "past" | "busy";

export type TimeOption = {
  value: TimeString;
  disabled: boolean;
  reason?: UnavailableReason;
};

/** Interval in minutes since midnight, half-open: [start, end). */
export type MinuteInterval = { start: number; end: number };

type SlotContext = {
  date: DateString;
  /** Bookings of `date`. */
  bookings: readonly Booking[];
  now: ZonedNow;
  /** The booking being edited: excluded from conflicts, keeps its own start. */
  original?: Booking;
};

/** First minute of `date` that can still be booked, or `null` for past dates. */
export function firstBookableMinute(date: DateString, now: ZonedNow): number | null {
  if (date < now.date) return null;
  if (date > now.date) return WORKDAY_START;
  return Math.max(WORKDAY_START, now.minutes);
}

function isPast(date: DateString, minute: number, now: ZonedNow): boolean {
  const first = firstBookableMinute(date, now);
  return first === null || minute < first;
}

function isBusy(
  date: DateString,
  start: number,
  end: number,
  bookings: readonly Booking[],
  original?: Booking,
): boolean {
  return (
    findConflicts(
      { date, start: minutesToTime(start), end: minutesToTime(end) },
      bookings,
      original?.id,
    ).length > 0
  );
}

/**
 * Start-time choices on the UI grid. A start is unavailable when it is in the
 * past or when even the minimal meeting starting there would hit a booking.
 */
export function getStartOptions({ date, bookings, now, original }: SlotContext): TimeOption[] {
  const options: TimeOption[] = [];
  for (let minute = WORKDAY_START; minute + MIN <= WORKDAY_END; minute += STEP) {
    const value = minutesToTime(minute);
    const keepsOriginal = original?.date === date && original.start === value;

    if (isPast(date, minute, now) && !keepsOriginal) {
      options.push({ value, disabled: true, reason: "past" });
    } else if (isBusy(date, minute, minute + MIN, bookings, original)) {
      options.push({ value, disabled: true, reason: "busy" });
    } else {
      options.push({ value, disabled: false });
    }
  }
  return options;
}

/**
 * End-time choices for a given start: only durations allowed by the rules
 * (30 min – 2 h, inside the working day); busy or past ends are disabled.
 */
export function getEndOptions({
  date,
  bookings,
  now,
  original,
  start,
}: SlotContext & { start: TimeString }): TimeOption[] {
  if (!isTimeString(start)) return [];
  const startMinute = timeToMinutes(start);
  const options: TimeOption[] = [];
  const last = Math.min(startMinute + MAX, WORKDAY_END);

  for (let minute = startMinute + MIN; minute <= last; minute += STEP) {
    const value = minutesToTime(minute);
    if (date < now.date || (date === now.date && minute <= now.minutes)) {
      options.push({ value, disabled: true, reason: "past" });
    } else if (isBusy(date, startMinute, minute, bookings, original)) {
      options.push({ value, disabled: true, reason: "busy" });
    } else {
      options.push({ value, disabled: false });
    }
  }
  return options;
}

/**
 * Bookable free gaps of the day (from "now" rounded up to the grid for today).
 * Gaps shorter than the minimal duration are returned too: the UI shows them
 * as free but not bookable.
 */
export function getFreeIntervals({
  date,
  bookings,
  now,
}: Omit<SlotContext, "original">): MinuteInterval[] {
  const first = firstBookableMinute(date, now);
  if (first === null) return [];

  // Gaps are aligned to the UI grid, so a booking ending off-grid (the API
  // accepts any HH:mm) never yields a start time the pickers cannot show.
  const ceilToStep = (minute: number) => Math.ceil(minute / STEP) * STEP;
  const floorToStep = (minute: number) => Math.floor(minute / STEP) * STEP;

  let cursor = ceilToStep(first);
  const gaps: MinuteInterval[] = [];
  const sorted = bookings
    .filter((booking) => booking.date === date)
    .map((booking) => ({
      start: timeToMinutes(booking.start),
      end: timeToMinutes(booking.end),
    }))
    .sort((a, b) => a.start - b.start);

  for (const booking of sorted) {
    const gapEnd = floorToStep(booking.start);
    if (gapEnd > cursor) gaps.push({ start: cursor, end: gapEnd });
    cursor = Math.max(cursor, ceilToStep(booking.end));
  }
  if (cursor < WORKDAY_END) gaps.push({ start: cursor, end: WORKDAY_END });

  return gaps.filter((gap) => gap.end > gap.start);
}

export function isBookableGap(gap: MinuteInterval): boolean {
  return gap.end - gap.start >= MIN;
}

/** Proposes an interval inside a gap: the preferred duration, if it fits. */
export function suggestIntervalInGap(
  gap: MinuteInterval,
  preferredMinutes = 60,
): { start: TimeString; end: TimeString } | null {
  if (!isBookableGap(gap)) return null;
  const duration = Math.min(preferredMinutes, gap.end - gap.start, MAX);
  return {
    start: minutesToTime(gap.start),
    end: minutesToTime(gap.start + duration),
  };
}

/** First bookable interval of the day, used to prefill "New booking". */
export function suggestInterval(
  context: Omit<SlotContext, "original">,
  preferredMinutes = 60,
): { start: TimeString; end: TimeString } | null {
  const gap = getFreeIntervals(context).find(isBookableGap);
  return gap ? suggestIntervalInGap(gap, preferredMinutes) : null;
}

/**
 * After the start changes, keeps the previous duration when possible,
 * otherwise picks the closest available end.
 */
export function pickEnd(
  start: TimeString,
  preferredDuration: number,
  endOptions: readonly TimeOption[],
): TimeString | null {
  const startMinute = timeToMinutes(start);
  const available = endOptions.filter((option) => !option.disabled);
  if (available.length === 0) return null;

  return available.reduce((best, option) => {
    const distance = Math.abs(timeToMinutes(option.value) - startMinute - preferredDuration);
    const bestDistance = Math.abs(timeToMinutes(best.value) - startMinute - preferredDuration);
    return distance < bestDistance ? option : best;
  }).value;
}

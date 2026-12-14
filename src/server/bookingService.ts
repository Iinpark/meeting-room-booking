import {
  BOOKING_RULES,
  canDeleteBooking,
  canEditBooking,
  getBookingStatus,
  isDateString,
  minutesToTime,
  normalizeBookingInput,
  timeToMinutes,
  validateBooking,
  type Booking,
  type BookingInput,
  type BookingPatch,
  type DateString,
  type ValidationIssue,
  type ZonedNow,
} from "@/domain/booking";
import type { BookingRepository } from "./bookingRepository";

export type ServiceError =
  | { code: "VALIDATION_ERROR"; message: string; issues: ValidationIssue[] }
  | {
      code: "CONFLICT";
      message: string;
      issues: ValidationIssue[];
      conflicts: Booking[];
    }
  | { code: "NOT_FOUND"; message: string }
  | { code: "BOOKING_LOCKED"; message: string };

export type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: ServiceError };

export type WriteOptions = {
  /** Demo: another user books the same slot just before this write. */
  simulateConflict?: boolean;
};

type Dependencies = {
  repository: BookingRepository;
  now: () => ZonedNow;
  generateId: () => string;
};

const NOT_FOUND: ServiceResult<never> = {
  ok: false,
  error: { code: "NOT_FOUND", message: "Бронь не найдена — возможно, её уже удалили" },
};

/**
 * Server-side source of truth for the business rules. Every write validates
 * against the current state of the repository and is applied synchronously,
 * so check-and-save cannot interleave with another request.
 */
export function createBookingService({ repository, now, generateId }: Dependencies) {
  function validateAndSave(
    candidate: Booking,
    original: Booking | undefined,
    options: WriteOptions,
  ): ServiceResult<Booking> {
    const { id, ...rest } = candidate;
    const input = normalizeBookingInput(rest);
    const currentNow = now();
    const validate = () =>
      validateBooking(input, {
        now: currentNow,
        existing: repository.listByDate(input.date),
        original,
      });

    let issues = validate();
    if (options.simulateConflict && issues.length === 0) {
      const competitor = buildCompetitor(input, original, generateId());
      // The competitor is a real booking: it must itself satisfy every rule.
      const competitorIsValid =
        competitor !== null &&
        validateBooking(competitor, {
          now: currentNow,
          existing: repository.listByDate(competitor.date),
        }).length === 0;
      if (competitor && competitorIsValid) {
        repository.save(competitor);
        issues = validate();
      }
    }

    const ruleIssues = issues.filter((issue) => issue.code !== "OVERLAP");
    if (ruleIssues.length > 0) {
      return {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: ruleIssues[0].message,
          issues,
        },
      };
    }

    const overlap = issues.find((issue) => issue.code === "OVERLAP");
    if (overlap) {
      return {
        ok: false,
        error: {
          code: "CONFLICT",
          message: overlap.message,
          issues,
          conflicts: overlap.conflicts ?? [],
        },
      };
    }

    const booking: Booking = { id, ...input };
    repository.save(booking);
    return { ok: true, value: booking };
  }

  return {
    list(date: DateString): ServiceResult<Booking[]> {
      if (!isDateString(date)) {
        const message = "Параметр date должен быть в формате YYYY-MM-DD";
        return {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message,
            issues: [{ code: "INVALID_DATE", field: "date", message }],
          },
        };
      }
      return { ok: true, value: repository.listByDate(date) };
    },

    create(input: BookingInput, options: WriteOptions = {}): ServiceResult<Booking> {
      return validateAndSave({ ...input, id: generateId() }, undefined, options);
    },

    update(
      id: string,
      patch: BookingPatch,
      options: WriteOptions = {},
    ): ServiceResult<Booking> {
      const existing = repository.get(id);
      if (!existing) return NOT_FOUND;
      if (!canEditBooking(existing, now())) {
        return {
          ok: false,
          error: {
            code: "BOOKING_LOCKED",
            message: "Бронь уже завершилась — изменить её нельзя",
          },
        };
      }

      const definedPatch = Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== undefined),
      ) as BookingPatch;
      const merged = { ...existing, ...definedPatch };
      return validateAndSave(merged, existing, options);
    },

    remove(id: string): ServiceResult<void> {
      const existing = repository.get(id);
      if (!existing) return NOT_FOUND;

      const currentNow = now();
      if (!canDeleteBooking(existing, currentNow)) {
        const message =
          getBookingStatus(existing, currentNow) === "ongoing"
            ? "Встреча уже идёт — удалить её нельзя"
            : "Бронь уже завершилась — удалить её нельзя";
        return { ok: false, error: { code: "BOOKING_LOCKED", message } };
      }

      repository.remove(id);
      return { ok: true, value: undefined };
    },
  };
}

export type BookingService = ReturnType<typeof createBookingService>;

/**
 * Builds the "other user's" booking for the conflict simulation. When editing,
 * it takes the part of the requested time the edited booking does not already
 * hold (so the store never contains overlapping bookings), stretched away from
 * the edited booking up to the minimal duration. The caller validates it.
 */
function buildCompetitor(
  input: BookingInput,
  original: Booking | undefined,
  id: string,
): Booking | null {
  let start = timeToMinutes(input.start);
  let end = timeToMinutes(input.end);

  if (original && original.date === input.date) {
    const originalStart = timeToMinutes(original.start);
    const originalEnd = timeToMinutes(original.end);
    if (start < originalStart) {
      end = Math.min(end, originalStart);
      start = Math.min(start, end - BOOKING_RULES.minDurationMinutes);
    } else if (end > originalEnd) {
      start = Math.max(start, originalEnd);
      end = Math.max(end, start + BOOKING_RULES.minDurationMinutes);
    } else {
      return null; // shrinking inside its own slot cannot conflict
    }
  }

  return {
    id,
    date: input.date,
    start: minutesToTime(start),
    end: minutesToTime(end),
    title: "Бронь другого сотрудника",
  };
}

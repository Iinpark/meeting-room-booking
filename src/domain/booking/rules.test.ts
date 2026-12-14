import { describe, expect, it } from "vitest";
import {
  canDeleteBooking,
  canEditBooking,
  findConflicts,
  getBookingStatus,
  normalizeBookingInput,
  validateBooking,
} from "./rules";
import type { Booking, BookingInput, ValidationCode } from "./types";
import type { ZonedNow } from "./time";

const TODAY = "2026-12-14";
const TOMORROW = "2026-12-15";
const YESTERDAY = "2026-12-13";
/** 12:10 in the room's time zone. */
const NOW: ZonedNow = { date: TODAY, minutes: 12 * 60 + 10 };

const booking = (start: string, end: string, extra: Partial<Booking> = {}): Booking => ({
  id: `${start}-${end}`,
  date: TOMORROW,
  start,
  end,
  ...extra,
});

function codes(
  input: Partial<BookingInput>,
  existing: Booking[] = [],
  original?: Booking,
): ValidationCode[] {
  const full: BookingInput = { date: TOMORROW, start: "10:00", end: "11:00", ...input };
  return validateBooking(full, { now: NOW, existing, original }).map((issue) => issue.code);
}

describe("validateBooking", () => {
  it("accepts a valid booking", () => {
    expect(codes({})).toEqual([]);
  });

  describe("format", () => {
    it.each(["2026-13-01", "2026-02-30", "14.12.2026", ""])("rejects date %s", (date) => {
      expect(codes({ date })).toEqual(["INVALID_DATE"]);
    });

    it.each(["9:00", "24:00", "10:60", "10-00"])("rejects time %s", (start) => {
      expect(codes({ start })).toEqual(["INVALID_TIME"]);
    });

    it("rejects a title longer than 80 characters", () => {
      expect(codes({ title: "x".repeat(81) })).toEqual(["TITLE_TOO_LONG"]);
    });
  });

  describe("rule 1: working day 09:00–18:00", () => {
    it("allows the full day edges", () => {
      expect(codes({ start: "09:00", end: "10:00" })).toEqual([]);
      expect(codes({ start: "17:00", end: "18:00" })).toEqual([]);
    });

    it("rejects a start before 09:00", () => {
      expect(codes({ start: "08:30", end: "09:30" })).toEqual(["OUTSIDE_WORKDAY"]);
    });

    it("rejects an end after 18:00", () => {
      expect(codes({ start: "17:30", end: "18:15" })).toEqual(["OUTSIDE_WORKDAY"]);
    });
  });

  describe("rules 2–4: order and duration", () => {
    it("rejects start == end and start > end", () => {
      expect(codes({ start: "10:00", end: "10:00" })).toEqual(["END_NOT_AFTER_START"]);
      expect(codes({ start: "11:00", end: "10:00" })).toEqual(["END_NOT_AFTER_START"]);
    });

    it("enforces the 30 minute minimum (inclusive)", () => {
      expect(codes({ start: "10:00", end: "10:29" })).toEqual(["TOO_SHORT"]);
      expect(codes({ start: "10:00", end: "10:30" })).toEqual([]);
    });

    it("enforces the 2 hour maximum (inclusive)", () => {
      expect(codes({ start: "10:00", end: "12:00" })).toEqual([]);
      expect(codes({ start: "10:00", end: "12:01" })).toEqual(["TOO_LONG"]);
    });
  });

  describe("rule 5: no overlaps", () => {
    const existing = [booking("11:00", "12:00", { title: "Daily" })];

    it("treats touching boundaries as no conflict", () => {
      expect(codes({ start: "10:00", end: "11:00" }, existing)).toEqual([]);
      expect(codes({ start: "12:00", end: "13:00" }, existing)).toEqual([]);
    });

    it.each([
      ["10:30", "11:30"],
      ["11:30", "12:30"],
      ["11:15", "11:45"],
      ["10:30", "12:30"],
      ["11:00", "12:00"],
    ])("rejects %s–%s", (start, end) => {
      expect(codes({ start, end }, existing)).toEqual(["OVERLAP"]);
    });

    it("lists the conflicting bookings in the issue", () => {
      const [issue] = validateBooking(
        { date: TOMORROW, start: "10:30", end: "11:30" },
        { now: NOW, existing },
      );
      expect(issue.conflicts).toEqual(existing);
      expect(issue.message).toContain("11:00–12:00 «Daily»");
    });

    it("ignores bookings of other dates", () => {
      expect(codes({ date: "2026-12-20", start: "11:00", end: "12:00" }, existing)).toEqual([]);
    });
  });

  describe("rule 6: no booking in the past", () => {
    it("rejects past dates", () => {
      expect(codes({ date: YESTERDAY })).toEqual(["PAST_DATE"]);
    });

    it("rejects a start earlier than now today", () => {
      expect(codes({ date: TODAY, start: "12:00", end: "13:00" })).toEqual(["PAST_TIME"]);
    });

    it("accepts a start equal to or later than now today", () => {
      expect(codes({ date: TODAY, start: "12:10", end: "13:00" })).toEqual([]);
      expect(codes({ date: TODAY, start: "12:15", end: "13:00" })).toEqual([]);
    });
  });

  describe("rule 7: editing", () => {
    it("does not conflict with itself", () => {
      const original = booking("10:00", "11:00");
      expect(codes({ start: "10:00", end: "11:30" }, [original], original)).toEqual([]);
      expect(codes({ start: "10:30", end: "11:30" }, [original], original)).toEqual([]);
    });

    it("still conflicts with other bookings", () => {
      const original = booking("10:00", "11:00");
      const other = booking("11:00", "12:00");
      expect(codes({ start: "10:00", end: "11:30" }, [original, other], original)).toEqual([
        "OVERLAP",
      ]);
    });

    it("lets an ongoing meeting keep its past start, e.g. to be extended", () => {
      const ongoing = booking("11:30", "12:30", { date: TODAY });
      expect(codes({ date: TODAY, start: "11:30", end: "13:00" }, [ongoing], ongoing)).toEqual([]);
    });

    it("does not let an ongoing meeting move its start", () => {
      const ongoing = booking("11:30", "12:30", { date: TODAY });
      expect(codes({ date: TODAY, start: "11:45", end: "12:30" }, [ongoing], ongoing)).toEqual([
        "BOOKING_STARTED",
      ]);
      // Moving it into the future would erase a meeting that already happened.
      expect(codes({ date: TODAY, start: "12:30", end: "13:30" }, [ongoing], ongoing)).toEqual([
        "BOOKING_STARTED",
      ]);
    });

    it("does not let an ongoing meeting move to another date", () => {
      const ongoing = booking("11:30", "12:30", { date: TODAY });
      expect(codes({ date: TOMORROW, start: "11:30", end: "12:30" }, [ongoing], ongoing)).toEqual([
        "BOOKING_STARTED",
      ]);
    });

    it("rejects any change to a finished booking", () => {
      const finished = booking("11:00", "12:00", { date: TODAY });
      expect(codes({ date: TODAY, start: "11:00", end: "13:00" }, [finished], finished)).toEqual([
        "BOOKING_FINISHED",
      ]);
    });

    it("does not let an ongoing meeting end in the past", () => {
      const ongoing = booking("11:30", "12:30", { date: TODAY });
      expect(codes({ date: TODAY, start: "11:30", end: "12:00" }, [ongoing], ongoing)).toEqual([
        "PAST_TIME",
      ]);
    });
  });
});

describe("booking status", () => {
  it.each<[Booking, ReturnType<typeof getBookingStatus>, boolean, boolean]>([
    [booking("10:00", "11:00", { date: YESTERDAY }), "past", false, false],
    [booking("11:00", "12:10", { date: TODAY }), "past", false, false],
    [booking("12:00", "13:00", { date: TODAY }), "ongoing", true, false],
    [booking("12:10", "13:00", { date: TODAY }), "ongoing", true, false],
    [booking("12:30", "13:00", { date: TODAY }), "upcoming", true, true],
    [booking("09:00", "10:00", { date: TOMORROW }), "upcoming", true, true],
  ])("%o is %s", (value, status, editable, deletable) => {
    expect(getBookingStatus(value, NOW)).toBe(status);
    expect(canEditBooking(value, NOW)).toBe(editable);
    expect(canDeleteBooking(value, NOW)).toBe(deletable);
  });
});

describe("findConflicts", () => {
  it("excludes the given id", () => {
    const a = booking("10:00", "11:00");
    expect(findConflicts(a, [a])).toEqual([a]);
    expect(findConflicts(a, [a], a.id)).toEqual([]);
  });
});

describe("normalizeBookingInput", () => {
  it("trims the title and drops an empty one", () => {
    expect(normalizeBookingInput({ date: TODAY, start: "10:00", end: "11:00", title: "  Sync " }))
      .toEqual({ date: TODAY, start: "10:00", end: "11:00", title: "Sync" });
    expect(normalizeBookingInput({ date: TODAY, start: "10:00", end: "11:00", title: "   " }))
      .toEqual({ date: TODAY, start: "10:00", end: "11:00" });
  });
});

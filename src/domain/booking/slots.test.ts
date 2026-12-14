import { describe, expect, it } from "vitest";
import {
  getEndOptions,
  getFreeIntervals,
  getStartOptions,
  pickEnd,
  suggestInterval,
} from "./slots";
import type { Booking } from "./types";
import type { ZonedNow } from "./time";

const TODAY = "2026-12-14";
const TOMORROW = "2026-12-15";
const NOW: ZonedNow = { date: TODAY, minutes: 12 * 60 + 10 }; // 12:10

const booking = (start: string, end: string, date = TOMORROW): Booking => ({
  id: `${date}-${start}`,
  date,
  start,
  end,
});

const disabledValues = (options: { value: string; disabled: boolean }[]) =>
  options.filter((option) => option.disabled).map((option) => option.value);

describe("getStartOptions", () => {
  it("offers 09:00–17:30 with a 15 minute step", () => {
    const options = getStartOptions({ date: TOMORROW, bookings: [], now: NOW });
    expect(options[0].value).toBe("09:00");
    expect(options.at(-1)?.value).toBe("17:30");
    expect(options).toHaveLength(35);
    expect(disabledValues(options)).toEqual([]);
  });

  it("disables past starts for today", () => {
    const options = getStartOptions({ date: TODAY, bookings: [], now: NOW });
    const firstEnabled = options.find((option) => !option.disabled);
    expect(firstEnabled?.value).toBe("12:15");
    expect(options.find((option) => option.value === "12:00")?.reason).toBe("past");
  });

  it("disables starts that leave less than 30 minutes before a booking", () => {
    const options = getStartOptions({
      date: TOMORROW,
      bookings: [booking("11:00", "12:00")],
      now: NOW,
    });
    expect(disabledValues(options)).toEqual(["10:45", "11:00", "11:15", "11:30", "11:45"]);
  });

  it("keeps the original start of an ongoing booking available", () => {
    const ongoing = booking("11:30", "12:30", TODAY);
    const options = getStartOptions({ date: TODAY, bookings: [ongoing], now: NOW, original: ongoing });
    expect(options.find((option) => option.value === "11:30")?.disabled).toBe(false);
    expect(options.find((option) => option.value === "11:45")?.disabled).toBe(true);
  });
});

describe("getEndOptions", () => {
  it("only offers allowed durations (30 min – 2 h)", () => {
    const options = getEndOptions({ date: TOMORROW, bookings: [], now: NOW, start: "10:00" });
    expect(options.map((option) => option.value)).toEqual([
      "10:30", "10:45", "11:00", "11:15", "11:30", "11:45", "12:00",
    ]);
  });

  it("does not go past 18:00", () => {
    const options = getEndOptions({ date: TOMORROW, bookings: [], now: NOW, start: "17:00" });
    expect(options.at(-1)?.value).toBe("18:00");
  });

  it("disables ends that would overlap the next booking, touching is fine", () => {
    const options = getEndOptions({
      date: TOMORROW,
      bookings: [booking("11:00", "12:00")],
      now: NOW,
      start: "10:00",
    });
    expect(disabledValues(options)).toEqual(["11:15", "11:30", "11:45", "12:00"]);
  });
});

describe("getFreeIntervals", () => {
  it("returns the gaps between bookings", () => {
    const gaps = getFreeIntervals({
      date: TOMORROW,
      bookings: [booking("10:00", "11:00"), booking("11:00", "12:00"), booking("15:00", "16:00")],
      now: NOW,
    });
    expect(gaps).toEqual([
      { start: 9 * 60, end: 10 * 60 },
      { start: 12 * 60, end: 15 * 60 },
      { start: 16 * 60, end: 18 * 60 },
    ]);
  });

  it("starts today's gaps at now, rounded up to the grid", () => {
    const gaps = getFreeIntervals({ date: TODAY, bookings: [], now: NOW });
    expect(gaps).toEqual([{ start: 12 * 60 + 15, end: 18 * 60 }]);
  });

  it("aligns gaps around off-grid bookings to the 15 minute grid", () => {
    const gaps = getFreeIntervals({
      date: TOMORROW,
      bookings: [booking("10:00", "10:50"), booking("12:10", "13:00")],
      now: NOW,
    });
    expect(gaps).toEqual([
      { start: 9 * 60, end: 10 * 60 },
      { start: 11 * 60, end: 12 * 60 },
      { start: 13 * 60, end: 18 * 60 },
    ]);
  });

  it("returns nothing for past dates", () => {
    expect(getFreeIntervals({ date: "2026-12-01", bookings: [], now: NOW })).toEqual([]);
  });
});

describe("suggestInterval", () => {
  it("proposes one hour in the first bookable gap", () => {
    expect(
      suggestInterval({ date: TOMORROW, bookings: [booking("09:15", "10:00")], now: NOW }),
    ).toEqual({ start: "10:00", end: "11:00" });
  });

  it("returns null when the day is full", () => {
    expect(suggestInterval({ date: TODAY, bookings: [booking("12:00", "18:00", TODAY)], now: NOW }))
      .toBeNull();
  });
});

describe("pickEnd", () => {
  it("keeps the previous duration when available, otherwise the closest", () => {
    const options = getEndOptions({
      date: TOMORROW,
      bookings: [booking("11:00", "12:00")],
      now: NOW,
      start: "10:00",
    });
    expect(pickEnd("10:00", 60, options)).toBe("11:00");
    expect(pickEnd("10:00", 90, options)).toBe("11:00");
  });
});

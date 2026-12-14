import { beforeEach, describe, expect, it } from "vitest";
import type { Booking, ZonedNow } from "@/domain/booking";
import { createInMemoryBookingRepository } from "./bookingRepository";
import { createBookingService, type BookingService } from "./bookingService";

const TODAY = "2026-12-14";
const TOMORROW = "2026-12-15";
const NOW: ZonedNow = { date: TODAY, minutes: 12 * 60 }; // 12:00

const seed: Booking[] = [
  { id: "past", date: TODAY, start: "09:00", end: "10:00" },
  { id: "ongoing", date: TODAY, start: "11:30", end: "12:30" },
  { id: "a", date: TOMORROW, start: "10:00", end: "11:00", title: "Daily" },
  { id: "b", date: TOMORROW, start: "11:00", end: "12:00" },
];

let service: BookingService;
let nextId: number;

beforeEach(() => {
  nextId = 0;
  service = createBookingService({
    repository: createInMemoryBookingRepository(seed),
    now: () => NOW,
    generateId: () => `new-${++nextId}`,
  });
});

const list = (date: string) => {
  const result = service.list(date);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

describe("list", () => {
  it("returns the bookings of a date sorted by start", () => {
    expect(list(TOMORROW).map((booking) => booking.id)).toEqual(["a", "b"]);
  });

  it("rejects a malformed date", () => {
    expect(service.list("tomorrow")).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });
});

describe("create", () => {
  it("creates a booking touching the neighbours", () => {
    const result = service.create({ date: TOMORROW, start: "12:00", end: "13:00", title: " 1:1 " });
    expect(result).toEqual({
      ok: true,
      value: { id: "new-1", date: TOMORROW, start: "12:00", end: "13:00", title: "1:1" },
    });
    expect(list(TOMORROW)).toHaveLength(3);
  });

  it("returns CONFLICT with the conflicting booking", () => {
    const result = service.create({ date: TOMORROW, start: "10:30", end: "11:30" });
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    if (!result.ok && result.error.code === "CONFLICT") {
      expect(result.error.conflicts.map((booking) => booking.id)).toEqual(["a", "b"]);
    }
  });

  it("returns VALIDATION_ERROR for rule violations", () => {
    expect(service.create({ date: TOMORROW, start: "17:00", end: "19:00" })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(service.create({ date: TODAY, start: "11:00", end: "11:30" })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("simulates a concurrent booking of the same slot", () => {
    const result = service.create(
      { date: TOMORROW, start: "14:00", end: "15:00" },
      { simulateConflict: true },
    );
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    // The competitor's booking really exists now: a refetch shows it.
    expect(list(TOMORROW).map((booking) => [booking.start, booking.end])).toContainEqual([
      "14:00",
      "15:00",
    ]);
  });
});

describe("update", () => {
  it("does not conflict with itself", () => {
    expect(service.update("a", { start: "09:30", end: "11:00" })).toMatchObject({
      ok: true,
      value: { id: "a", start: "09:30", end: "11:00", title: "Daily" },
    });
  });

  it("conflicts with other bookings", () => {
    expect(service.update("a", { end: "11:30" })).toMatchObject({
      ok: false,
      error: { code: "CONFLICT" },
    });
  });

  it("can move a booking to another date", () => {
    expect(service.update("a", { date: "2026-12-16" })).toMatchObject({ ok: true });
    expect(list(TOMORROW).map((booking) => booking.id)).toEqual(["b"]);
  });

  it("removes the title when it is cleared", () => {
    const result = service.update("a", { title: "" });
    expect(result.ok && result.value.title).toBe(undefined);
  });

  it("lets an ongoing booking be extended", () => {
    expect(service.update("ongoing", { end: "13:00" })).toMatchObject({ ok: true });
  });

  it("does not let an ongoing booking be moved", () => {
    expect(service.update("ongoing", { date: TOMORROW, start: "13:00", end: "14:00" })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(service.update("ongoing", { start: "12:30", end: "13:30" })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("locks finished bookings", () => {
    expect(service.update("past", { end: "10:30" })).toMatchObject({
      ok: false,
      error: { code: "BOOKING_LOCKED" },
    });
  });

  it("returns NOT_FOUND for unknown ids", () => {
    expect(service.update("nope", {})).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  it("never stores a simulated competitor shorter than 30 minutes", () => {
    // Extending 10:00–11:00 by 15 minutes: the competitor takes 11:00–11:30, not 11:00–11:15.
    service.remove("b");
    const result = service.update("a", { end: "11:15" }, { simulateConflict: true });
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    const competitor = list(TOMORROW).find((booking) => booking.id.startsWith("new-"));
    expect(competitor).toMatchObject({ start: "11:00", end: "11:30" });
  });

  it("skips the simulation when no valid competitor fits", () => {
    // Moving 09:15 to 09:00 frees no room for a 30-minute competitor before 09:00.
    const created = service.create({ date: TOMORROW, start: "09:15", end: "10:00" });
    if (!created.ok) throw new Error("setup failed");
    expect(
      service.update(created.value.id, { start: "09:00" }, { simulateConflict: true }),
    ).toMatchObject({ ok: true, value: { start: "09:00", end: "10:00" } });
  });

  it("simulates a conflict without overlapping the edited booking", () => {
    const result = service.update("b", { end: "13:00" }, { simulateConflict: true });
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    const competitor = list(TOMORROW).find((booking) => booking.id.startsWith("new-"));
    expect(competitor).toMatchObject({ start: "12:00", end: "13:00" });
  });
});

describe("remove", () => {
  it("deletes an upcoming booking", () => {
    expect(service.remove("a")).toEqual({ ok: true, value: undefined });
    expect(service.remove("a")).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  it("refuses to delete ongoing and finished bookings", () => {
    expect(service.remove("ongoing")).toMatchObject({ ok: false, error: { code: "BOOKING_LOCKED" } });
    expect(service.remove("past")).toMatchObject({ ok: false, error: { code: "BOOKING_LOCKED" } });
  });
});

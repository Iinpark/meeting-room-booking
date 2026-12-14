import { describe, expect, it } from "vitest";
import { formatTimeZoneCity } from "./time";

describe("formatTimeZoneCity", () => {
  it("uses the Russian name for known zones", () => {
    expect(formatTimeZoneCity("Asia/Almaty")).toBe("Алматы");
  });

  it("falls back to the city part of the IANA id", () => {
    expect(formatTimeZoneCity("America/New_York")).toBe("New York");
    expect(formatTimeZoneCity("UTC")).toBe("UTC");
  });
});

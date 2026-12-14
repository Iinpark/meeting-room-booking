/**
 * Business constants of the meeting room. Shared by the UI (instant validation)
 * and the mock server (source of truth), so both always enforce the same rules.
 */
export const BOOKING_RULES = {
  workdayStart: "09:00",
  workdayEnd: "18:00",
  minDurationMinutes: 30,
  maxDurationMinutes: 120,
  /** Granularity of the time pickers in the UI. The server accepts any HH:mm. */
  slotStepMinutes: 15,
  titleMaxLength: 80,
} as const;

/**
 * "Now" must mean the same thing for the browser and the server (which runs in
 * UTC on Vercel), so it is always evaluated in the room's time zone.
 */
export const ROOM_TIME_ZONE =
  process.env.NEXT_PUBLIC_ROOM_TIME_ZONE?.trim() || "Asia/Almaty";

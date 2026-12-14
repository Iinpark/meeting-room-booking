/** Calendar date in `YYYY-MM-DD` format. */
export type DateString = string;
/** Wall-clock time in `HH:mm` (24h) format. */
export type TimeString = string;

/** The current moment expressed in the room's time zone. */
export type ZonedNow = {
  date: DateString;
  /** Minutes since local midnight. */
  minutes: number;
};

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isTimeString(value: string): value is TimeString {
  return TIME_RE.test(value);
}

export function isDateString(value: string): value is DateString {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function timeToMinutes(time: TimeString): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes: number): TimeString {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function parseDate(date: DateString): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDays(date: DateString, days: number): DateString {
  const result = parseDate(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function getZonedNow(timeZone: string, at: Date = new Date()): ZonedNow {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";

  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/** "понедельник, 14 декабря" */
export function formatDateLong(date: DateString, locale = "ru-RU"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(parseDate(date));
}

/** 90 → "1 ч 30 мин" */
export function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} мин`;
  if (minutes === 0) return `${hours} ч`;
  return `${hours} ч ${minutes} мин`;
}

export function formatTimeRange(start: TimeString, end: TimeString): string {
  return `${start}–${end}`;
}

/** Russian city names (genitive, to read as "время Москвы") for likely room zones. */
const TIME_ZONE_CITY_NAMES: Record<string, string> = {
  "Asia/Almaty": "Алматы",
  "Asia/Astana": "Астаны",
  "Asia/Bishkek": "Бишкека",
  "Asia/Tashkent": "Ташкента",
  "Europe/Moscow": "Москвы",
};

/**
 * Human-readable time zone for the UI, e.g. "Алматы" for `Asia/Almaty`.
 * Unknown zones fall back to the city part of the IANA id ("New York").
 */
export function formatTimeZoneCity(timeZone: string): string {
  return (
    TIME_ZONE_CITY_NAMES[timeZone] ??
    timeZone.split("/").pop()?.replaceAll("_", " ") ??
    timeZone
  );
}

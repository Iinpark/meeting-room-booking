"use client";

import { PlusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  BOOKING_RULES,
  canEditBooking,
  formatDuration,
  formatTimeRange,
  getBookingStatus,
  getFreeIntervals,
  isBookableGap,
  minutesToTime,
  timeToMinutes,
  type Booking,
  type DateString,
  type MinuteInterval,
  type ZonedNow,
} from "@/domain/booking";

const DAY_START = timeToMinutes(BOOKING_RULES.workdayStart);
const DAY_END = timeToMinutes(BOOKING_RULES.workdayEnd);
const PX_PER_MINUTE = 64 / 60;
const HOURS = Array.from(
  { length: (DAY_END - DAY_START) / 60 + 1 },
  (_, index) => DAY_START + index * 60,
);

const offset = (minute: number) => (minute - DAY_START) * PX_PER_MINUTE;
const clampToDay = (minute: number) => Math.min(Math.max(minute, DAY_START), DAY_END);

type Props = {
  date: DateString;
  bookings: readonly Booking[];
  now: ZonedNow;
  onBookingSelect: (booking: Booking) => void;
  onGapSelect: (gap: MinuteInterval) => void;
};

type Item =
  | { kind: "booking"; start: number; booking: Booking }
  | { kind: "gap"; start: number; gap: MinuteInterval };

/**
 * Vertical day view 09:00–18:00. Bookings and bookable gaps are buttons in
 * chronological order, so the schedule is fully usable from the keyboard.
 */
export function DayTimeline({ date, bookings, now, onBookingSelect, onGapSelect }: Props) {
  const isToday = date === now.date;
  const pastUntil = date < now.date ? DAY_END : isToday ? clampToDay(now.minutes) : DAY_START;
  const gaps = getFreeIntervals({ date, bookings, now }).filter(isBookableGap);

  const items: Item[] = [
    ...bookings.map((booking) => ({
      kind: "booking" as const,
      start: timeToMinutes(booking.start),
      booking,
    })),
    ...gaps.map((gap) => ({ kind: "gap" as const, start: gap.start, gap })),
  ].sort((a, b) => a.start - b.start);

  return (
    <div className="relative rounded-xl border bg-card" style={{ height: offset(DAY_END) + 24 }}>
      <div className="absolute inset-x-0 top-3" aria-hidden>
        {HOURS.map((minute) => (
          <div
            key={minute}
            className="absolute inset-x-0 flex items-center gap-2"
            style={{ top: offset(minute) }}
          >
            <span className="w-12 -translate-y-1/2 pr-1 text-right text-xs text-muted-foreground tabular-nums">
              {minutesToTime(minute)}
            </span>
            <span className="h-px flex-1 -translate-y-1/2 bg-border" />
          </div>
        ))}

        {pastUntil > DAY_START && (
          <div
            className="absolute right-0 left-14 rounded-sm bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,var(--muted)_6px,var(--muted)_12px)] opacity-70"
            style={{ top: 0, height: offset(pastUntil) }}
          />
        )}

        {isToday && now.minutes >= DAY_START && now.minutes <= DAY_END && (
          <div
            className="absolute right-0 left-12 z-20 flex items-center"
            style={{ top: offset(now.minutes) }}
          >
            <span className="size-2 -translate-y-1/2 rounded-full bg-red-500" />
            <span className="h-0.5 flex-1 -translate-y-1/2 bg-red-500" />
          </div>
        )}
      </div>

      <ol className="absolute inset-x-0 top-3" style={{ height: offset(DAY_END) }} aria-label="Расписание на день">
        {items.map((item) =>
          item.kind === "booking" ? (
            <BookingBlock
              key={item.booking.id}
              booking={item.booking}
              now={now}
              onSelect={onBookingSelect}
            />
          ) : (
            <GapBlock key={`gap-${item.start}`} gap={item.gap} onSelect={onGapSelect} />
          ),
        )}
      </ol>

      {isToday && (
        <p className="sr-only" aria-live="polite">
          Сейчас {minutesToTime(now.minutes)}
        </p>
      )}
    </div>
  );
}

function blockStyle(start: number, end: number) {
  return { top: offset(start) + 1, height: Math.max((end - start) * PX_PER_MINUTE - 2, 20) };
}

function BookingBlock({
  booking,
  now,
  onSelect,
}: {
  booking: Booking;
  now: ZonedNow;
  onSelect: (booking: Booking) => void;
}) {
  const start = timeToMinutes(booking.start);
  const end = timeToMinutes(booking.end);
  const status = getBookingStatus(booking, now);
  const editable = canEditBooking(booking, now);
  const compact = end - start < 45;
  const range = formatTimeRange(booking.start, booking.end);
  const title = booking.title ?? "Без названия";
  const statusLabel = { past: "завершена", ongoing: "идёт сейчас", upcoming: "" }[status];

  const content = (
    <>
      <span className={cn("min-w-0", compact ? "flex items-baseline gap-2" : "grid gap-0.5")}>
        <span className="truncate font-medium">{title}</span>
        <span className="shrink-0 text-xs tabular-nums opacity-80">
          {range} · {formatDuration(end - start)}
        </span>
      </span>
      {status === "ongoing" && (
        <Badge className="ml-auto shrink-0 self-start bg-emerald-600 text-white">Идёт</Badge>
      )}
    </>
  );

  const className = cn(
    "flex size-full items-start gap-2 overflow-hidden rounded-md border-l-4 px-2.5 text-left text-sm",
    compact ? "py-1" : "py-1.5",
    status === "past"
      ? "border-l-muted-foreground/40 bg-muted text-muted-foreground"
      : "border-l-primary bg-primary/10 text-foreground",
  );
  const label = `${title}, ${range}${statusLabel ? `, ${statusLabel}` : ""}`;

  return (
    <li className="absolute right-2 left-14 z-10" style={blockStyle(start, end)}>
      {editable ? (
        <button
          type="button"
          className={cn(
            className,
            "cursor-pointer transition-colors outline-none hover:bg-primary/15 focus-visible:ring-3 focus-visible:ring-ring/50",
          )}
          onClick={() => onSelect(booking)}
          aria-label={`${label}. Изменить`}
        >
          {content}
        </button>
      ) : (
        <div className={className} aria-label={label} role="note">
          {content}
        </div>
      )}
    </li>
  );
}

function GapBlock({ gap, onSelect }: { gap: MinuteInterval; onSelect: (gap: MinuteInterval) => void }) {
  const range = formatTimeRange(minutesToTime(gap.start), minutesToTime(gap.end));
  const compact = gap.end - gap.start < 45;

  return (
    <li className="absolute right-2 left-14" style={blockStyle(gap.start, gap.end)}>
      <button
        type="button"
        onClick={() => onSelect(gap)}
        aria-label={`Свободно ${range}. Забронировать`}
        className={cn(
          "group flex size-full cursor-pointer items-start gap-1.5 rounded-md border border-dashed border-border px-2.5 text-left text-xs text-muted-foreground transition-colors outline-none",
          compact ? "py-1" : "py-1.5",
          "hover:border-primary/40 hover:bg-primary/5 hover:text-foreground focus-visible:border-primary/60 focus-visible:bg-primary/5 focus-visible:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        )}
      >
        <PlusIcon className="size-3.5 shrink-0 opacity-60 group-hover:opacity-100" aria-hidden />
        <span className="tabular-nums">
          Свободно {range}
          <span className="ml-1.5 hidden font-medium text-primary group-hover:inline group-focus-visible:inline">
            Забронировать
          </span>
        </span>
      </button>
    </li>
  );
}

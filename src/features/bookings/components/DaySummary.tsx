import {
  formatDuration,
  getFreeIntervals,
  isBookableGap,
  timeToMinutes,
  type Booking,
  type DateString,
  type ZonedNow,
} from "@/domain/booking";

type Props = { date: DateString; bookings: readonly Booking[]; now: ZonedNow };

export function DaySummary({ date, bookings, now }: Props) {
  const booked = bookings.reduce(
    (total, booking) => total + timeToMinutes(booking.end) - timeToMinutes(booking.start),
    0,
  );
  const free = getFreeIntervals({ date, bookings, now })
    .filter(isBookableGap)
    .reduce((total, gap) => total + gap.end - gap.start, 0);

  return (
    <dl className="grid grid-cols-3 gap-2 rounded-xl border bg-card p-4 text-center lg:grid-cols-1 lg:text-left">
      <div className="grid gap-0.5">
        <dt className="text-xs text-muted-foreground">Броней</dt>
        <dd className="text-lg font-semibold tabular-nums">{bookings.length}</dd>
      </div>
      <div className="grid gap-0.5">
        <dt className="text-xs text-muted-foreground">Занято</dt>
        <dd className="text-lg font-semibold tabular-nums">{booked ? formatDuration(booked) : "—"}</dd>
      </div>
      <div className="grid gap-0.5">
        <dt className="text-xs text-muted-foreground">Можно забронировать</dt>
        <dd className="text-lg font-semibold tabular-nums">{free ? formatDuration(free) : "—"}</dd>
      </div>
    </dl>
  );
}

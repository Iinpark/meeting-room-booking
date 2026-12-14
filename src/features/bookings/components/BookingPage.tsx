"use client";

import { CalendarClockIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { Suspense, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getErrorMessage } from "@/api/errors";
import {
  BOOKING_RULES,
  formatDateLong,
  formatTimeRange,
  formatTimeZoneCity,
  ROOM_TIME_ZONE,
  suggestInterval,
  suggestIntervalInGap,
  type Booking,
  type MinuteInterval,
  type ZonedNow,
} from "@/domain/booking";
import { DemoPanel } from "@/features/demo/DemoPanel";
import { useBookings } from "../api/queries";
import { useRoomNow } from "../hooks/useRoomNow";
import { useSelectedDate } from "../hooks/useSelectedDate";
import { BookingFormDialog, type BookingFormTarget } from "./BookingFormDialog";
import { DateNavigator } from "./DateNavigator";
import { DaySummary } from "./DaySummary";
import { DayTimeline } from "./DayTimeline";
import { EmptyDay, ScheduleError, StaleDataWarning, TimelineSkeleton } from "./ScheduleStates";

export function BookingPage() {
  const now = useRoomNow();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3">
          <CalendarClockIcon className="size-6 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0 flex-1">
            <h1 className="font-semibold">Переговорная комната</h1>
            <p className="truncate text-xs text-muted-foreground">
              Рабочий день {formatTimeRange(BOOKING_RULES.workdayStart, BOOKING_RULES.workdayEnd)} ·
              время {formatTimeZoneCity(ROOM_TIME_ZONE)}
            </p>
          </div>
          <ThemeToggle />
        </div>
      </header>
      {now ? (
        // Schedule reads ?date= from the URL; the header above stays in the static shell.
        <Suspense fallback={<PageSkeleton />}>
          <Schedule now={now} />
        </Suspense>
      ) : (
        <PageSkeleton />
      )}
    </div>
  );
}

type DialogState = { target: BookingFormTarget; key: number } | null;

function Schedule({ now }: { now: ZonedNow }) {
  const [date, setDate] = useSelectedDate(now.date);
  const bookingsQuery = useBookings(date);
  const [dialog, setDialog] = useState<DialogState>(null);

  const bookings = bookingsQuery.data ?? [];
  const isPastDate = date < now.date;
  const suggestion = bookingsQuery.data ? suggestInterval({ date, bookings, now }) : null;

  const openDialog = (target: BookingFormTarget) =>
    setDialog((current) => ({ target, key: (current?.key ?? 0) + 1 }));

  const handleGapSelect = (gap: MinuteInterval) => {
    const interval = suggestIntervalInGap(gap);
    if (interval) openDialog({ mode: "create", initial: { date, ...interval } });
  };
  const handleBookingSelect = (booking: Booking) => openDialog({ mode: "edit", booking });

  let createHint: string | null = null;
  if (isPastDate) createHint = "Дата в прошлом — создание брони недоступно";
  else if (bookingsQuery.data && !suggestion) createHint = "Свободного времени на эту дату не осталось";

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1fr_17rem]">
      <section aria-labelledby="schedule-title" className="grid content-start gap-4">
        <DateNavigator date={date} today={now.date} onChange={setDate} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 id="schedule-title" className="text-lg font-semibold first-letter:uppercase">
              {formatDateLong(date)}
            </h2>
            {date === now.date && <Badge variant="secondary">Сегодня</Badge>}
            {isPastDate && <Badge variant="outline">Прошедшая дата</Badge>}
            {bookingsQuery.isFetching && !bookingsQuery.isPending && (
              <span role="status" className="inline-flex">
                <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-hidden />
                <span className="sr-only">Обновление расписания</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {createHint && <p className="text-xs text-muted-foreground">{createHint}</p>}
            <Button
              size="lg"
              disabled={!suggestion}
              onClick={() =>
                suggestion && openDialog({ mode: "create", initial: { date, ...suggestion } })
              }
            >
              <PlusIcon aria-hidden />
              Новая бронь
            </Button>
          </div>
        </div>

        {bookingsQuery.isPending ? (
          <TimelineSkeleton />
        ) : bookingsQuery.isError && !bookingsQuery.data ? (
          <ScheduleError
            message={getErrorMessage(bookingsQuery.error)}
            onRetry={() => bookingsQuery.refetch()}
            retrying={bookingsQuery.isFetching}
          />
        ) : (
          <>
            {bookingsQuery.isError && <StaleDataWarning onRetry={() => bookingsQuery.refetch()} />}
            {bookings.length === 0 && <EmptyDay canBook={suggestion !== null} />}
            <DayTimeline
              date={date}
              bookings={bookings}
              now={now}
              onBookingSelect={handleBookingSelect}
              onGapSelect={handleGapSelect}
            />
          </>
        )}
      </section>

      <aside className="grid content-start gap-4" aria-label="Сводка и настройки">
        {bookingsQuery.data && <DaySummary date={date} bookings={bookings} now={now} />}
        <DemoPanel />
      </aside>

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
        {dialog && (
          <BookingFormDialog
            key={dialog.key}
            target={dialog.target}
            now={now}
            onClose={() => setDialog(null)}
          />
        )}
      </Dialog>
    </main>
  );
}

export function PageSkeleton() {
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1fr_17rem]">
      <div className="grid content-start gap-4">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-7 w-56" />
        <TimelineSkeleton />
      </div>
      <Skeleton className="h-40" />
    </main>
  );
}

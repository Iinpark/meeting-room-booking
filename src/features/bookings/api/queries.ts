"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  isDateString,
  type Booking,
  type BookingInput,
  type BookingPatch,
  type DateString,
} from "@/domain/booking";
import { isApiError } from "@/api/errors";
import { useBookingsApi } from "./BookingsApiProvider";

export const bookingKeys = {
  all: ["bookings"] as const,
  byDate: (date: DateString) => ["bookings", date] as const,
};

/** Background refresh keeps the schedule close to the server's state. */
const REFRESH_INTERVAL_MS = 30_000;

export function useBookings(date: DateString) {
  const api = useBookingsApi();
  return useQuery({
    queryKey: bookingKeys.byDate(date),
    queryFn: ({ signal }) => api.list(date, { signal }),
    enabled: isDateString(date),
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}

function sortByStart(bookings: Booking[]): Booking[] {
  return [...bookings].sort((a, b) => a.start.localeCompare(b.start));
}

/** Puts the saved booking into the cache right away (no flicker), then refetches. */
function applySaved(queryClient: QueryClient, saved: Booking, previousDate?: DateString) {
  if (previousDate && previousDate !== saved.date) {
    queryClient.setQueryData<Booking[]>(bookingKeys.byDate(previousDate), (list) =>
      list?.filter((booking) => booking.id !== saved.id),
    );
  }
  queryClient.setQueryData<Booking[]>(bookingKeys.byDate(saved.date), (list) =>
    list ? sortByStart([...list.filter((booking) => booking.id !== saved.id), saved]) : list,
  );
}

/**
 * Whatever the outcome — success, 409, 404, 500 — the local copy may be stale,
 * so the affected dates are always refetched once the mutation settles.
 *
 * Only after a conflict does the mutation wait for the refetch (a promise
 * returned from `onSettled` keeps it pending): the user then sees the fresh
 * schedule together with the conflict message. Otherwise the refetch runs in
 * the background, so a slow or failing GET never blocks the form.
 */
function useRefreshDates() {
  const queryClient = useQueryClient();
  return (error: unknown, ...dates: (DateString | undefined)[]) => {
    const refetch = Promise.all(
      [...new Set(dates)]
        .filter((date): date is DateString => Boolean(date))
        .map((date) => queryClient.invalidateQueries({ queryKey: bookingKeys.byDate(date) })),
    );
    return isApiError(error, "CONFLICT") ? refetch.catch(() => undefined) : undefined;
  };
}

export function useCreateBooking() {
  const api = useBookingsApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshDates();

  return useMutation({
    mutationFn: (input: BookingInput) => api.create(input),
    onSuccess: (saved) => applySaved(queryClient, saved),
    onSettled: (_data, error, input) => refresh(error, input.date),
  });
}

export type UpdateBookingVariables = {
  original: Booking;
  patch: BookingPatch;
};

export function useUpdateBooking() {
  const api = useBookingsApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshDates();

  return useMutation({
    mutationFn: ({ original, patch }: UpdateBookingVariables) => api.update(original.id, patch),
    onSuccess: (saved, { original }) => applySaved(queryClient, saved, original.date),
    onSettled: (_data, error, { original, patch }) => refresh(error, original.date, patch.date),
  });
}

export function useDeleteBooking() {
  const api = useBookingsApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshDates();

  return useMutation({
    mutationFn: (booking: Booking) => api.remove(booking.id),
    onSuccess: (_data, booking) =>
      queryClient.setQueryData<Booking[]>(bookingKeys.byDate(booking.date), (list) =>
        list?.filter((item) => item.id !== booking.id),
      ),
    onSettled: (_data, error, booking) => refresh(error, booking.date),
  });
}

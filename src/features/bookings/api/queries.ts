"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  isDateString,
  type Booking,
  type BookingInput,
  type BookingPatch,
  type DateString,
} from "@/domain/booking";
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
 */
function useRefreshDates() {
  const queryClient = useQueryClient();
  return (...dates: (DateString | undefined)[]) =>
    Promise.all(
      [...new Set(dates)]
        .filter((date): date is DateString => Boolean(date))
        .map((date) => queryClient.invalidateQueries({ queryKey: bookingKeys.byDate(date) })),
    );
}

export function useCreateBooking() {
  const api = useBookingsApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshDates();

  return useMutation({
    mutationFn: (input: BookingInput) => api.create(input),
    onSuccess: (saved) => applySaved(queryClient, saved),
    onSettled: (_data, _error, input) => refresh(input.date),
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
    onSettled: (_data, _error, { original, patch }) => refresh(original.date, patch.date),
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
    onSettled: (_data, _error, booking) => refresh(booking.date),
  });
}

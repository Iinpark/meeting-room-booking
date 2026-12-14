import {
  bookingListSchema,
  bookingSchema,
  type Booking,
  type BookingInput,
  type BookingPatch,
  type DateString,
} from "@/domain/booking";
import type { HttpClient } from "./httpClient";

/**
 * The only thing the UI knows about the backend. To talk to a real API,
 * provide another implementation (or another HttpClient base URL).
 */
export interface BookingsApi {
  list(date: DateString, options?: { signal?: AbortSignal }): Promise<Booking[]>;
  create(input: BookingInput): Promise<Booking>;
  update(id: string, patch: BookingPatch): Promise<Booking>;
  remove(id: string): Promise<void>;
}

export function createHttpBookingsApi(request: HttpClient): BookingsApi {
  return {
    list: (date, { signal } = {}) =>
      request(`/api/bookings?date=${encodeURIComponent(date)}`, {
        signal,
        schema: bookingListSchema,
      }),
    create: (input) =>
      request("/api/bookings", { method: "POST", body: input, schema: bookingSchema }),
    update: (id, patch) =>
      request(`/api/bookings/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: patch,
        schema: bookingSchema,
      }),
    remove: (id) =>
      request(`/api/bookings/${encodeURIComponent(id)}`, { method: "DELETE" }),
  };
}

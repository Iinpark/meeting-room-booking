import type { Booking, DateString } from "@/domain/booking";

/** Storage port. The in-memory implementation can be swapped for a real DB. */
export interface BookingRepository {
  listByDate(date: DateString): Booking[];
  get(id: string): Booking | undefined;
  save(booking: Booking): void;
  remove(id: string): boolean;
}

export function createInMemoryBookingRepository(
  initial: readonly Booking[] = [],
): BookingRepository {
  const bookings = new Map(initial.map((booking) => [booking.id, booking]));

  return {
    listByDate: (date) =>
      [...bookings.values()]
        .filter((booking) => booking.date === date)
        .sort((a, b) => a.start.localeCompare(b.start)),
    get: (id) => bookings.get(id),
    save: (booking) => {
      bookings.set(booking.id, booking);
    },
    remove: (id) => bookings.delete(id),
  };
}

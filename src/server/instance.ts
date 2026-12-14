import { getZonedNow, ROOM_TIME_ZONE } from "@/domain/booking";
import { createInMemoryBookingRepository } from "./bookingRepository";
import { createBookingService, type BookingService } from "./bookingService";
import { createSeedBookings } from "./seed";

const roomNow = () => getZonedNow(ROOM_TIME_ZONE);

// Kept on globalThis so the in-memory data survives hot reloads in dev.
const globalStore = globalThis as typeof globalThis & {
  __bookingService?: BookingService;
};

export function getBookingService(): BookingService {
  globalStore.__bookingService ??= createBookingService({
    repository: createInMemoryBookingRepository(createSeedBookings(roomNow().date)),
    now: roomNow,
    generateId: () => crypto.randomUUID(),
  });
  return globalStore.__bookingService;
}

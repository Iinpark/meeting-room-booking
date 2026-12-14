import { addDays, type Booking, type DateString } from "@/domain/booking";

/** Demo data around "today", so the app never starts empty-looking. */
export function createSeedBookings(today: DateString): Booking[] {
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);

  return [
    { id: "seed-1", date: yesterday, start: "10:00", end: "11:00", title: "Ретроспектива" },
    { id: "seed-2", date: yesterday, start: "15:00", end: "16:30", title: "Демо для заказчика" },
    { id: "seed-3", date: today, start: "10:00", end: "10:30", title: "Daily" },
    { id: "seed-4", date: today, start: "11:00", end: "12:30", title: "Созвон с клиентом" },
    { id: "seed-5", date: today, start: "14:00", end: "15:00", title: "Ревью дизайна" },
    { id: "seed-6", date: today, start: "16:30", end: "17:30", title: "Собеседование" },
    { id: "seed-7", date: tomorrow, start: "10:00", end: "11:00", title: "Планирование спринта" },
    { id: "seed-8", date: tomorrow, start: "15:00", end: "16:00" },
  ];
}

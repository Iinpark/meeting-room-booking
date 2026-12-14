"use client";

import { useSyncExternalStore } from "react";
import { getZonedNow, ROOM_TIME_ZONE, type ZonedNow } from "@/domain/booking";

let snapshot: ZonedNow | null = null;

function getSnapshot(): ZonedNow {
  const next = getZonedNow(ROOM_TIME_ZONE);
  // Keep the same object while the minute has not changed, so React does not re-render.
  if (!snapshot || snapshot.date !== next.date || snapshot.minutes !== next.minutes) {
    snapshot = next;
  }
  return snapshot;
}

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 15_000);
  return () => clearInterval(timer);
}

/**
 * Current date and minute in the room's time zone, ticking every minute.
 * `null` during server rendering: "now" is only known in the browser.
 */
export function useRoomNow(): ZonedNow | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

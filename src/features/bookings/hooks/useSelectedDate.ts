"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { isDateString, type DateString } from "@/domain/booking";

/**
 * The selected date lives in the URL (`?date=YYYY-MM-DD`): it survives reloads
 * and can be shared. Missing or malformed values fall back to today.
 */
export function useSelectedDate(today: DateString): [DateString, (date: DateString) => void] {
  const searchParams = useSearchParams();
  const fromUrl = searchParams.get("date");
  const date = fromUrl && isDateString(fromUrl) ? fromUrl : today;

  const setDate = useCallback((next: DateString) => {
    const params = new URLSearchParams(window.location.search);
    params.set("date", next);
    window.history.replaceState(null, "", `?${params.toString()}`);
  }, []);

  return [date, setDate];
}

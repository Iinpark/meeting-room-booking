"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { BookingsApi } from "@/api/bookingsApi";

const BookingsApiContext = createContext<BookingsApi | null>(null);

/** Injects the API implementation, so UI code never imports fetch details. */
export function BookingsApiProvider({ api, children }: { api: BookingsApi; children: ReactNode }) {
  return <BookingsApiContext.Provider value={api}>{children}</BookingsApiContext.Provider>;
}

export function useBookingsApi(): BookingsApi {
  const api = useContext(BookingsApiContext);
  if (!api) throw new Error("useBookingsApi must be used inside <BookingsApiProvider>");
  return api;
}

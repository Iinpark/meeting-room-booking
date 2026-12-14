"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState, type ReactNode } from "react";
import { createHttpBookingsApi } from "@/api/bookingsApi";
import { isRetryableError } from "@/api/errors";
import { createHttpClient } from "@/api/httpClient";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getDemoHeaders } from "@/features/demo/demoSettings";
import { BookingsApiProvider } from "@/features/bookings/api/BookingsApiProvider";

// The single place that decides which backend the app talks to.
const bookingsApi = createHttpBookingsApi(
  createHttpClient({
    baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "",
    getHeaders: getDemoHeaders,
  }),
);

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        retry: (failureCount, error) => isRetryableError(error) && failureCount < 1,
      },
      mutations: { retry: false },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <BookingsApiProvider api={bookingsApi}>
          <TooltipProvider>
            {children}
            <Toaster richColors closeButton position="bottom-center" />
          </TooltipProvider>
        </BookingsApiProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

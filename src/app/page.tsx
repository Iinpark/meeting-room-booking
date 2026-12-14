import { Suspense } from "react";
import { BookingPage } from "@/features/bookings/components/BookingPage";

export default function Home() {
  // The page reads the URL (?date=) and the current time, both known only in
  // the browser; the static shell is prerendered and the rest streams in.
  return (
    <Suspense>
      <BookingPage />
    </Suspense>
  );
}

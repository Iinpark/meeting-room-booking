import type { Booking, ValidationIssue } from "@/domain/booking";

/**
 * HTTP contract shared by the mock server and the client.
 *
 *   GET    /api/bookings?date=YYYY-MM-DD  → 200 Booking[]
 *   POST   /api/bookings                  → 201 Booking
 *   PATCH  /api/bookings/:id              → 200 Booking
 *   DELETE /api/bookings/:id              → 204
 *
 * Errors are `ApiErrorBody` with the status below.
 */
export const API_ERROR_CODES = [
  "BAD_REQUEST", // 400 malformed request (not JSON, wrong types)
  "NOT_FOUND", // 404 booking does not exist (anymore)
  "CONFLICT", // 409 time slot is taken
  "VALIDATION_ERROR", // 422 business rules violated
  "BOOKING_LOCKED", // 422 booking already started / finished
  "INTERNAL_ERROR", // 500
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
    issues?: ValidationIssue[];
    conflicts?: Booking[];
  };
};

/**
 * Demo-only request headers understood by the mock server. They let a reviewer
 * reproduce a race condition or a server failure on demand.
 */
export const DEMO_HEADERS = {
  /** Another user grabs the requested slot right before this request lands. */
  simulateConflict: "x-demo-simulate-conflict",
  /** The server responds with 500. */
  simulateServerError: "x-demo-simulate-error",
} as const;

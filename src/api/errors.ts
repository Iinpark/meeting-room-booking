import type { Booking, ValidationIssue } from "@/domain/booking";
import type { ApiErrorCode } from "./contract";

/** The server answered with an error status. */
export class ApiError extends Error {
  readonly name = "ApiError";

  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly issues: ValidationIssue[] = [],
    readonly conflicts: Booking[] = [],
  ) {
    super(message);
  }
}

/** The request never got an answer (offline, DNS, CORS, aborted…). */
export class NetworkError extends Error {
  readonly name = "NetworkError";

  constructor(cause: unknown) {
    super("Нет связи с сервером. Проверьте подключение и попробуйте ещё раз", { cause });
  }
}

export function isApiError(error: unknown, code?: ApiErrorCode): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

/** Server errors and network failures are worth retrying; 4xx are not. */
export function isRetryableError(error: unknown): boolean {
  return error instanceof NetworkError || (error instanceof ApiError && error.status >= 500);
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof NetworkError) return error.message;
  return "Что-то пошло не так. Попробуйте ещё раз";
}

import { z } from "zod";
import { bookingListSchema, validationIssueSchema } from "@/domain/booking";
import { API_ERROR_CODES, type ApiErrorCode } from "./contract";
import { ApiError, NetworkError } from "./errors";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

type RequestOptions<T> = {
  method?: Method;
  body?: unknown;
  signal?: AbortSignal;
  /** Validates the response so the UI never works with unexpected data. */
  schema?: z.ZodType<T>;
};

export type HttpClientConfig = {
  baseUrl?: string;
  /** Extra headers per request (auth tokens, tracing, demo switches…). */
  getHeaders?: (method: Method) => Record<string, string>;
};

export type HttpClient = <T = void>(path: string, options?: RequestOptions<T>) => Promise<T>;

function fallbackCode(status: number): ApiErrorCode {
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "CONFLICT";
  if (status === 422) return "VALIDATION_ERROR";
  if (status >= 500) return "INTERNAL_ERROR";
  return "BAD_REQUEST";
}

const errorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    issues: z.array(validationIssueSchema).optional().catch(undefined),
    conflicts: bookingListSchema.optional().catch(undefined),
  }),
});

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = errorBodySchema.safeParse(await response.json().catch(() => null));
  const error = parsed.success ? parsed.data.error : undefined;
  const code = API_ERROR_CODES.find((known) => known === error?.code) ?? fallbackCode(response.status);
  return new ApiError(
    response.status,
    code,
    error?.message ?? `Ошибка сервера (${response.status})`,
    error?.issues,
    error?.conflicts,
  );
}

export function createHttpClient({ baseUrl = "", getHeaders }: HttpClientConfig = {}): HttpClient {
  const root = baseUrl.replace(/\/+$/, "");
  return async function request<T>(
    path: string,
    { method = "GET", body, signal, schema }: RequestOptions<T> = {},
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${root}${path}`, {
        method,
        signal,
        cache: "no-store", // the schedule is live data
        headers: {
          Accept: "application/json",
          ...(body !== undefined && { "Content-Type": "application/json" }),
          ...getHeaders?.(method),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      if (signal?.aborted) throw error; // let React Query handle cancellation
      throw new NetworkError(error);
    }

    if (!response.ok) throw await toApiError(response);
    if (response.status === 204 || !schema) return undefined as T;

    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) {
      throw new ApiError(response.status, "INTERNAL_ERROR", "Сервер вернул данные в неожиданном формате");
    }
    return parsed.data;
  };
}

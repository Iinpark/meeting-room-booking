import type { z } from "zod";
import { DEMO_HEADERS, type ApiErrorBody, type ApiErrorCode } from "@/api/contract";
import type { ServiceError, ServiceResult } from "./bookingService";

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_ERROR: 422,
  BOOKING_LOCKED: 422,
  INTERNAL_ERROR: 500,
};

export function errorResponse(
  code: ApiErrorCode,
  message: string,
  extra: Omit<ApiErrorBody["error"], "code" | "message"> = {},
): Response {
  const body: ApiErrorBody = { error: { code, message, ...extra } };
  return Response.json(body, { status: STATUS_BY_CODE[code] });
}

function serviceErrorResponse(error: ServiceError): Response {
  const { code, message, ...extra } = error;
  return errorResponse(code, message, extra);
}

export function toResponse<T>(result: ServiceResult<T>, successStatus = 200): Response {
  if (!result.ok) return serviceErrorResponse(result.error);
  if (successStatus === 204) return new Response(null, { status: 204 });
  return Response.json(result.value, {
    status: successStatus,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return {
      ok: false,
      response: errorResponse("BAD_REQUEST", "Тело запроса должно быть JSON"),
    };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      response: errorResponse("BAD_REQUEST", "Некорректный формат данных брони"),
    };
  }
  return { ok: true, data: parsed.data };
}

const MOCK_LATENCY_MS = Number(process.env.MOCK_LATENCY_MS ?? 400);

/**
 * Wraps a mock handler: adds network-like latency (so loading states are
 * visible), the demo "server error" switch and a catch-all 500.
 */
export async function mockHandler(
  request: Request,
  handle: () => Promise<Response> | Response,
): Promise<Response> {
  if (MOCK_LATENCY_MS > 0) {
    await new Promise((resolve) => setTimeout(resolve, MOCK_LATENCY_MS));
  }
  if (request.headers.get(DEMO_HEADERS.simulateServerError) === "1") {
    return errorResponse("INTERNAL_ERROR", "Сервер временно недоступен (демо-режим)");
  }
  try {
    return await handle();
  } catch (error) {
    console.error(error);
    return errorResponse("INTERNAL_ERROR", "Внутренняя ошибка сервера");
  }
}

export function wantsSimulatedConflict(request: Request): boolean {
  return request.headers.get(DEMO_HEADERS.simulateConflict) === "1";
}

import type { NextRequest } from "next/server";
import { bookingInputSchema } from "@/domain/booking";
import { getBookingService } from "@/server/instance";
import {
  errorResponse,
  mockHandler,
  parseJsonBody,
  toResponse,
  wantsSimulatedConflict,
} from "@/server/http";

export async function GET(request: NextRequest) {
  return mockHandler(request, () => {
    const date = request.nextUrl.searchParams.get("date");
    if (!date) return errorResponse("BAD_REQUEST", "Не указан параметр date");
    return toResponse(getBookingService().list(date));
  });
}

export async function POST(request: NextRequest) {
  return mockHandler(request, async () => {
    const body = await parseJsonBody(request, bookingInputSchema);
    if (!body.ok) return body.response;

    const result = getBookingService().create(body.data, {
      simulateConflict: wantsSimulatedConflict(request),
    });
    return toResponse(result, 201);
  });
}

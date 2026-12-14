import type { NextRequest } from "next/server";
import { bookingPatchSchema } from "@/domain/booking";
import { getBookingService } from "@/server/instance";
import {
  mockHandler,
  parseJsonBody,
  toResponse,
  wantsSimulatedConflict,
} from "@/server/http";

export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/bookings/[id]">,
) {
  return mockHandler(request, async () => {
    const { id } = await context.params;
    const body = await parseJsonBody(request, bookingPatchSchema);
    if (!body.ok) return body.response;

    const result = getBookingService().update(id, body.data, {
      simulateConflict: wantsSimulatedConflict(request),
    });
    return toResponse(result);
  });
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext<"/api/bookings/[id]">,
) {
  return mockHandler(request, async () => {
    const { id } = await context.params;
    return toResponse(getBookingService().remove(id), 204);
  });
}

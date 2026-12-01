import type { NextRequest } from "next/server";
import { PermissionAction } from "@/app/generated/prisma/client";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requirePermission } from "@/lib/auth/rbac";
import {
  NO_STORE_HEADERS,
  extractClientIp,
  jsonError,
  jsonOk,
} from "@/lib/http/responses";
import { listAdminLeads } from "@/lib/services/admin-leads";
import { validateAdminLeadsQuery } from "@/lib/validation/admin-leads";

export async function GET(request: NextRequest) {
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit("adminLeads", clientIp);
  if (!rateLimit.allowed) {
    return jsonError(
      429,
      "RATE_LIMIT_EXCEEDED",
      "Too many admin lead requests. Please try again later.",
      { retryAfterSeconds: rateLimit.retryAfterSeconds },
      {
        ...NO_STORE_HEADERS,
        "Retry-After": String(rateLimit.retryAfterSeconds),
      }
    );
  }

  const permResult = await requirePermission(
    request,
    PermissionAction.READ,
    "customer.requirements"
  );
  if (!permResult.ok) {
    return permResult.response;
  }

  const validation = validateAdminLeadsQuery(request.nextUrl.searchParams);
  if (!validation.ok) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Invalid lead query parameters.",
      { fieldErrors: validation.fieldErrors },
      NO_STORE_HEADERS
    );
  }

  try {
    const result = await listAdminLeads({
      query: validation.data,
      actorId: permResult.auth.userId,
      ipAddress: clientIp,
    });

    return jsonOk(result, 200, NO_STORE_HEADERS);
  } catch (error) {
    console.error("Failed to list admin leads:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unable to retrieve customer leads.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

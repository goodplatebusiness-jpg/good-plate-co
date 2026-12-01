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
import { getAdminLeadById } from "@/lib/services/admin-leads";
import { isValidRequirementId } from "@/lib/validation/customer-requirement";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  if (!isValidRequirementId(id)) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Invalid lead ID.",
      { fieldErrors: { id: "Lead ID must be a valid UUID." } },
      NO_STORE_HEADERS
    );
  }

  try {
    const lead = await getAdminLeadById({
      leadId: id,
      actorId: permResult.auth.userId,
      ipAddress: clientIp,
    });

    if (!lead) {
      return jsonError(
        404,
        "LEAD_NOT_FOUND",
        "Customer requirement lead not found.",
        undefined,
        NO_STORE_HEADERS
      );
    }

    return jsonOk({ lead }, 200, NO_STORE_HEADERS);
  } catch (error) {
    console.error("Failed to fetch admin lead detail:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unable to retrieve customer lead details.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

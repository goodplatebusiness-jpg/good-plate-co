import type { NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  getAuthenticatedSession,
  parseRequirementClaimCookie,
} from "@/lib/auth/session";
import {
  NO_STORE_HEADERS,
  extractClientIp,
  isAllowedOrigin,
  jsonError,
  jsonOk,
} from "@/lib/http/responses";
import {
  RequirementServiceError,
  getCustomerRequirementById,
} from "@/lib/services/customer-requirements";
import { isValidRequirementId } from "@/lib/validation/customer-requirement";

const HEX_TOKEN_REGEX = /^[0-9a-f]{32,128}$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit("requirementRead", clientIp);
  if (!rateLimit.allowed) {
    return jsonError(
      429,
      "RATE_LIMIT_EXCEEDED",
      "Too many requests. Please try again later.",
      { retryAfterSeconds: rateLimit.retryAfterSeconds },
      {
        ...NO_STORE_HEADERS,
        "Retry-After": String(rateLimit.retryAfterSeconds),
      }
    );
  }

  if (!isAllowedOrigin(request)) {
    return jsonError(
      403,
      "INVALID_ORIGIN",
      "Cross-origin requests are not permitted.",
      undefined,
      NO_STORE_HEADERS
    );
  }

  const { id } = await context.params;
  if (!isValidRequirementId(id)) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Invalid requirement ID.",
      { fieldErrors: { id: "Requirement ID must be a valid UUID." } },
      NO_STORE_HEADERS
    );
  }

  const rawHeaderToken = request.headers.get("x-claim-token")?.trim();
  let explicitClaimToken: string | undefined;
  if (rawHeaderToken && rawHeaderToken.length > 0) {
    if (!HEX_TOKEN_REGEX.test(rawHeaderToken)) {
      return jsonError(
        400,
        "VALIDATION_ERROR",
        "claimToken format is invalid.",
        { fieldErrors: { claimToken: "claimToken format is invalid." } },
        NO_STORE_HEADERS
      );
    }
    explicitClaimToken = rawHeaderToken;
  }

  try {
    const cookieClaim = parseRequirementClaimCookie(request);
    const auth = await getAuthenticatedSession(request);

    const result = await getCustomerRequirementById({
      requirementId: id,
      explicitClaimToken,
      cookieClaim,
      auth,
    });

    return jsonOk(result, 200, NO_STORE_HEADERS);
  } catch (error) {
    if (error instanceof RequirementServiceError) {
      return jsonError(
        error.status,
        error.code,
        error.message,
        error.details,
        NO_STORE_HEADERS
      );
    }

    console.error("Failed to retrieve customer requirement:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred while retrieving your assessment.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

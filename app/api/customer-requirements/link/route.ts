import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { validateVerifiedExclusiveCustomer } from "@/lib/auth/requirement-actor";
import {
  clearRequirementClaimCookie,
  parseRequirementClaimCookie,
} from "@/lib/auth/session";
import {
  NO_STORE_HEADERS,
  isAllowedOrigin,
  jsonError,
  jsonOk,
} from "@/lib/http/responses";
import { prisma } from "@/lib/prisma";
import {
  RequirementServiceError,
  linkRequirementsToUser,
} from "@/lib/services/customer-requirements";
import { validateLinkRequirementInput } from "@/lib/validation/auth";

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return jsonError(
      403,
      "INVALID_ORIGIN",
      "Cross-origin requests are not permitted.",
      undefined,
      NO_STORE_HEADERS
    );
  }

  const authResult = await requireAuth(request);
  if (!authResult.ok) {
    return authResult.response;
  }

  const customerCheck = validateVerifiedExclusiveCustomer(
    authResult.auth,
    "requirement_link"
  );
  if (!customerCheck.ok) {
    return jsonError(
      customerCheck.status,
      customerCheck.code,
      customerCheck.message,
      undefined,
      NO_STORE_HEADERS
    );
  }

  let rawBody: unknown = {};
  const contentLength = request.headers.get("content-length");
  if (contentLength !== "0") {
    const text = await request.text();
    if (text.trim().length > 0) {
      try {
        rawBody = JSON.parse(text);
      } catch {
        return jsonError(
          400,
          "INVALID_JSON",
          "Request body must contain valid JSON.",
          undefined,
          NO_STORE_HEADERS
        );
      }
    }
  }

  const validation = validateLinkRequirementInput(rawBody);
  if (!validation.ok) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Invalid requirement link payload.",
      { fieldErrors: validation.fieldErrors },
      NO_STORE_HEADERS
    );
  }

  const cookieClaim = parseRequirementClaimCookie(request);
  const explicitRequirementId = validation.data.requirementId;
  const explicitClaimToken = validation.data.claimToken;

  if (!explicitRequirementId && !explicitClaimToken && !cookieClaim) {
    return jsonError(
      400,
      "MISSING_REQUIREMENT_CLAIM",
      "Provide requirementId and/or claimToken, or submit requirements in the current session first.",
      undefined,
      NO_STORE_HEADERS
    );
  }

  try {
    const result = await prisma.$transaction((tx) =>
      linkRequirementsToUser(tx, {
        userId: authResult.auth.userId,
        explicitRequirementId,
        explicitClaimToken,
        cookieClaim,
      })
    );

    if (result.linkedRequirements.length === 0) {
      return jsonError(
        403,
        "INVALID_REQUIREMENT_CLAIM",
        "You are not authorized to link this requirement.",
        undefined,
        NO_STORE_HEADERS
      );
    }

    const response = jsonOk(
      {
        linkedRequirements: result.linkedRequirements,
        alreadyLinked: result.alreadyLinked,
      },
      200,
      NO_STORE_HEADERS
    );
    clearRequirementClaimCookie(response);
    return response;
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

    console.error("Failed to link customer requirement:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unable to link requirement submission.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

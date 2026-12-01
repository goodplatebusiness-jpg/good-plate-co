import type { NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  attachRequirementClaimCookie,
  getAuthenticatedSession,
  parseRequirementClaimCookie,
} from "@/lib/auth/session";
import {
  NO_STORE_HEADERS,
  extractClientIp,
  isAllowedOrigin,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "@/lib/http/responses";
import {
  RequirementServiceError,
  createCustomerRequirement,
} from "@/lib/services/customer-requirements";
import { NutritionValidationError } from "@/lib/services/nutrition-calculator";
import {
  isHoneypotTriggered,
  validateCustomerRequirementInput,
} from "@/lib/validation/customer-requirement";

const MAX_REQUIREMENT_BODY_BYTES = 32 * 1024;

export async function POST(request: NextRequest) {
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit("requirements", clientIp);
  if (!rateLimit.allowed) {
    return jsonError(
      429,
      "RATE_LIMIT_EXCEEDED",
      "Too many submissions. Please try again later.",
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

  const rawIdempotencyKey = request.headers.get("idempotency-key");
  let idempotencyKey: string | null = null;
  if (rawIdempotencyKey !== null) {
    const trimmedKey = rawIdempotencyKey.trim();
    if (
      trimmedKey.length < 8 ||
      trimmedKey.length > 128 ||
      /\s/.test(trimmedKey)
    ) {
      return jsonError(
        400,
        "VALIDATION_ERROR",
        "Idempotency-Key must be 8 to 128 non-whitespace characters.",
        { fieldErrors: { idempotencyKey: "Invalid Idempotency-Key header." } },
        NO_STORE_HEADERS
      );
    }
    idempotencyKey = trimmedKey;
  }

  const parsed = await parseJsonBody(request, MAX_REQUIREMENT_BODY_BYTES);
  if (!parsed.ok) {
    return parsed.response;
  }

  if (isHoneypotTriggered(parsed.data)) {
    return jsonError(
      400,
      "SPAM_DETECTED",
      "Submission could not be processed.",
      undefined,
      NO_STORE_HEADERS
    );
  }

  const validation = validateCustomerRequirementInput(parsed.data);
  if (!validation.ok) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Please correct the highlighted requirement fields.",
      { fieldErrors: validation.fieldErrors },
      NO_STORE_HEADERS
    );
  }

  try {
    const auth = await getAuthenticatedSession(request);
    const cookieClaim = parseRequirementClaimCookie(request);
    const result = await createCustomerRequirement(
      validation.data,
      auth?.userId ?? null,
      { idempotencyKey, clientIp, cookieClaim }
    );

    const response = jsonOk(
      {
        submissionId: result.requirement.id,
        requirement: result.requirement,
        nutritionEstimate: result.nutritionEstimate,
        ...(result.rawClaimToken
          ? { claimToken: result.rawClaimToken }
          : {}),
        ...(result.isDuplicate ? { duplicate: true } : {}),
        nextStep: "REVIEW_NUTRITION_AND_INTEREST",
      },
      result.isDuplicate ? 200 : 201,
      NO_STORE_HEADERS
    );

    if (result.rawClaimToken) {
      attachRequirementClaimCookie(
        response,
        result.requirement.id,
        result.rawClaimToken
      );
    }

    return response;
  } catch (error) {
    if (error instanceof NutritionValidationError) {
      return jsonError(
        400,
        "VALIDATION_ERROR",
        error.message,
        { fieldErrors: error.fieldErrors },
        NO_STORE_HEADERS
      );
    }
    if (error instanceof RequirementServiceError) {
      return jsonError(
        error.status,
        error.code,
        error.message,
        error.details,
        NO_STORE_HEADERS
      );
    }
    console.error("Failed to create customer requirement:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred while saving your requirements.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

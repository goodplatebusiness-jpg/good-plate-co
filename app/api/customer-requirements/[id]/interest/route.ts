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
  parseJsonBody,
} from "@/lib/http/responses";
import {
  RequirementServiceError,
  updateCustomerRequirementInterest,
} from "@/lib/services/customer-requirements";
import {
  isValidRequirementId,
  validateRequirementInterestInput,
} from "@/lib/validation/customer-requirement";
import {
  collectEmailSecretsForRedaction,
  dispatchBusinessLeadEmailForRequirement,
} from "@/lib/email";
import { sanitizeErrorText } from "@/lib/whatsapp";
import {
  WhatsAppConsentServiceError,
  tryDispatchWhatsAppWelcomeIfConsented,
  type SerializedWhatsAppDispatchSummary,
} from "@/lib/whatsapp/consent-dispatch";

const MAX_INTEREST_BODY_BYTES = 4 * 1024;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit("requirementInterest", clientIp);
  if (!rateLimit.allowed) {
    return jsonError(
      429,
      "RATE_LIMIT_EXCEEDED",
      "Too many interest updates. Please try again later.",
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

  const parsed = await parseJsonBody(request, MAX_INTEREST_BODY_BYTES);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validation = validateRequirementInterestInput(parsed.data);
  if (!validation.ok) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Please provide a valid interest status.",
      { fieldErrors: validation.fieldErrors },
      NO_STORE_HEADERS
    );
  }

  try {
    const cookieClaim = parseRequirementClaimCookie(request);
    const auth = await getAuthenticatedSession(request);

    const updated = await updateCustomerRequirementInterest({
      requirementId: id,
      interestStatus: validation.data.interestStatus,
      explicitClaimToken: validation.data.claimToken,
      cookieClaim,
      auth,
    });

    if (
      updated.interestStatus === "INTERESTED" ||
      updated.interestStatus === "NOT_INTERESTED"
    ) {
      try {
        await dispatchBusinessLeadEmailForRequirement({
          requirementId: updated.requirementId,
        });
      } catch (emailError) {
        const safeEmailMsg =
          emailError instanceof Error
            ? sanitizeErrorText(
                emailError.message,
                collectEmailSecretsForRedaction()
              )
            : "Unknown business email dispatch error";
        console.error(
          "Business lead email dispatch failed after interest update:",
          safeEmailMsg
        );
      }
    }

    let whatsappDispatch: SerializedWhatsAppDispatchSummary | null = null;
    if (updated.interestStatus === "INTERESTED") {
      try {
        whatsappDispatch = await tryDispatchWhatsAppWelcomeIfConsented({
          requirementId: updated.requirementId,
          auth,
          explicitClaimToken: validation.data.claimToken,
          cookieClaim,
        });
      } catch (dispatchError) {
        if (
          dispatchError instanceof WhatsAppConsentServiceError &&
          (dispatchError.status === 401 || dispatchError.status === 403)
        ) {
          return jsonError(
            dispatchError.status,
            dispatchError.code,
            dispatchError.message,
            dispatchError.details,
            NO_STORE_HEADERS
          );
        }
        const safeMessage =
          dispatchError instanceof Error
            ? sanitizeErrorText(dispatchError.message)
            : "Unknown dispatch error";
        console.error(
          "WhatsApp welcome dispatch failed after interest update:",
          safeMessage
        );
        whatsappDispatch = {
          status: "FAILED",
          conversationId: null,
          attemptNumber: null,
          messageId: null,
          deliveryOutcomeUncertain: false,
        };
      }
    }

    return jsonOk(
      {
        success: true,
        requirementId: updated.requirementId,
        interestStatus: updated.interestStatus,
        interestedAt: updated.interestedAt,
        ...(whatsappDispatch ? { whatsappDispatch } : {}),
      },
      200,
      NO_STORE_HEADERS
    );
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

    console.error("Failed to update requirement interest:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred while updating your interest status.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

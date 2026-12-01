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
import { isValidRequirementId } from "@/lib/validation/customer-requirement";
import { validateWhatsAppConsentInput } from "@/lib/validation/whatsapp-consent";
import {
  WhatsAppConfigError,
  sanitizeErrorText,
} from "@/lib/whatsapp";
import {
  WhatsAppConsentServiceError,
  submitWhatsAppConsent,
} from "@/lib/whatsapp/consent-dispatch";

const MAX_WHATSAPP_CONSENT_BODY_BYTES = 4 * 1024;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit("whatsappConsent", clientIp);
  if (!rateLimit.allowed) {
    return jsonError(
      429,
      "RATE_LIMIT_EXCEEDED",
      "Too many WhatsApp consent requests. Please try again later.",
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

  const parsed = await parseJsonBody(request, MAX_WHATSAPP_CONSENT_BODY_BYTES);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validation = validateWhatsAppConsentInput(parsed.data);
  if (!validation.ok) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Explicit WhatsApp consent is required to proceed.",
      { fieldErrors: validation.fieldErrors },
      NO_STORE_HEADERS
    );
  }

  try {
    const cookieClaim = parseRequirementClaimCookie(request);
    const auth = await getAuthenticatedSession(request);

    const result = await submitWhatsAppConsent({
      requirementId: id,
      input: validation.data,
      explicitClaimToken: validation.data.claimToken,
      cookieClaim,
      auth,
      ipAddress: clientIp,
      userAgent: request.headers.get("user-agent"),
    });

    return jsonOk(result.body, result.httpStatus, NO_STORE_HEADERS);
  } catch (error) {
    if (error instanceof WhatsAppConsentServiceError) {
      return jsonError(
        error.status,
        error.code,
        error.message,
        error.details,
        NO_STORE_HEADERS
      );
    }

    if (error instanceof WhatsAppConfigError) {
      console.error(
        "WhatsApp configuration error during consent submission:",
        sanitizeErrorText(error.message)
      );
      return jsonError(
        500,
        "WHATSAPP_CONFIGURATION_ERROR",
        "WhatsApp messaging configuration is invalid.",
        undefined,
        NO_STORE_HEADERS
      );
    }

    const safeMessage =
      error instanceof Error
        ? sanitizeErrorText(error.message)
        : "Unknown error";
    console.error("Failed to record WhatsApp consent:", safeMessage);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred while recording your WhatsApp consent.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

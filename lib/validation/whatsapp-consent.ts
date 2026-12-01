import type { ValidationResult } from "./customer-requirement.ts";

export const WHATSAPP_CONSENT_WORDING =
  "I agree to receive WhatsApp messages from Maushuu regarding my meal service enquiry. I understand that I can withdraw my consent at any time.";

export const DEFAULT_WHATSAPP_CONSENT_POLICY_VERSION = "whatsapp_contact_v1";

export const ALLOWED_VISITOR_CONSENT_SOURCES = [
  "WEB_RESULTS_PAGE",
  "WEB_POST_INTEREST_FORM",
] as const;

export type VisitorWhatsAppConsentSource =
  (typeof ALLOWED_VISITOR_CONSENT_SOURCES)[number];

export interface ValidatedWhatsAppConsentInput {
  whatsappConsentAccepted: true;
  consentSource: VisitorWhatsAppConsentSource;
  reconsent: boolean;
  claimToken?: string;
}

const HEX_TOKEN_REGEX = /^[0-9a-f]{32,128}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validates explicit visitor WhatsApp contact consent input.
 * Requires strict boolean `true` for `whatsappConsentAccepted` so unchecked
 * or string-coerced values never record consent or trigger WhatsApp messages.
 */
export function validateWhatsAppConsentInput(
  body: unknown
): ValidationResult<ValidatedWhatsAppConsentInput> {
  if (!isPlainRecord(body)) {
    return {
      ok: false,
      fieldErrors: { body: "Request body must be a JSON object." },
    };
  }

  const fieldErrors: Record<string, string> = {};

  if (body.whatsappConsentAccepted !== true) {
    fieldErrors.whatsappConsentAccepted =
      "Explicit WhatsApp contact consent is required.";
  }

  let consentSource: VisitorWhatsAppConsentSource = "WEB_RESULTS_PAGE";
  if (
    body.consentSource !== undefined &&
    body.consentSource !== null &&
    body.consentSource !== ""
  ) {
    if (typeof body.consentSource !== "string") {
      fieldErrors.consentSource = `consentSource must be one of: ${ALLOWED_VISITOR_CONSENT_SOURCES.join(", ")}.`;
    } else {
      const normalized = body.consentSource.trim().toUpperCase();
      if (
        !ALLOWED_VISITOR_CONSENT_SOURCES.includes(
          normalized as VisitorWhatsAppConsentSource
        )
      ) {
        fieldErrors.consentSource = `consentSource must be one of: ${ALLOWED_VISITOR_CONSENT_SOURCES.join(", ")}.`;
      } else {
        consentSource = normalized as VisitorWhatsAppConsentSource;
      }
    }
  }

  let reconsent = false;
  if (body.reconsent !== undefined && body.reconsent !== null) {
    if (typeof body.reconsent !== "boolean") {
      fieldErrors.reconsent = "reconsent must be a boolean.";
    } else {
      reconsent = body.reconsent;
    }
  }

  let claimToken: string | undefined;
  if (
    body.claimToken !== undefined &&
    body.claimToken !== null &&
    body.claimToken !== ""
  ) {
    if (
      typeof body.claimToken !== "string" ||
      !HEX_TOKEN_REGEX.test(body.claimToken.trim())
    ) {
      fieldErrors.claimToken = "claimToken format is invalid.";
    } else {
      claimToken = body.claimToken.trim();
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      whatsappConsentAccepted: true,
      consentSource,
      reconsent,
      ...(claimToken ? { claimToken } : {}),
    },
  };
}

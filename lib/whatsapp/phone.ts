import { normalizePhoneNumber } from "../validation/customer-requirement.ts";
import { WhatsAppPhoneError, maskPhoneForLogs } from "./errors.ts";

export { maskPhoneForLogs };

const STRICT_E164_REGEX = /^\+[1-9]\d{6,14}$/;
const STRICT_WA_ID_REGEX = /^[1-9]\d{6,14}$/;

export interface NormalizedWhatsAppPhone {
  raw: string;
  phoneNormalized: string;
  waId: string;
}

/**
 * Reuses the canonical questionnaire phone normalizer to produce both
 * E.164 (`+...`) and Meta WhatsApp digits-only `waId` (`91...`).
 */
export function normalizeRecipientPhoneForWhatsApp(
  rawPhone: string
): { ok: true; data: NormalizedWhatsAppPhone } | { ok: false; error: string } {
  const result = normalizePhoneNumber(rawPhone);
  if (!result.ok) {
    return result;
  }

  const waId = result.normalized.slice(1);
  if (!STRICT_WA_ID_REGEX.test(waId)) {
    return {
      ok: false,
      error: "Normalized phone number could not be converted to a valid WhatsApp ID.",
    };
  }

  return {
    ok: true,
    data: {
      raw: result.raw,
      phoneNormalized: result.normalized,
      waId,
    },
  };
}

/**
 * Converts a stored E.164 phone number (`+91...`) into a Meta digits-only `waId`.
 */
export function e164ToWaId(phoneNormalized: string): string {
  const trimmed = phoneNormalized.trim();
  if (!STRICT_E164_REGEX.test(trimmed)) {
    throw new WhatsAppPhoneError(
      "INVALID_PHONE_NUMBER",
      "Phone number must be in valid E.164 format starting with '+'."
    );
  }

  const check = normalizePhoneNumber(trimmed);
  if (!check.ok) {
    throw new WhatsAppPhoneError("INVALID_PHONE_NUMBER", check.error);
  }

  return check.normalized.slice(1);
}

/**
 * Validates a Meta digits-only `wa_id` (no leading '+', spaces, or punctuation)
 * against the repository's E.164 rules and returns `{ ok, waId, phoneNormalized }`.
 */
export function validateWhatsAppId(
  waId: string
):
  | { ok: true; waId: string; phoneNormalized: string }
  | { ok: false; error: string } {
  const trimmed = waId.trim();
  if (!STRICT_WA_ID_REGEX.test(trimmed)) {
    return {
      ok: false,
      error:
        "WhatsApp ID (waId) must contain 7 to 15 digits with country code and no leading '+' or zero.",
    };
  }

  const check = normalizePhoneNumber(`+${trimmed}`);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  return {
    ok: true,
    waId: trimmed,
    phoneNormalized: check.normalized,
  };
}

/**
 * Converts a Meta digits-only `waId` into canonical E.164 (`+...`).
 */
export function waIdToE164(waId: string): string {
  const result = validateWhatsAppId(waId);
  if (!result.ok) {
    throw new WhatsAppPhoneError("INVALID_WA_ID", result.error);
  }
  return result.phoneNormalized;
}

/**
 * Validates the optional human-readable business sender display phone number
 * (distinct from Meta's opaque numeric Phone Number ID).
 */
export function validateSenderDisplayNumber(
  rawDisplay: string
): { ok: true; data: NormalizedWhatsAppPhone } | { ok: false; error: string } {
  return normalizeRecipientPhoneForWhatsApp(rawDisplay);
}

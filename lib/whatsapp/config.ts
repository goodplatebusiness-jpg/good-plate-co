import { WhatsAppConfigError } from "./errors.ts";
import { validateSenderDisplayNumber } from "./phone.ts";

export type EnvRecord = Readonly<Record<string, string | undefined>>;

export const DEFAULT_WHATSAPP_API_TIMEOUT_MS = 10_000;
export const MIN_WHATSAPP_API_TIMEOUT_MS = 1_000;
export const MAX_WHATSAPP_API_TIMEOUT_MS = 30_000;

const META_API_VERSION_REGEX = /^v\d+\.\d+$/;
const META_NUMERIC_ID_REGEX = /^\d{8,25}$/;
const META_TEMPLATE_NAME_REGEX = /^[a-z0-9_]{1,512}$/;
const META_TEMPLATE_LANG_REGEX = /^[a-z]{2}(_[A-Z]{2})?$/;
const POLICY_VERSION_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;

export interface WhatsAppDisabledOutboundConfig {
  enabled: false;
  apiVersion: null;
  phoneNumberId: null;
  businessAccountId: null;
  senderDisplayNumber: null;
  accessToken: null;
  welcomeTemplateName: null;
  welcomeTemplateLang: null;
  consentPolicyVersion: null;
  timeoutMs: number;
}

export interface WhatsAppEnabledOutboundConfig {
  enabled: true;
  apiVersion: string;
  phoneNumberId: string;
  businessAccountId: string | null;
  senderDisplayNumber: string | null;
  accessToken: string;
  welcomeTemplateName: string;
  welcomeTemplateLang: string;
  consentPolicyVersion: string;
  timeoutMs: number;
}

export type WhatsAppOutboundConfig =
  | WhatsAppDisabledOutboundConfig
  | WhatsAppEnabledOutboundConfig;

export interface WhatsAppDisabledWebhookConfig {
  enabled: false;
  phoneNumberId: null;
  appSecret: null;
  webhookVerifyToken: null;
}

export interface WhatsAppEnabledWebhookConfig {
  enabled: true;
  phoneNumberId: string;
  appSecret: string;
  webhookVerifyToken: string;
}

export type WhatsAppWebhookConfig =
  | WhatsAppDisabledWebhookConfig
  | WhatsAppEnabledWebhookConfig;

/**
 * Guards server-only WhatsApp config and client modules against accidental client bundling.
 */
export function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new WhatsAppConfigError(
      "SERVER_ONLY_VIOLATION",
      "WhatsApp configuration and API client may only execute on the server."
    );
  }
}

function getTrimmedEnv(env: EnvRecord, key: string): string | null {
  const value = env[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseWhatsAppEnabledFlag(env: EnvRecord): boolean {
  const raw = getTrimmedEnv(env, "WHATSAPP_ENABLED");
  if (raw === null) {
    return false;
  }
  const lowered = raw.toLowerCase();
  if (lowered === "true") {
    return true;
  }
  if (lowered === "false") {
    return false;
  }
  throw new WhatsAppConfigError(
    "INVALID_WHATSAPP_CONFIG",
    'WHATSAPP_ENABLED must be either "true" or "false".',
    ["WHATSAPP_ENABLED"]
  );
}

function parseTimeoutMs(env: EnvRecord, invalidFields: string[]): number {
  const raw = getTrimmedEnv(env, "WHATSAPP_API_TIMEOUT_MS");
  if (raw === null) {
    return DEFAULT_WHATSAPP_API_TIMEOUT_MS;
  }
  if (!/^\d+$/.test(raw)) {
    invalidFields.push(
      `WHATSAPP_API_TIMEOUT_MS (must be an integer between ${MIN_WHATSAPP_API_TIMEOUT_MS} and ${MAX_WHATSAPP_API_TIMEOUT_MS})`
    );
    return DEFAULT_WHATSAPP_API_TIMEOUT_MS;
  }
  const parsed = Number.parseInt(raw, 10);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < MIN_WHATSAPP_API_TIMEOUT_MS ||
    parsed > MAX_WHATSAPP_API_TIMEOUT_MS
  ) {
    invalidFields.push(
      `WHATSAPP_API_TIMEOUT_MS (must be between ${MIN_WHATSAPP_API_TIMEOUT_MS} and ${MAX_WHATSAPP_API_TIMEOUT_MS} ms)`
    );
    return DEFAULT_WHATSAPP_API_TIMEOUT_MS;
  }
  return parsed;
}

function validateRequiredSecret(
  env: EnvRecord,
  key: string,
  minLength: number,
  invalidFields: string[]
): string | null {
  const value = getTrimmedEnv(env, key);
  if (value === null) {
    invalidFields.push(`${key} (missing)`);
    return null;
  }
  if (/\s/.test(value) || value.length < minLength) {
    invalidFields.push(
      `${key} (must be at least ${minLength} non-whitespace characters)`
    );
    return null;
  }
  return value;
}

/**
 * Loads and validates ONLY outbound Meta Cloud API configuration (Phase 4B/4C).
 * WHATSAPP_APP_SECRET and WHATSAPP_WEBHOOK_VERIFY_TOKEN are intentionally NOT required here.
 * WHATSAPP_API_VERSION has NO hardcoded default and must be explicitly configured when enabled.
 */
export function loadWhatsAppOutboundConfig(
  env: EnvRecord = process.env
): WhatsAppOutboundConfig {
  assertServerOnly();

  const enabled = parseWhatsAppEnabledFlag(env);
  if (!enabled) {
    return {
      enabled: false,
      apiVersion: null,
      phoneNumberId: null,
      businessAccountId: null,
      senderDisplayNumber: null,
      accessToken: null,
      welcomeTemplateName: null,
      welcomeTemplateLang: null,
      consentPolicyVersion: null,
      timeoutMs: DEFAULT_WHATSAPP_API_TIMEOUT_MS,
    };
  }

  const invalidFields: string[] = [];

  const apiVersion = getTrimmedEnv(env, "WHATSAPP_API_VERSION");
  if (apiVersion === null || !META_API_VERSION_REGEX.test(apiVersion)) {
    invalidFields.push(
      "WHATSAPP_API_VERSION (must be explicitly configured in format v<major>.<minor>, e.g. a currently supported Meta Graph API version)"
    );
  }

  const phoneNumberId = getTrimmedEnv(env, "WHATSAPP_PHONE_NUMBER_ID");
  if (phoneNumberId === null || !META_NUMERIC_ID_REGEX.test(phoneNumberId)) {
    invalidFields.push(
      "WHATSAPP_PHONE_NUMBER_ID (must be an 8-25 digit Meta Phone Number ID)"
    );
  }

  const businessAccountId = getTrimmedEnv(env, "WHATSAPP_BUSINESS_ACCOUNT_ID");
  if (
    businessAccountId !== null &&
    !META_NUMERIC_ID_REGEX.test(businessAccountId)
  ) {
    invalidFields.push(
      "WHATSAPP_BUSINESS_ACCOUNT_ID (must be an 8-25 digit Meta WABA ID when provided)"
    );
  }

  let senderDisplayNumber: string | null = null;
  const rawSenderDisplay = getTrimmedEnv(env, "WHATSAPP_SENDER_DISPLAY_NUMBER");
  if (rawSenderDisplay !== null) {
    const check = validateSenderDisplayNumber(rawSenderDisplay);
    if (!check.ok) {
      invalidFields.push(
        "WHATSAPP_SENDER_DISPLAY_NUMBER (must be a valid E.164 or 10-digit Indian mobile number when provided)"
      );
    } else {
      senderDisplayNumber = check.data.phoneNormalized;
    }
  }

  const accessToken = validateRequiredSecret(
    env,
    "WHATSAPP_ACCESS_TOKEN",
    20,
    invalidFields
  );

  const welcomeTemplateName = getTrimmedEnv(
    env,
    "WHATSAPP_WELCOME_TEMPLATE_NAME"
  );
  if (
    welcomeTemplateName === null ||
    !META_TEMPLATE_NAME_REGEX.test(welcomeTemplateName)
  ) {
    invalidFields.push(
      "WHATSAPP_WELCOME_TEMPLATE_NAME (must contain lowercase letters, digits, or underscores)"
    );
  }

  const welcomeTemplateLang = getTrimmedEnv(
    env,
    "WHATSAPP_WELCOME_TEMPLATE_LANG"
  );
  if (
    welcomeTemplateLang === null ||
    !META_TEMPLATE_LANG_REGEX.test(welcomeTemplateLang)
  ) {
    invalidFields.push(
      "WHATSAPP_WELCOME_TEMPLATE_LANG (must match Meta locale format such as en or en_US)"
    );
  }

  const consentPolicyVersion = getTrimmedEnv(
    env,
    "WHATSAPP_CONSENT_POLICY_VERSION"
  );
  if (
    consentPolicyVersion === null ||
    !POLICY_VERSION_REGEX.test(consentPolicyVersion)
  ) {
    invalidFields.push(
      "WHATSAPP_CONSENT_POLICY_VERSION (must be 1-64 characters of [a-zA-Z0-9._-])"
    );
  }

  const timeoutMs = parseTimeoutMs(env, invalidFields);

  if (
    invalidFields.length > 0 ||
    apiVersion === null ||
    phoneNumberId === null ||
    accessToken === null ||
    welcomeTemplateName === null ||
    welcomeTemplateLang === null ||
    consentPolicyVersion === null
  ) {
    throw new WhatsAppConfigError(
      "INVALID_WHATSAPP_CONFIG",
      `Invalid or missing WhatsApp outbound configuration: ${invalidFields.join("; ")}.`,
      invalidFields
    );
  }

  return {
    enabled: true,
    apiVersion,
    phoneNumberId,
    businessAccountId,
    senderDisplayNumber,
    accessToken,
    welcomeTemplateName,
    welcomeTemplateLang,
    consentPolicyVersion,
    timeoutMs,
  };
}

/**
 * Loads and validates webhook-specific configuration (for Phase 4D webhook initialization).
 * Strictly requires WHATSAPP_APP_SECRET and WHATSAPP_WEBHOOK_VERIFY_TOKEN when enabled.
 */
export function loadWhatsAppWebhookConfig(
  env: EnvRecord = process.env
): WhatsAppWebhookConfig {
  assertServerOnly();

  const enabled = parseWhatsAppEnabledFlag(env);
  if (!enabled) {
    return {
      enabled: false,
      phoneNumberId: null,
      appSecret: null,
      webhookVerifyToken: null,
    };
  }

  const invalidFields: string[] = [];

  const phoneNumberId = getTrimmedEnv(env, "WHATSAPP_PHONE_NUMBER_ID");
  if (phoneNumberId === null || !META_NUMERIC_ID_REGEX.test(phoneNumberId)) {
    invalidFields.push(
      "WHATSAPP_PHONE_NUMBER_ID (must be an 8-25 digit Meta Phone Number ID)"
    );
  }

  const appSecret = validateRequiredSecret(
    env,
    "WHATSAPP_APP_SECRET",
    16,
    invalidFields
  );

  const webhookVerifyToken = validateRequiredSecret(
    env,
    "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
    16,
    invalidFields
  );

  if (
    invalidFields.length > 0 ||
    phoneNumberId === null ||
    appSecret === null ||
    webhookVerifyToken === null
  ) {
    throw new WhatsAppConfigError(
      "INVALID_WHATSAPP_CONFIG",
      `Invalid or missing WhatsApp webhook configuration: ${invalidFields.join("; ")}.`,
      invalidFields
    );
  }

  return {
    enabled: true,
    phoneNumberId,
    appSecret,
    webhookVerifyToken,
  };
}

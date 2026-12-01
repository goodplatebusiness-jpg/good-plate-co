import type { EnvRecord } from "../whatsapp/config.ts";
import { EmailConfigError } from "./errors.ts";

export const DEFAULT_EMAIL_SMTP_TIMEOUT_MS = 10_000;
export const MIN_EMAIL_SMTP_TIMEOUT_MS = 1_000;
export const MAX_EMAIL_SMTP_TIMEOUT_MS = 60_000;

const EMAIL_ADDRESS_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const DISPLAY_FROM_REGEX = /^[^<>]{1,120}<([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)>$/;
const HOSTNAME_REGEX = /^[a-zA-Z0-9.-]{1,253}$/;

export interface DisabledBusinessEmailConfig {
  enabled: false;
  smtpHost: null;
  smtpPort: null;
  smtpSecure: false;
  smtpUser: null;
  smtpPassword: null;
  emailFrom: null;
  notificationRecipients: readonly string[];
  timeoutMs: number;
}

export interface EnabledBusinessEmailConfig {
  enabled: true;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPassword: string;
  emailFrom: string;
  notificationRecipients: readonly string[];
  timeoutMs: number;
}

export type BusinessEmailConfig =
  | DisabledBusinessEmailConfig
  | EnabledBusinessEmailConfig;

/**
 * Guards server-only email configuration and SMTP transport modules against accidental client bundling.
 */
export function assertEmailServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new EmailConfigError(
      "SERVER_ONLY_VIOLATION",
      "Business email configuration and SMTP transport may only execute on the server."
    );
  }
}

function getTrimmedEnv(env: EnvRecord, key: string): string | null {
  const value = env[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseEmailEnabledFlag(env: EnvRecord): boolean {
  const raw = getTrimmedEnv(env, "EMAIL_ENABLED");
  if (raw === null) {
    return false;
  }
  const lowered = raw.toLowerCase();
  if (lowered === "true") return true;
  if (lowered === "false") return false;
  throw new EmailConfigError(
    "INVALID_EMAIL_CONFIG",
    'EMAIL_ENABLED must be either "true" or "false".',
    ["EMAIL_ENABLED"]
  );
}

function parseTimeoutMs(env: EnvRecord, invalidFields: string[]): number {
  const raw = getTrimmedEnv(env, "EMAIL_SMTP_TIMEOUT_MS");
  if (raw === null) {
    return DEFAULT_EMAIL_SMTP_TIMEOUT_MS;
  }
  if (!/^\d+$/.test(raw)) {
    invalidFields.push(
      `EMAIL_SMTP_TIMEOUT_MS (must be an integer between ${MIN_EMAIL_SMTP_TIMEOUT_MS} and ${MAX_EMAIL_SMTP_TIMEOUT_MS})`
    );
    return DEFAULT_EMAIL_SMTP_TIMEOUT_MS;
  }
  const parsed = Number.parseInt(raw, 10);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < MIN_EMAIL_SMTP_TIMEOUT_MS ||
    parsed > MAX_EMAIL_SMTP_TIMEOUT_MS
  ) {
    invalidFields.push(
      `EMAIL_SMTP_TIMEOUT_MS (must be between ${MIN_EMAIL_SMTP_TIMEOUT_MS} and ${MAX_EMAIL_SMTP_TIMEOUT_MS} ms)`
    );
    return DEFAULT_EMAIL_SMTP_TIMEOUT_MS;
  }
  return parsed;
}

function isValidFromAddress(value: string): boolean {
  if (/[\r\n]/.test(value)) return false;
  if (EMAIL_ADDRESS_REGEX.test(value)) return true;
  const displayMatch = DISPLAY_FROM_REGEX.exec(value);
  return Boolean(displayMatch && EMAIL_ADDRESS_REGEX.test(displayMatch[1] ?? ""));
}

function parseRecipientEmails(
  rawValue: string | null,
  invalidFields: string[]
): string[] {
  if (!rawValue) {
    invalidFields.push("BUSINESS_NOTIFICATION_TO (missing)");
    return [];
  }

  const parts = rawValue
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  if (parts.length === 0) {
    invalidFields.push("BUSINESS_NOTIFICATION_TO (missing)");
    return [];
  }

  const valid: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (!EMAIL_ADDRESS_REGEX.test(part) || /[\r\n]/.test(part)) {
      invalidFields.push(
        "BUSINESS_NOTIFICATION_TO (must contain valid comma-separated email addresses)"
      );
      return [];
    }
    const lowered = part.toLowerCase();
    if (!seen.has(lowered)) {
      seen.add(lowered);
      valid.push(lowered);
    }
  }
  return valid;
}

/**
 * Loads and validates server-side SMTP email configuration.
 * Fails closed (`enabled: false`) when EMAIL_ENABLED is unset or "false",
 * and throws `EmailConfigError` if enabled with missing/invalid credentials.
 * Never embeds secrets in thrown error messages.
 */
export function loadBusinessEmailConfig(
  env: EnvRecord = process.env
): BusinessEmailConfig {
  assertEmailServerOnly();

  const enabled = parseEmailEnabledFlag(env);
  if (!enabled) {
    return {
      enabled: false,
      smtpHost: null,
      smtpPort: null,
      smtpSecure: false,
      smtpUser: null,
      smtpPassword: null,
      emailFrom: null,
      notificationRecipients: [],
      timeoutMs: DEFAULT_EMAIL_SMTP_TIMEOUT_MS,
    };
  }

  const invalidFields: string[] = [];

  const smtpHost = getTrimmedEnv(env, "SMTP_HOST");
  if (smtpHost === null || !HOSTNAME_REGEX.test(smtpHost)) {
    invalidFields.push("SMTP_HOST (must be a valid SMTP hostname)");
  }

  const rawPort = getTrimmedEnv(env, "SMTP_PORT");
  let smtpPort: number | null = null;
  if (rawPort === null || !/^\d+$/.test(rawPort)) {
    invalidFields.push("SMTP_PORT (must be an integer port between 1 and 65535)");
  } else {
    const parsedPort = Number.parseInt(rawPort, 10);
    if (!Number.isSafeInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      invalidFields.push("SMTP_PORT (must be an integer port between 1 and 65535)");
    } else {
      smtpPort = parsedPort;
    }
  }

  const rawSecure = getTrimmedEnv(env, "SMTP_SECURE");
  let smtpSecure = smtpPort === 465;
  if (rawSecure !== null) {
    const lowered = rawSecure.toLowerCase();
    if (lowered === "true") {
      smtpSecure = true;
    } else if (lowered === "false") {
      smtpSecure = false;
    } else {
      invalidFields.push('SMTP_SECURE (must be "true" or "false" when provided)');
    }
  }

  const smtpUser = getTrimmedEnv(env, "SMTP_USER");
  if (smtpUser === null || /[\r\n]/.test(smtpUser)) {
    invalidFields.push("SMTP_USER (missing or contains control characters)");
  }

  const smtpPassword = getTrimmedEnv(env, "SMTP_PASSWORD");
  if (smtpPassword === null || /[\r\n]/.test(smtpPassword)) {
    invalidFields.push("SMTP_PASSWORD (missing or contains control characters)");
  }

  const emailFrom = getTrimmedEnv(env, "EMAIL_FROM");
  if (emailFrom === null || !isValidFromAddress(emailFrom)) {
    invalidFields.push("EMAIL_FROM (must be a valid sender email address)");
  }

  const notificationRecipients = parseRecipientEmails(
    getTrimmedEnv(env, "BUSINESS_NOTIFICATION_TO"),
    invalidFields
  );

  const timeoutMs = parseTimeoutMs(env, invalidFields);

  if (
    invalidFields.length > 0 ||
    smtpHost === null ||
    smtpPort === null ||
    smtpUser === null ||
    smtpPassword === null ||
    emailFrom === null ||
    notificationRecipients.length === 0
  ) {
    throw new EmailConfigError(
      "INVALID_EMAIL_CONFIG",
      `Invalid or missing business email configuration: ${invalidFields.join("; ")}.`,
      invalidFields
    );
  }

  return {
    enabled: true,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPassword,
    emailFrom,
    notificationRecipients,
    timeoutMs,
  };
}

/**
 * Collects configured sensitive email secrets for log sanitization.
 */
export function collectEmailSecretsForRedaction(env: EnvRecord = process.env): string[] {
  const list: string[] = [];
  for (const key of ["SMTP_PASSWORD", "SMTP_USER"]) {
    const val = env[key]?.trim();
    if (val && val.length >= 6) {
      list.push(val);
    }
  }
  return list;
}

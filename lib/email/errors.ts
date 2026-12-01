import { sanitizeErrorText } from "../whatsapp/errors.ts";

export type EmailConfigErrorCode =
  | "EMAIL_DISABLED"
  | "INVALID_EMAIL_CONFIG"
  | "SERVER_ONLY_VIOLATION";

export type EmailSendErrorCategory =
  | "INVALID_INPUT"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "RATE_LIMITED"
  | "TEMPORARY_SMTP_FAILURE"
  | "AUTHENTICATION_ERROR"
  | "PERMANENT_SMTP_REJECTION";

export const DEFAULT_MAX_EMAIL_ATTEMPTS = 3;
export const EMAIL_RETRY_BACKOFF_SECONDS = [60, 300, 900] as const;
export const EMAIL_RETRY_MAX_JITTER_SECONDS = 15;

export class EmailConfigError extends Error {
  readonly code: EmailConfigErrorCode;
  readonly missingOrInvalidFields: readonly string[];

  constructor(
    code: EmailConfigErrorCode,
    message: string,
    missingOrInvalidFields: readonly string[] = []
  ) {
    super(sanitizeErrorText(message));
    this.name = "EmailConfigError";
    this.code = code;
    this.missingOrInvalidFields = [...missingOrInvalidFields];
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      missingOrInvalidFields: this.missingOrInvalidFields,
    };
  }
}

export interface EmailSendErrorOptions {
  category: EmailSendErrorCategory;
  message: string;
  smtpResponseCode?: number | null;
  smtpCommand?: string | null;
  errorCode?: string | null;
  retryable: boolean;
  /**
   * True when a socket/connection dropped or timed out after the request may have
   * been transmitted to the SMTP relay, so automated retries could send duplicates.
   */
  deliveryOutcomeUncertain?: boolean;
  secretsToRedact?: readonly (string | null | undefined)[];
}

export class EmailSendError extends Error {
  readonly category: EmailSendErrorCategory;
  readonly smtpResponseCode: number | null;
  readonly smtpCommand: string | null;
  readonly errorCode: string | null;
  readonly retryable: boolean;
  readonly deliveryOutcomeUncertain: boolean;

  constructor(options: EmailSendErrorOptions) {
    const secrets = options.secretsToRedact ?? [];
    super(sanitizeErrorText(options.message, secrets));
    this.name = "EmailSendError";
    this.category = options.category;
    this.smtpResponseCode = options.smtpResponseCode ?? null;
    this.smtpCommand = options.smtpCommand
      ? sanitizeErrorText(options.smtpCommand, secrets)
      : null;
    this.errorCode = options.errorCode
      ? sanitizeErrorText(options.errorCode, secrets)
      : null;
    this.retryable = options.retryable;
    this.deliveryOutcomeUncertain = options.deliveryOutcomeUncertain ?? false;
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      category: this.category,
      message: this.message,
      smtpResponseCode: this.smtpResponseCode,
      smtpCommand: this.smtpCommand,
      errorCode: this.errorCode,
      retryable: this.retryable,
      deliveryOutcomeUncertain: this.deliveryOutcomeUncertain,
    };
  }
}

interface SmtpLikeError {
  message?: unknown;
  code?: unknown;
  responseCode?: unknown;
  command?: unknown;
  name?: unknown;
}

function asOptionalFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Classifies transport/SMTP exceptions into sanitized, retry-aware EmailSendError
 * instances. Network timeouts and mid-flight socket resets mark delivery as uncertain
 * so retry workers do not blindly cause duplicate business emails.
 */
export function classifyEmailSendError(
  err: unknown,
  secretsToRedact: readonly (string | null | undefined)[] = []
): EmailSendError {
  if (err instanceof EmailSendError) {
    return err;
  }

  const obj = (
    err && typeof err === "object" ? (err as SmtpLikeError) : {}
  ) as SmtpLikeError;
  const rawMessage =
    asOptionalString(obj.message) ??
    (err instanceof Error ? err.message : String(err));
  const errorCode = asOptionalString(obj.code)?.toUpperCase() ?? null;
  const smtpResponseCode = asOptionalFiniteNumber(obj.responseCode);
  const smtpCommand = asOptionalString(obj.command)?.toUpperCase() ?? null;
  const errorName = asOptionalString(obj.name) ?? "";

  if (
    errorName === "AbortError" ||
    errorCode === "ETIMEDOUT" ||
    /timed out|timeout|greeting never received/i.test(rawMessage)
  ) {
    return new EmailSendError({
      category: "TIMEOUT",
      message: `SMTP request timed out (${errorCode ?? "TIMEOUT"}): ${rawMessage}`,
      smtpResponseCode,
      smtpCommand,
      errorCode: errorCode ?? "ETIMEDOUT",
      retryable: false,
      deliveryOutcomeUncertain: true,
      secretsToRedact,
    });
  }

  if (errorCode === "ESOCKET" || errorCode === "ECONNRESET" || errorCode === "EPIPE") {
    const preSendCommand = smtpCommand === "CONN";
    return new EmailSendError({
      category: "NETWORK_ERROR",
      message: `SMTP connection error (${errorCode}): ${rawMessage}`,
      smtpResponseCode,
      smtpCommand,
      errorCode,
      retryable: preSendCommand,
      deliveryOutcomeUncertain: !preSendCommand,
      secretsToRedact,
    });
  }

  if (
    errorCode === "ECONNREFUSED" ||
    errorCode === "ENOTFOUND" ||
    errorCode === "EAI_AGAIN" ||
    errorCode === "EDNS" ||
    errorCode === "EHOSTUNREACH" ||
    errorCode === "ENETUNREACH"
  ) {
    return new EmailSendError({
      category: "TEMPORARY_SMTP_FAILURE",
      message: `SMTP peer unreachable before transmission (${errorCode}): ${rawMessage}`,
      smtpResponseCode,
      smtpCommand,
      errorCode,
      retryable: true,
      deliveryOutcomeUncertain: false,
      secretsToRedact,
    });
  }

  if (
    errorCode === "EAUTH" ||
    smtpResponseCode === 535 ||
    smtpResponseCode === 534 ||
    smtpResponseCode === 530
  ) {
    return new EmailSendError({
      category: "AUTHENTICATION_ERROR",
      message: `SMTP authentication rejected (${smtpResponseCode ?? errorCode ?? "AUTH"}): ${rawMessage}`,
      smtpResponseCode,
      smtpCommand,
      errorCode: errorCode ?? "EAUTH",
      retryable: false,
      deliveryOutcomeUncertain: false,
      secretsToRedact,
    });
  }

  if (smtpResponseCode === 421 || smtpResponseCode === 429) {
    return new EmailSendError({
      category: "RATE_LIMITED",
      message: `SMTP temporary throttling (code ${smtpResponseCode}): ${rawMessage}`,
      smtpResponseCode,
      smtpCommand,
      errorCode,
      retryable: true,
      deliveryOutcomeUncertain: false,
      secretsToRedact,
    });
  }

  if (smtpResponseCode !== null && smtpResponseCode >= 400 && smtpResponseCode < 500) {
    return new EmailSendError({
      category: "TEMPORARY_SMTP_FAILURE",
      message: `SMTP transient 4xx rejection (code ${smtpResponseCode}): ${rawMessage}`,
      smtpResponseCode,
      smtpCommand,
      errorCode,
      retryable: true,
      deliveryOutcomeUncertain: false,
      secretsToRedact,
    });
  }

  if (
    errorCode === "EENVELOPE" ||
    errorCode === "EMESSAGE" ||
    (smtpResponseCode !== null && smtpResponseCode >= 500)
  ) {
    return new EmailSendError({
      category: "PERMANENT_SMTP_REJECTION",
      message: `SMTP permanent rejection (${smtpResponseCode ?? errorCode ?? "5xx"}): ${rawMessage}`,
      smtpResponseCode,
      smtpCommand,
      errorCode,
      retryable: false,
      deliveryOutcomeUncertain: false,
      secretsToRedact,
    });
  }

  // Unknown unexpected transport throw: fail safely as uncertain so we never blindly duplicate mail
  return new EmailSendError({
    category: "NETWORK_ERROR",
    message: `Unexpected email delivery failure: ${rawMessage}`,
    smtpResponseCode,
    smtpCommand,
    errorCode,
    retryable: false,
    deliveryOutcomeUncertain: true,
    secretsToRedact,
  });
}

/**
 * Computes the next retry timestamp strictly for definitively unsent transient
 * SMTP failures. Returns null for uncertain deliveries, permanent errors, and
 * exhausted attempt counts.
 */
export function computeNextEmailRetryAt(params: {
  retryable: boolean;
  deliveryOutcomeUncertain: boolean;
  nextAttemptCount: number;
  maxAttempts: number;
  now: Date;
  randomFn?: () => number;
}): Date | null {
  if (
    !params.retryable ||
    params.deliveryOutcomeUncertain ||
    params.nextAttemptCount < 1 ||
    params.nextAttemptCount >= params.maxAttempts
  ) {
    return null;
  }

  const scheduleIdx = Math.min(
    params.nextAttemptCount - 1,
    EMAIL_RETRY_BACKOFF_SECONDS.length - 1
  );
  const baseSeconds = EMAIL_RETRY_BACKOFF_SECONDS[scheduleIdx] ?? 900;
  const rng = Math.min(0.999999, Math.max(0, (params.randomFn ?? Math.random)()));
  const jitterSeconds = Math.floor(rng * (EMAIL_RETRY_MAX_JITTER_SECONDS + 1));
  const delaySeconds = Math.min(
    900 + EMAIL_RETRY_MAX_JITTER_SECONDS,
    baseSeconds + jitterSeconds
  );

  return new Date(params.now.getTime() + delaySeconds * 1000);
}

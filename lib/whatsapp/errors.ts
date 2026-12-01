export type WhatsAppConfigErrorCode =
  | "WHATSAPP_DISABLED"
  | "INVALID_WHATSAPP_CONFIG"
  | "SERVER_ONLY_VIOLATION";

export type WhatsAppPhoneErrorCode =
  | "INVALID_PHONE_NUMBER"
  | "INVALID_WA_ID"
  | "INVALID_SENDER_DISPLAY_NUMBER";

export type WhatsAppApiErrorCategory =
  | "INVALID_INPUT"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "RATE_LIMITED"
  | "TEMPORARY_SERVICE_FAILURE"
  | "AUTHENTICATION_ERROR"
  | "TEMPLATE_ERROR"
  | "RECIPIENT_ERROR"
  | "INVALID_API_RESPONSE"
  | "META_API_ERROR";

export const DEFAULT_WHATSAPP_MAX_ATTEMPTS = 3;
export const WHATSAPP_RETRY_BACKOFF_SECONDS = [60, 300, 900] as const;
export const WHATSAPP_RETRY_MAX_JITTER_SECONDS = 15;
export const WHATSAPP_RETRY_AFTER_CAP_SECONDS = 1800;

const MAX_SANITIZED_ERROR_LENGTH = 500;
const BEARER_TOKEN_REGEX = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const AUTH_HEADER_REGEX = /\bauthorization\s*[:=]\s*(?:(?:Bearer|Basic)\s+)?[^\s,;]+/gi;
const PHONE_NUMBER_CANDIDATE_REGEX = /\+?[1-9]\d{6,14}\b/g;

/**
 * Masks an E.164 phone number or Meta wa_id for safe logs and sanitized errors.
 * Keeps at most the leading '+' + 2 country digits and trailing 4 digits.
 */
export function maskPhoneForLogs(phoneOrWaId: string): string {
  const trimmed = phoneOrWaId.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 0) {
    return "[REDACTED_PHONE]";
  }
  if (digits.length <= 4) {
    return `${hasPlus ? "+" : ""}****`;
  }
  if (digits.length <= 7) {
    const visibleTail = digits.slice(-2);
    return `${hasPlus ? "+" : ""}${"*".repeat(digits.length - 2)}${visibleTail}`;
  }
  const prefix = digits.slice(0, 2);
  const tail = digits.slice(-4);
  const maskedLen = Math.max(2, digits.length - 6);
  return `${hasPlus ? "+" : ""}${prefix}${"*".repeat(maskedLen)}${tail}`;
}

/**
 * Scrubs access tokens, app secrets, Bearer authorization headers, and full phone
 * numbers before error strings leave the WhatsApp module or get persisted.
 */
export function sanitizeErrorText(
  raw: string,
  secretsToRedact: readonly (string | null | undefined)[] = []
): string {
  let sanitized = raw;

  for (const secret of secretsToRedact) {
    if (secret && secret.length >= 6) {
      sanitized = sanitized.split(secret).join("[REDACTED]");
    }
  }

  sanitized = sanitized
    .replace(BEARER_TOKEN_REGEX, "Bearer [REDACTED]")
    .replace(AUTH_HEADER_REGEX, "authorization: [REDACTED]")
    .replace(PHONE_NUMBER_CANDIDATE_REGEX, (match) => maskPhoneForLogs(match))
    .replace(/[\r\n\t]+/g, " ")
    .trim();

  if (sanitized.length > MAX_SANITIZED_ERROR_LENGTH) {
    return `${sanitized.slice(0, MAX_SANITIZED_ERROR_LENGTH - 3)}...`;
  }
  return sanitized;
}

export class WhatsAppConfigError extends Error {
  readonly code: WhatsAppConfigErrorCode;
  readonly missingOrInvalidFields: readonly string[];

  constructor(
    code: WhatsAppConfigErrorCode,
    message: string,
    missingOrInvalidFields: readonly string[] = []
  ) {
    super(sanitizeErrorText(message));
    this.name = "WhatsAppConfigError";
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

export class WhatsAppPhoneError extends Error {
  readonly code: WhatsAppPhoneErrorCode;

  constructor(code: WhatsAppPhoneErrorCode, message: string) {
    super(sanitizeErrorText(message));
    this.name = "WhatsAppPhoneError";
    this.code = code;
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
    };
  }
}

export interface WhatsAppApiErrorOptions {
  category: WhatsAppApiErrorCategory;
  message: string;
  httpStatus?: number | null;
  metaErrorCode?: number | null;
  metaErrorSubcode?: number | null;
  metaErrorType?: string | null;
  metaErrorTitle?: string | null;
  metaErrorMessage?: string | null;
  fbtraceId?: string | null;
  retryable: boolean;
  /**
   * True when the transport timed out or dropped before a definitive HTTP response,
   * meaning Meta may still have accepted the request. Future retry workers must
   * reconcile rather than blindly re-sending to avoid duplicate customer messages.
   */
  deliveryOutcomeUncertain?: boolean;
  retryAfterSeconds?: number | null;
  secretsToRedact?: readonly (string | null | undefined)[];
}

export class WhatsAppApiError extends Error {
  readonly code: WhatsAppApiErrorCategory;
  readonly category: WhatsAppApiErrorCategory;
  readonly httpStatus: number | null;
  readonly metaErrorCode: number | null;
  readonly metaErrorSubcode: number | null;
  readonly metaErrorType: string | null;
  readonly metaErrorTitle: string | null;
  readonly metaErrorMessage: string | null;
  readonly fbtraceId: string | null;
  readonly retryable: boolean;
  readonly deliveryOutcomeUncertain: boolean;
  readonly retryAfterSeconds: number | null;

  constructor(options: WhatsAppApiErrorOptions) {
    const secrets = options.secretsToRedact ?? [];
    super(sanitizeErrorText(options.message, secrets));
    this.name = "WhatsAppApiError";
    this.code = options.category;
    this.category = options.category;
    this.httpStatus = options.httpStatus ?? null;
    this.metaErrorCode = options.metaErrorCode ?? null;
    this.metaErrorSubcode = options.metaErrorSubcode ?? null;
    this.metaErrorType = options.metaErrorType
      ? sanitizeErrorText(options.metaErrorType, secrets)
      : null;
    this.metaErrorTitle = options.metaErrorTitle
      ? sanitizeErrorText(options.metaErrorTitle, secrets)
      : null;
    this.metaErrorMessage = options.metaErrorMessage
      ? sanitizeErrorText(options.metaErrorMessage, secrets)
      : null;
    this.fbtraceId = options.fbtraceId
      ? sanitizeErrorText(options.fbtraceId, secrets)
      : null;
    this.retryable = options.retryable;
    this.deliveryOutcomeUncertain = options.deliveryOutcomeUncertain ?? false;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      category: this.category,
      message: this.message,
      httpStatus: this.httpStatus,
      metaErrorCode: this.metaErrorCode,
      metaErrorSubcode: this.metaErrorSubcode,
      metaErrorType: this.metaErrorType,
      metaErrorTitle: this.metaErrorTitle,
      metaErrorMessage: this.metaErrorMessage,
      fbtraceId: this.fbtraceId,
      retryable: this.retryable,
      deliveryOutcomeUncertain: this.deliveryOutcomeUncertain,
      retryAfterSeconds: this.retryAfterSeconds,
    };
  }
}

export interface RawMetaErrorPayload {
  message?: unknown;
  type?: unknown;
  code?: unknown;
  error_subcode?: unknown;
  error_user_title?: unknown;
  error_user_msg?: unknown;
  fbtrace_id?: unknown;
}

const RATE_LIMIT_META_CODES = new Set([4, 17, 80007, 130429, 131056]);
const TEMPORARY_META_CODES = new Set([1, 2, 131000, 131016]);
const AUTH_META_CODES = new Set([10, 190, 200]);
const TEMPLATE_META_CODES = new Set([
  132000, 132001, 132005, 132007, 132012, 132015, 132016,
]);
const RECIPIENT_META_CODES = new Set([131009, 131026, 131030, 131047, 131051]);

function asOptionalFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseRetryAfterSeconds(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

/**
 * Maps Meta Graph API HTTP responses and error codes into sanitized,
 * non-secret WhatsAppApiError instances with deterministic retryability flags.
 */
export function classifyMetaApiError(params: {
  httpStatus: number;
  rawError?: RawMetaErrorPayload | null;
  hasStructuredMetaError?: boolean;
  retryAfterHeader?: string | null;
  secretsToRedact?: readonly (string | null | undefined)[];
}): WhatsAppApiError {
  const err = params.rawError ?? {};
  const metaErrorCode = asOptionalFiniteNumber(err.code);
  const metaErrorSubcode = asOptionalFiniteNumber(err.error_subcode);
  const metaErrorType = asOptionalString(err.type);
  const metaErrorTitle = asOptionalString(err.error_user_title);
  const metaErrorMessage =
    asOptionalString(err.error_user_msg) ?? asOptionalString(err.message);
  const fbtraceId = asOptionalString(err.fbtrace_id);
  const retryAfterSeconds = parseRetryAfterSeconds(params.retryAfterHeader ?? null);

  let category: WhatsAppApiErrorCategory = "META_API_ERROR";
  let retryable = false;
  let deliveryOutcomeUncertain = false;

  const isNonJsonGatewayError =
    params.hasStructuredMetaError === false &&
    (params.httpStatus === 502 ||
      params.httpStatus === 503 ||
      params.httpStatus === 504);

  if (isNonJsonGatewayError) {
    category = "TEMPORARY_SERVICE_FAILURE";
    retryable = false;
    deliveryOutcomeUncertain = true;
  } else if (
    params.httpStatus === 429 ||
    (metaErrorCode !== null && RATE_LIMIT_META_CODES.has(metaErrorCode))
  ) {
    category = "RATE_LIMITED";
    retryable = true;
  } else if (
    params.httpStatus >= 500 ||
    (metaErrorCode !== null && TEMPORARY_META_CODES.has(metaErrorCode))
  ) {
    category = "TEMPORARY_SERVICE_FAILURE";
    retryable = true;
  } else if (
    params.httpStatus === 401 ||
    params.httpStatus === 403 ||
    (metaErrorCode !== null && AUTH_META_CODES.has(metaErrorCode))
  ) {
    category = "AUTHENTICATION_ERROR";
    retryable = false;
  } else if (
    metaErrorCode !== null &&
    TEMPLATE_META_CODES.has(metaErrorCode)
  ) {
    category = "TEMPLATE_ERROR";
    retryable = false;
  } else if (
    metaErrorCode !== null &&
    RECIPIENT_META_CODES.has(metaErrorCode)
  ) {
    category = "RECIPIENT_ERROR";
    retryable = false;
  }

  const summary = isNonJsonGatewayError
    ? `Meta WhatsApp API gateway error (${category}, HTTP ${params.httpStatus}) without structured JSON body; delivery outcome is uncertain.`
    : metaErrorMessage
      ? `Meta WhatsApp API error (${category}, HTTP ${params.httpStatus}${metaErrorCode !== null ? `, code ${metaErrorCode}` : ""}): ${metaErrorMessage}`
      : `Meta WhatsApp API request failed (${category}, HTTP ${params.httpStatus}).`;

  return new WhatsAppApiError({
    category,
    message: summary,
    httpStatus: params.httpStatus,
    metaErrorCode,
    metaErrorSubcode,
    metaErrorType,
    metaErrorTitle,
    metaErrorMessage,
    fbtraceId,
    retryable,
    deliveryOutcomeUncertain,
    retryAfterSeconds,
    secretsToRedact: params.secretsToRedact,
  });
}

/**
 * Computes the next retry timestamp strictly for definitively rejected temporary
 * failures. Returns null for uncertain deliveries, permanent errors, STOP acks,
 * and exhausted attempt counts.
 */
export function computeNextWhatsAppRetryAt(params: {
  retryable: boolean;
  deliveryOutcomeUncertain: boolean;
  nextRetryCount: number;
  maxAttempts: number;
  retryAfterSeconds?: number | null;
  now: Date;
  randomFn?: () => number;
  isStopAck?: boolean;
}): Date | null {
  if (
    params.isStopAck ||
    !params.retryable ||
    params.deliveryOutcomeUncertain ||
    params.nextRetryCount < 1 ||
    params.nextRetryCount >= params.maxAttempts
  ) {
    return null;
  }

  const scheduleIdx = Math.min(
    params.nextRetryCount - 1,
    WHATSAPP_RETRY_BACKOFF_SECONDS.length - 1
  );
  const baseSeconds = WHATSAPP_RETRY_BACKOFF_SECONDS[scheduleIdx] ?? 900;
  const rng = Math.min(0.999999, Math.max(0, (params.randomFn ?? Math.random)()));
  const jitterSeconds = Math.floor(rng * (WHATSAPP_RETRY_MAX_JITTER_SECONDS + 1));
  let delaySeconds = Math.min(900 + WHATSAPP_RETRY_MAX_JITTER_SECONDS, baseSeconds + jitterSeconds);

  if (
    typeof params.retryAfterSeconds === "number" &&
    Number.isFinite(params.retryAfterSeconds) &&
    params.retryAfterSeconds >= 0
  ) {
    const boundedRetryAfter = Math.min(
      WHATSAPP_RETRY_AFTER_CAP_SECONDS,
      Math.trunc(params.retryAfterSeconds)
    );
    delaySeconds = Math.max(delaySeconds, boundedRetryAfter);
  }

  return new Date(params.now.getTime() + delaySeconds * 1000);
}

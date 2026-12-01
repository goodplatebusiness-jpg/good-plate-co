export {
  DEFAULT_EMAIL_SMTP_TIMEOUT_MS,
  MAX_EMAIL_SMTP_TIMEOUT_MS,
  MIN_EMAIL_SMTP_TIMEOUT_MS,
  assertEmailServerOnly,
  collectEmailSecretsForRedaction,
  loadBusinessEmailConfig,
  type BusinessEmailConfig,
  type DisabledBusinessEmailConfig,
  type EnabledBusinessEmailConfig,
} from "./config.ts";

export {
  DEFAULT_MAX_EMAIL_ATTEMPTS,
  EMAIL_RETRY_BACKOFF_SECONDS,
  EMAIL_RETRY_MAX_JITTER_SECONDS,
  EmailConfigError,
  EmailSendError,
  classifyEmailSendError,
  computeNextEmailRetryAt,
  type EmailConfigErrorCode,
  type EmailSendErrorCategory,
  type EmailSendErrorOptions,
} from "./errors.ts";

export {
  buildBusinessLeadNotificationEmail,
  escapeHtml,
  type BuiltBusinessLeadEmailContent,
  type BusinessLeadEmailAllergyRecord,
  type BusinessLeadEmailRequirementRecord,
} from "./templates.ts";

export {
  createNodemailerTransport,
  type BusinessEmailMessage,
  type BusinessEmailSendResult,
  type BusinessEmailTransport,
} from "./transport.ts";

export {
  BUSINESS_LEAD_EMAIL_CHANNEL,
  BUSINESS_LEAD_EMAIL_RECIPIENT_TYPE,
  BUSINESS_LEAD_EMAIL_TYPE,
  DEFAULT_EMAIL_RECOVERY_BATCH_SIZE,
  DEFAULT_STALE_EMAIL_IN_FLIGHT_MS,
  DEFAULT_STALE_EMAIL_UNSTARTED_PENDING_MS,
  MAX_EMAIL_RECOVERY_BATCH_SIZE,
  buildBusinessLeadEmailNotificationId,
  dispatchBusinessLeadEmailForRequirement,
  runBusinessEmailRecoveryCycle,
  type BusinessEmailDispatchResult,
  type BusinessEmailRecoveryReport,
  type BusinessLeadEmailPayload,
} from "./business-lead-notification.ts";

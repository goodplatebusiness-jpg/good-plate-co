export {
  DEFAULT_WHATSAPP_MAX_ATTEMPTS,
  WHATSAPP_RETRY_AFTER_CAP_SECONDS,
  WHATSAPP_RETRY_BACKOFF_SECONDS,
  WHATSAPP_RETRY_MAX_JITTER_SECONDS,
  WhatsAppApiError,
  WhatsAppConfigError,
  WhatsAppPhoneError,
  classifyMetaApiError,
  computeNextWhatsAppRetryAt,
  maskPhoneForLogs,
  parseRetryAfterSeconds,
  sanitizeErrorText,
  type RawMetaErrorPayload,
  type WhatsAppApiErrorCategory,
  type WhatsAppApiErrorOptions,
  type WhatsAppConfigErrorCode,
  type WhatsAppPhoneErrorCode,
} from "./errors.ts";

export {
  e164ToWaId,
  normalizeRecipientPhoneForWhatsApp,
  validateSenderDisplayNumber,
  validateWhatsAppId,
  waIdToE164,
  type NormalizedWhatsAppPhone,
} from "./phone.ts";

export {
  DEFAULT_WHATSAPP_API_TIMEOUT_MS,
  MAX_WHATSAPP_API_TIMEOUT_MS,
  MIN_WHATSAPP_API_TIMEOUT_MS,
  assertServerOnly,
  loadWhatsAppOutboundConfig,
  loadWhatsAppWebhookConfig,
  type EnvRecord,
  type WhatsAppDisabledOutboundConfig,
  type WhatsAppDisabledWebhookConfig,
  type WhatsAppEnabledOutboundConfig,
  type WhatsAppEnabledWebhookConfig,
  type WhatsAppOutboundConfig,
  type WhatsAppWebhookConfig,
} from "./config.ts";

export {
  DEFAULT_WHATSAPP_MESSAGE_CONFIG,
  MAX_INTERACTIVE_BODY_LENGTH,
  MAX_INTERACTIVE_BUTTON_TITLE_LENGTH,
  MAX_TEMPLATE_BUTTON_TITLE_LENGTH,
  MAX_TEXT_MESSAGE_BODY_LENGTH,
  WHATSAPP_BUTTON_PAYLOADS,
  loadWhatsAppMessageConfig,
  renderWhatsAppMessageTemplate,
  type WhatsAppMessageConfig,
} from "./message-config.ts";

export {
  createWhatsAppCloudApiClient,
  type InteractiveReplyButtonInput,
  type SendInteractiveButtonsMessageInput,
  type SendTemplateMessageInput,
  type SendTextMessageInput,
  type WhatsAppClientOptions,
  type WhatsAppCloudApiClient,
  type WhatsAppSendResult,
} from "./client.ts";

export {
  MAX_INBOUND_MESSAGE_BODY_LENGTH,
  MAX_PREFERRED_CONTACT_TIME_LENGTH,
  MAX_WHATSAPP_WEBHOOK_BODY_BYTES,
  SUPPORTED_STOP_KEYWORDS,
  computeMetaWebhookSignature,
  isExactOptOutKeyword,
  normalizePreferredTimeText,
  parseMetaWebhookPayload,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
  type ParsedInboundMessageSubEvent,
  type ParsedInboundMessageType,
  type ParsedMessageStatusSubEvent,
  type ParsedUnknownWebhookSubEvent,
  type ParsedWhatsAppWebhookSubEvent,
} from "./webhook-security.ts";

import {
  assertServerOnly,
  type WhatsAppEnabledOutboundConfig,
  type WhatsAppOutboundConfig,
} from "./config.ts";
import {
  WhatsAppApiError,
  WhatsAppConfigError,
  classifyMetaApiError,
  type RawMetaErrorPayload,
} from "./errors.ts";
import {
  MAX_INTERACTIVE_BODY_LENGTH,
  MAX_INTERACTIVE_BUTTON_TITLE_LENGTH,
  MAX_TEXT_MESSAGE_BODY_LENGTH,
} from "./message-config.ts";
import { validateWhatsAppId } from "./phone.ts";

const META_GRAPH_API_BASE_URL = "https://graph.facebook.com";
const META_TEMPLATE_NAME_REGEX = /^[a-z0-9_]{1,512}$/;
const META_TEMPLATE_LANG_REGEX = /^[a-z]{2}(_[A-Z]{2})?$/;
const MAX_INTERACTIVE_HEADER_LENGTH = 60;
const MAX_INTERACTIVE_FOOTER_LENGTH = 60;
const MAX_INTERACTIVE_BUTTONS = 3;
const MAX_BUTTON_ID_LENGTH = 256;

export interface SendTemplateMessageInput {
  toWaId: string;
  templateName?: string;
  templateLanguage?: string;
  bodyParameters?: readonly string[];
  buttonPayloads?: ReadonlyArray<{
    index: number;
    payload: string;
  }>;
}

export interface SendTextMessageInput {
  toWaId: string;
  body: string;
  previewUrl?: boolean;
}

export interface InteractiveReplyButtonInput {
  id: string;
  title: string;
}

export interface SendInteractiveButtonsMessageInput {
  toWaId: string;
  bodyText: string;
  buttons: readonly InteractiveReplyButtonInput[];
  headerText?: string;
  footerText?: string;
}

export interface WhatsAppSendResult {
  metaMessageId: string;
  recipientWaId: string;
  senderPhoneNumberId: string;
  apiVersion: string;
  httpStatus: number;
}

export interface WhatsAppCloudApiClient {
  sendTemplateMessage(
    input: SendTemplateMessageInput
  ): Promise<WhatsAppSendResult>;
  sendTextMessage(input: SendTextMessageInput): Promise<WhatsAppSendResult>;
  sendInteractiveButtonsMessage(
    input: SendInteractiveButtonsMessageInput
  ): Promise<WhatsAppSendResult>;
}

export interface WhatsAppClientOptions {
  fetchImpl?: typeof fetch;
}

function assertValidRecipientWaId(rawWaId: string): string {
  const check = validateWhatsAppId(rawWaId);
  if (!check.ok) {
    throw new WhatsAppApiError({
      category: "INVALID_INPUT",
      message: check.error,
      retryable: false,
      deliveryOutcomeUncertain: false,
    });
  }
  return check.waId;
}

function validateTemplateBodyParameters(
  params: readonly string[] | undefined
): string[] {
  if (!params || params.length === 0) {
    return [];
  }

  return params.map((raw, idx) => {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      throw new WhatsAppApiError({
        category: "INVALID_INPUT",
        message: `Template body parameter at index ${idx} must not be empty.`,
        retryable: false,
        deliveryOutcomeUncertain: false,
      });
    }
    if (/[\r\n\t]/.test(trimmed) || / {5,}/.test(trimmed)) {
      throw new WhatsAppApiError({
        category: "INVALID_INPUT",
        message: `Template body parameter at index ${idx} contains disallowed newlines, tabs, or >4 consecutive spaces.`,
        retryable: false,
        deliveryOutcomeUncertain: false,
      });
    }
    return trimmed;
  });
}

function buildTemplateComponents(
  bodyParams: readonly string[],
  buttonPayloads: SendTemplateMessageInput["buttonPayloads"]
): Array<Record<string, unknown>> | undefined {
  const components: Array<Record<string, unknown>> = [];

  if (bodyParams.length > 0) {
    components.push({
      type: "body",
      parameters: bodyParams.map((text) => ({
        type: "text",
        text,
      })),
    });
  }

  if (buttonPayloads && buttonPayloads.length > 0) {
    const seenIndexes = new Set<number>();
    for (const btn of buttonPayloads) {
      if (!Number.isInteger(btn.index) || btn.index < 0 || btn.index > 9) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: "Template quick-reply button index must be an integer between 0 and 9.",
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }
      if (seenIndexes.has(btn.index)) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: `Duplicate template button index ${btn.index}.`,
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }
      seenIndexes.add(btn.index);

      const trimmedPayload = btn.payload.trim();
      if (trimmedPayload.length === 0 || trimmedPayload.length > 256) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: `Template button payload at index ${btn.index} must be 1-256 characters.`,
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }

      components.push({
        type: "button",
        sub_type: "quick_reply",
        index: String(btn.index),
        parameters: [
          {
            type: "payload",
            payload: trimmedPayload,
          },
        ],
      });
    }
  }

  return components.length > 0 ? components : undefined;
}

function isAbortError(err: unknown): boolean {
  return (
    err !== null &&
    typeof err === "object" &&
    "name" in err &&
    (err as { name: string }).name === "AbortError"
  );
}

/**
 * Pure server-side Meta WhatsApp Business Cloud API client.
 *
 * Executes a single HTTP request per call with strict timeout enforcement and
 * zero automatic retries. When a request times out (`TIMEOUT`), delivery outcome
 * is uncertain (`deliveryOutcomeUncertain: true`) and must NOT be blindly retried
 * without reconciliation in later phases.
 */
export function createWhatsAppCloudApiClient(
  config: WhatsAppOutboundConfig,
  options: WhatsAppClientOptions = {}
): WhatsAppCloudApiClient {
  assertServerOnly();

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  function requireEnabledConfig(): WhatsAppEnabledOutboundConfig {
    if (!config.enabled) {
      throw new WhatsAppConfigError(
        "WHATSAPP_DISABLED",
        "WhatsApp messaging is currently disabled (WHATSAPP_ENABLED is not true)."
      );
    }
    return config;
  }

  async function postMessagesEndpoint(
    enabledConfig: WhatsAppEnabledOutboundConfig,
    recipientWaId: string,
    payload: Record<string, unknown>
  ): Promise<WhatsAppSendResult> {
    if (typeof fetchImpl !== "function") {
      throw new WhatsAppApiError({
        category: "NETWORK_ERROR",
        message: "No fetch implementation available for WhatsApp Cloud API requests.",
        retryable: false,
        deliveryOutcomeUncertain: false,
      });
    }

    const url = `${META_GRAPH_API_BASE_URL}/${enabledConfig.apiVersion}/${enabledConfig.phoneNumberId}/messages`;
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      enabledConfig.timeoutMs
    );

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${enabledConfig.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (err) {
      if (isAbortError(err)) {
        throw new WhatsAppApiError({
          category: "TIMEOUT",
          message: `Meta WhatsApp API request timed out after ${enabledConfig.timeoutMs}ms; message acceptance by Meta is uncertain.`,
          retryable: false,
          deliveryOutcomeUncertain: true,
          secretsToRedact: [enabledConfig.accessToken],
        });
      }

      const reason = err instanceof Error ? err.message : String(err);
      throw new WhatsAppApiError({
        category: "NETWORK_ERROR",
        message: `Meta WhatsApp API network failure before response: ${reason}`,
        retryable: false,
        deliveryOutcomeUncertain: true,
        secretsToRedact: [enabledConfig.accessToken],
      });
    } finally {
      clearTimeout(timeoutId);
    }

    const rawText = await response.text();
    let parsedBody: Record<string, unknown> | null = null;
    if (rawText.trim().length > 0) {
      try {
        const candidate: unknown = JSON.parse(rawText);
        if (
          candidate !== null &&
          typeof candidate === "object" &&
          !Array.isArray(candidate)
        ) {
          parsedBody = candidate as Record<string, unknown>;
        }
      } catch {
        parsedBody = null;
      }
    }

    if (!response.ok) {
      const hasStructuredMetaError = Boolean(
        parsedBody &&
          parsedBody.error &&
          typeof parsedBody.error === "object" &&
          !Array.isArray(parsedBody.error)
      );
      const rawMetaError =
        hasStructuredMetaError && parsedBody
          ? (parsedBody.error as RawMetaErrorPayload)
          : { message: rawText || `HTTP ${response.status}` };

      throw classifyMetaApiError({
        httpStatus: response.status,
        rawError: rawMetaError,
        hasStructuredMetaError,
        retryAfterHeader: response.headers.get("retry-after"),
        secretsToRedact: [enabledConfig.accessToken],
      });
    }

    const messages = parsedBody?.messages;
    const firstMessage =
      Array.isArray(messages) && messages.length > 0 ? messages[0] : null;
    const metaMessageId =
      firstMessage &&
      typeof firstMessage === "object" &&
      "id" in firstMessage &&
      typeof (firstMessage as { id: unknown }).id === "string"
        ? (firstMessage as { id: string }).id.trim()
        : "";

    if (metaMessageId.length === 0) {
      throw new WhatsAppApiError({
        category: "INVALID_API_RESPONSE",
        message:
          "Meta WhatsApp API returned 2xx success without a valid messages[0].id identifier.",
        httpStatus: response.status,
        retryable: false,
        deliveryOutcomeUncertain: true,
        secretsToRedact: [enabledConfig.accessToken],
      });
    }

    return {
      metaMessageId,
      recipientWaId,
      senderPhoneNumberId: enabledConfig.phoneNumberId,
      apiVersion: enabledConfig.apiVersion,
      httpStatus: response.status,
    };
  }

  return {
    async sendTemplateMessage(
      input: SendTemplateMessageInput
    ): Promise<WhatsAppSendResult> {
      const enabledConfig = requireEnabledConfig();
      const recipientWaId = assertValidRecipientWaId(input.toWaId);

      const templateName = (
        input.templateName ?? enabledConfig.welcomeTemplateName
      ).trim();
      if (!META_TEMPLATE_NAME_REGEX.test(templateName)) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: "Template name must contain lowercase letters, digits, or underscores.",
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }

      const templateLanguage = (
        input.templateLanguage ?? enabledConfig.welcomeTemplateLang
      ).trim();
      if (!META_TEMPLATE_LANG_REGEX.test(templateLanguage)) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: "Template language must match Meta locale format (e.g. en or en_US).",
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }

      const bodyParams = validateTemplateBodyParameters(input.bodyParameters);
      const components = buildTemplateComponents(
        bodyParams,
        input.buttonPayloads
      );

      const payload: Record<string, unknown> = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipientWaId,
        type: "template",
        template: {
          name: templateName,
          language: { code: templateLanguage },
          ...(components ? { components } : {}),
        },
      };

      return postMessagesEndpoint(enabledConfig, recipientWaId, payload);
    },

    async sendTextMessage(
      input: SendTextMessageInput
    ): Promise<WhatsAppSendResult> {
      const enabledConfig = requireEnabledConfig();
      const recipientWaId = assertValidRecipientWaId(input.toWaId);
      const trimmedBody = input.body.trim();

      if (
        trimmedBody.length === 0 ||
        trimmedBody.length > MAX_TEXT_MESSAGE_BODY_LENGTH
      ) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: `Text message body must be between 1 and ${MAX_TEXT_MESSAGE_BODY_LENGTH} characters.`,
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }

      const payload: Record<string, unknown> = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipientWaId,
        type: "text",
        text: {
          body: trimmedBody,
          preview_url: input.previewUrl === true,
        },
      };

      return postMessagesEndpoint(enabledConfig, recipientWaId, payload);
    },

    async sendInteractiveButtonsMessage(
      input: SendInteractiveButtonsMessageInput
    ): Promise<WhatsAppSendResult> {
      const enabledConfig = requireEnabledConfig();
      const recipientWaId = assertValidRecipientWaId(input.toWaId);
      const trimmedBody = input.bodyText.trim();

      if (
        trimmedBody.length === 0 ||
        trimmedBody.length > MAX_INTERACTIVE_BODY_LENGTH
      ) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: `Interactive message bodyText must be between 1 and ${MAX_INTERACTIVE_BODY_LENGTH} characters.`,
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }

      if (
        !Array.isArray(input.buttons) ||
        input.buttons.length === 0 ||
        input.buttons.length > MAX_INTERACTIVE_BUTTONS
      ) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: `Interactive button messages must include 1 to ${MAX_INTERACTIVE_BUTTONS} buttons.`,
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }

      const seenIds = new Set<string>();
      const normalizedButtons = input.buttons.map((btn, idx) => {
        const id = btn.id.trim();
        const title = btn.title.trim();

        if (id.length === 0 || id.length > MAX_BUTTON_ID_LENGTH) {
          throw new WhatsAppApiError({
            category: "INVALID_INPUT",
            message: `Interactive button[${idx}].id must be 1 to ${MAX_BUTTON_ID_LENGTH} characters.`,
            retryable: false,
            deliveryOutcomeUncertain: false,
          });
        }
        if (seenIds.has(id)) {
          throw new WhatsAppApiError({
            category: "INVALID_INPUT",
            message: `Duplicate interactive button id "${id}".`,
            retryable: false,
            deliveryOutcomeUncertain: false,
          });
        }
        seenIds.add(id);

        if (
          title.length === 0 ||
          title.length > MAX_INTERACTIVE_BUTTON_TITLE_LENGTH
        ) {
          throw new WhatsAppApiError({
            category: "INVALID_INPUT",
            message: `Interactive button[${idx}].title must be 1 to ${MAX_INTERACTIVE_BUTTON_TITLE_LENGTH} characters.`,
            retryable: false,
            deliveryOutcomeUncertain: false,
          });
        }

        return {
          type: "reply",
          reply: { id, title },
        };
      });

      const headerText = input.headerText?.trim();
      if (
        headerText !== undefined &&
        headerText.length > MAX_INTERACTIVE_HEADER_LENGTH
      ) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: `Interactive headerText must not exceed ${MAX_INTERACTIVE_HEADER_LENGTH} characters.`,
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }

      const footerText = input.footerText?.trim();
      if (
        footerText !== undefined &&
        footerText.length > MAX_INTERACTIVE_FOOTER_LENGTH
      ) {
        throw new WhatsAppApiError({
          category: "INVALID_INPUT",
          message: `Interactive footerText must not exceed ${MAX_INTERACTIVE_FOOTER_LENGTH} characters.`,
          retryable: false,
          deliveryOutcomeUncertain: false,
        });
      }

      const interactive: Record<string, unknown> = {
        type: "button",
        body: { text: trimmedBody },
        action: { buttons: normalizedButtons },
      };

      if (headerText && headerText.length > 0) {
        interactive.header = { type: "text", text: headerText };
      }
      if (footerText && footerText.length > 0) {
        interactive.footer = { text: footerText };
      }

      const payload: Record<string, unknown> = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipientWaId,
        type: "interactive",
        interactive,
      };

      return postMessagesEndpoint(enabledConfig, recipientWaId, payload);
    },
  };
}

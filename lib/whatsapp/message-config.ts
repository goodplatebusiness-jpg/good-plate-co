import type { EnvRecord } from "./config.ts";
import { WhatsAppConfigError } from "./errors.ts";

export const WHATSAPP_BUTTON_PAYLOADS = {
  PREF_TIME_YES: "MAUSHUU_PREF_TIME_YES",
  PREF_TIME_NO: "MAUSHUU_PREF_TIME_NO",
} as const;

export const MAX_INTERACTIVE_BUTTON_TITLE_LENGTH = 20;
export const MAX_TEMPLATE_BUTTON_TITLE_LENGTH = 25;
export const MAX_INTERACTIVE_BODY_LENGTH = 1024;
export const MAX_TEXT_MESSAGE_BODY_LENGTH = 4096;

const ALLOWED_PLACEHOLDERS = new Set(["firstName"]);
const PLACEHOLDER_TOKEN_REGEX = /\{\{([^}]+)\}\}/g;

export interface WhatsAppMessageConfig {
  welcomePreview: string;
  timeChoicePrompt: string;
  yesButtonLabel: string;
  noButtonLabel: string;
  preferredTimeFollowUpPrompt: string;
  thankYouWithTime: string;
  thankYouAnytime: string;
  manualHandoffAck: string;
  optOutAck: string;
  /**
   * Architectural invariant: sending optOutAck is terminal and must never trigger
   * another welcome, follow-up, or marketing sequence.
   */
  readonly optOutAckIsTerminal: true;
}

export const DEFAULT_WHATSAPP_MESSAGE_CONFIG: WhatsAppMessageConfig = {
  welcomePreview:
    "Hi {{firstName}}, thank you for visiting Maushuu! Would you prefer a specific time for our team to contact you?",
  timeChoicePrompt:
    "Would you prefer a specific time for our team to contact you?",
  yesButtonLabel: "Yes, set a time",
  noButtonLabel: "No, anytime is fine",
  preferredTimeFollowUpPrompt:
    "Thank you! Please reply with your preferred date and time for the Maushuu team to call you.",
  thankYouWithTime:
    "Thank you! We have noted your preferred contact time. The Maushuu team will reach out to you soon.",
  thankYouAnytime:
    "Thank you! We have noted that any time works for you. The Maushuu team will reach out to you soon.",
  manualHandoffAck:
    "Thank you for your message. Our Maushuu team has received it and will follow up with you personally.",
  optOutAck:
    "You have been unsubscribed from Maushuu WhatsApp messages. You will not receive further automated messages.",
  optOutAckIsTerminal: true,
};

function readMessageOverride(
  env: EnvRecord,
  envKey: string,
  defaultValue: string,
  maxLength: number,
  invalidFields: string[],
  allowPlaceholders: boolean
): string {
  const raw = env[envKey];
  const candidate =
    typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : defaultValue;

  if (candidate.length === 0 || candidate.length > maxLength) {
    invalidFields.push(
      `${envKey} (must be between 1 and ${maxLength} characters)`
    );
    return defaultValue;
  }

  for (const match of candidate.matchAll(PLACEHOLDER_TOKEN_REGEX)) {
    const tokenName = (match[1] ?? "").trim();
    if (!allowPlaceholders || !ALLOWED_PLACEHOLDERS.has(tokenName)) {
      invalidFields.push(
        `${envKey} (contains unsupported placeholder "{{${tokenName}}}")`
      );
      break;
    }
  }

  return candidate;
}

/**
 * Loads environment-variable-based message copy overrides and enforces Meta
 * character-length and placeholder constraints.
 *
 * Note: Changing local config text does NOT alter an already approved Meta template;
 * welcome template wording changes require approving a template in Meta WhatsApp Manager
 * and updating WHATSAPP_WELCOME_TEMPLATE_NAME / WHATSAPP_WELCOME_TEMPLATE_LANG.
 */
export function loadWhatsAppMessageConfig(
  env: EnvRecord = process.env
): WhatsAppMessageConfig {
  const invalidFields: string[] = [];

  const welcomePreview = readMessageOverride(
    env,
    "WHATSAPP_MSG_WELCOME_PREVIEW",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.welcomePreview,
    MAX_TEXT_MESSAGE_BODY_LENGTH,
    invalidFields,
    true
  );

  const timeChoicePrompt = readMessageOverride(
    env,
    "WHATSAPP_MSG_TIME_CHOICE_PROMPT",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.timeChoicePrompt,
    MAX_INTERACTIVE_BODY_LENGTH,
    invalidFields,
    false
  );

  const yesButtonLabel = readMessageOverride(
    env,
    "WHATSAPP_BTN_YES_LABEL",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.yesButtonLabel,
    MAX_INTERACTIVE_BUTTON_TITLE_LENGTH,
    invalidFields,
    false
  );

  const noButtonLabel = readMessageOverride(
    env,
    "WHATSAPP_BTN_NO_LABEL",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.noButtonLabel,
    MAX_INTERACTIVE_BUTTON_TITLE_LENGTH,
    invalidFields,
    false
  );

  const preferredTimeFollowUpPrompt = readMessageOverride(
    env,
    "WHATSAPP_MSG_PREFERRED_TIME_PROMPT",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.preferredTimeFollowUpPrompt,
    MAX_TEXT_MESSAGE_BODY_LENGTH,
    invalidFields,
    true
  );

  const thankYouWithTime = readMessageOverride(
    env,
    "WHATSAPP_MSG_THANK_YOU_WITH_TIME",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouWithTime,
    MAX_TEXT_MESSAGE_BODY_LENGTH,
    invalidFields,
    true
  );

  const thankYouAnytime = readMessageOverride(
    env,
    "WHATSAPP_MSG_THANK_YOU_ANYTIME",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouAnytime,
    MAX_TEXT_MESSAGE_BODY_LENGTH,
    invalidFields,
    true
  );

  const manualHandoffAck = readMessageOverride(
    env,
    "WHATSAPP_MSG_MANUAL_HANDOFF_ACK",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.manualHandoffAck,
    MAX_TEXT_MESSAGE_BODY_LENGTH,
    invalidFields,
    true
  );

  const optOutAck = readMessageOverride(
    env,
    "WHATSAPP_MSG_OPT_OUT_ACK",
    DEFAULT_WHATSAPP_MESSAGE_CONFIG.optOutAck,
    MAX_TEXT_MESSAGE_BODY_LENGTH,
    invalidFields,
    false
  );

  if (invalidFields.length > 0) {
    throw new WhatsAppConfigError(
      "INVALID_WHATSAPP_CONFIG",
      `Invalid WhatsApp message configuration: ${invalidFields.join("; ")}.`,
      invalidFields
    );
  }

  return {
    welcomePreview,
    timeChoicePrompt,
    yesButtonLabel,
    noButtonLabel,
    preferredTimeFollowUpPrompt,
    thankYouWithTime,
    thankYouAnytime,
    manualHandoffAck,
    optOutAck,
    optOutAckIsTerminal: true,
  };
}

/**
 * Safely renders supported placeholders (currently `{{firstName}}`) in configured copy.
 */
export function renderWhatsAppMessageTemplate(
  template: string,
  vars: { firstName?: string | null } = {}
): string {
  const safeFirstName =
    typeof vars.firstName === "string" && vars.firstName.trim().length > 0
      ? vars.firstName.trim()
      : "there";

  return template
    .replace(/\{\{\s*firstName\s*\}\}/g, safeFirstName)
    .trim();
}

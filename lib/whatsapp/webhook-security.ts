import crypto from "node:crypto";
import { maskPhoneForLogs, sanitizeErrorText } from "./errors.ts";

export const MAX_WHATSAPP_WEBHOOK_BODY_BYTES = 256 * 1024;
export const MAX_PREFERRED_CONTACT_TIME_LENGTH = 1000;
export const MAX_INBOUND_MESSAGE_BODY_LENGTH = 4096;
export const PREFERRED_TIME_TOO_LONG_PROMPT =
  "Your message is a bit too long. Please reply with a shorter preferred time for the Maushuu team to call you (up to 1000 characters).";

export const SUPPORTED_STOP_KEYWORDS = new Set<string>([
  "stop",
  "stopall",
  "unsubscribe",
  "cancel",
  "end",
  "quit",
  "opt out",
  "opt-out",
  "optout",
]);

const SIGNATURE_HEADER_REGEX = /^sha256=([0-9a-f]{64})$/i;
const CHALLENGE_REGEX = /^[\x21-\x7E]{1,256}$/;
const MEDIA_META_TYPES = new Set([
  "image",
  "video",
  "audio",
  "document",
  "sticker",
]);

export type ParsedInboundMessageType =
  | "TEXT"
  | "BUTTON_REPLY"
  | "INTERACTIVE_REPLY"
  | "MEDIA"
  | "UNSUPPORTED";

export interface ParsedInboundMessageSubEvent {
  kind: "INBOUND_MESSAGE";
  dedupeKey: string;
  phoneNumberId: string | null;
  waId: string | null;
  metaMessageId: string | null;
  replyToMetaMessageId: string | null;
  metaTimestamp: Date | null;
  rawMetaType: string;
  messageType: ParsedInboundMessageType;
  interactiveReplyId: string | null;
  interactiveReplyTitle: string | null;
  buttonPayload: string | null;
  bodyText: string | null;
  summaryPayload: Record<string, unknown>;
}

export interface ParsedMessageStatusSubEvent {
  kind: "MESSAGE_STATUS";
  dedupeKey: string;
  phoneNumberId: string | null;
  metaMessageId: string | null;
  recipientWaId: string | null;
  rawStatus: string;
  metaTimestamp: Date | null;
  metaErrorCode: number | null;
  metaErrorTitle: string | null;
  metaErrorMessage: string | null;
  summaryPayload: Record<string, unknown>;
}

export interface ParsedUnknownWebhookSubEvent {
  kind: "UNKNOWN";
  dedupeKey: string;
  phoneNumberId: string | null;
  metaMessageId: null;
  waId: null;
  summaryPayload: Record<string, unknown>;
}

export type ParsedWhatsAppWebhookSubEvent =
  | ParsedInboundMessageSubEvent
  | ParsedMessageStatusSubEvent
  | ParsedUnknownWebhookSubEvent;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asTrimmedString(value: unknown, maxLen?: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (maxLen !== undefined && trimmed.length > maxLen) {
    return trimmed.slice(0, maxLen);
  }
  return trimmed;
}

function asBoundedRawString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  if (value.length === 0) return null;
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function parseMetaTimestamp(value: unknown): {
  raw: string | null;
  date: Date | null;
} {
  let raw: string | null = null;
  if (typeof value === "string") {
    raw = asTrimmedString(value, 32);
  } else if (typeof value === "number" && Number.isFinite(value)) {
    raw = String(Math.trunc(value));
  }

  if (!raw || !/^\d{9,13}$/.test(raw)) {
    return { raw, date: null };
  }

  const numeric = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(numeric) || numeric <= 0) {
    return { raw, date: null };
  }

  const ms = raw.length >= 13 ? numeric : numeric * 1000;
  const parsed = new Date(ms);
  return Number.isNaN(parsed.getTime())
    ? { raw, date: null }
    : { raw, date: parsed };
}

/**
 * Verifies Meta's GET webhook verification challenge using constant-time SHA-256
 * comparison against WHATSAPP_WEBHOOK_VERIFY_TOKEN.
 */
export function verifyMetaWebhookChallenge(params: {
  searchParams: URLSearchParams;
  verifyToken: string;
}):
  | { ok: true; challenge: string }
  | { ok: false; status: 400 | 403; code: string; message: string } {
  const mode = asTrimmedString(params.searchParams.get("hub.mode"), 64);
  const providedToken = params.searchParams.get("hub.verify_token");
  const challenge = params.searchParams.get("hub.challenge");

  if (
    mode !== "subscribe" ||
    typeof providedToken !== "string" ||
    providedToken.trim().length === 0 ||
    typeof challenge !== "string" ||
    !CHALLENGE_REGEX.test(challenge)
  ) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_WEBHOOK_CHALLENGE",
      message: "Invalid WhatsApp webhook verification parameters.",
    };
  }

  const providedHash = crypto
    .createHash("sha256")
    .update(providedToken.trim(), "utf8")
    .digest();
  const expectedHash = crypto
    .createHash("sha256")
    .update(params.verifyToken, "utf8")
    .digest();

  if (!crypto.timingSafeEqual(providedHash, expectedHash)) {
    return {
      ok: false,
      status: 403,
      code: "INVALID_VERIFY_TOKEN",
      message: "Webhook verify token mismatch.",
    };
  }

  return {
    ok: true,
    challenge,
  };
}

/**
 * Computes Meta's `X-Hub-Signature-256` HMAC-SHA256 header for a raw payload buffer.
 */
export function computeMetaWebhookSignature(
  rawBody: Buffer,
  appSecret: string
): string {
  const digest = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody)
    .digest("hex");
  return `sha256=${digest}`;
}

/**
 * Verifies Meta's `X-Hub-Signature-256` against the original raw request bytes
 * using constant-time digest comparison before any JSON parsing or DB writes.
 */
export function verifyMetaWebhookSignature(params: {
  rawBody: Buffer;
  signatureHeader: string | null;
  appSecret: string;
}):
  | { ok: true }
  | {
      ok: false;
      code:
        | "MISSING_SIGNATURE"
        | "INVALID_SIGNATURE_FORMAT"
        | "INVALID_SIGNATURE";
    } {
  const trimmedHeader = asTrimmedString(params.signatureHeader, 128);
  if (!trimmedHeader) {
    return { ok: false, code: "MISSING_SIGNATURE" };
  }

  const match = SIGNATURE_HEADER_REGEX.exec(trimmedHeader);
  if (!match || !match[1]) {
    return { ok: false, code: "INVALID_SIGNATURE_FORMAT" };
  }

  const providedDigest = Buffer.from(match[1], "hex");
  const expectedDigest = crypto
    .createHmac("sha256", params.appSecret)
    .update(params.rawBody)
    .digest();

  if (
    providedDigest.length !== expectedDigest.length ||
    !crypto.timingSafeEqual(providedDigest, expectedDigest)
  ) {
    return { ok: false, code: "INVALID_SIGNATURE" };
  }

  return { ok: true };
}

/**
 * Exact full-message opt-out keyword detection (never substring matching),
 * e.g. "Call me after I stop work at 6pm" returns false.
 */
export function isExactOptOutKeyword(
  rawText: string | null | undefined
): boolean {
  if (typeof rawText !== "string") return false;
  const trimmed = rawText.trim();
  if (trimmed.length === 0 || trimmed.length > 64) {
    return false;
  }

  const stripped = trimmed
    .replace(/^[.!?,;:\s]+|[.!?,;:\s]+$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();

  return stripped.length > 0 && SUPPORTED_STOP_KEYWORDS.has(stripped);
}

/**
 * Validates preferred contact time text without interpreting dates/calendars.
 * Rejects blank input and messages exceeding MAX_PREFERRED_CONTACT_TIME_LENGTH
 * without truncating or coercing the customer's text.
 */
export function normalizePreferredTimeText(
  rawText: string | null | undefined
):
  | { ok: true; text: string }
  | { ok: false; reason: "EMPTY" | "TOO_LONG"; length: number } {
  if (typeof rawText !== "string") {
    return { ok: false, reason: "EMPTY", length: 0 };
  }
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: "EMPTY", length: 0 };
  }
  if (trimmed.length > MAX_PREFERRED_CONTACT_TIME_LENGTH) {
    return {
      ok: false,
      reason: "TOO_LONG",
      length: trimmed.length,
    };
  }
  return {
    ok: true,
    text: trimmed,
  };
}

function parseSingleInboundMessage(
  msg: Record<string, unknown>,
  phoneNumberId: string | null
): ParsedInboundMessageSubEvent {
  const waId = asTrimmedString(msg.from, 32);
  const metaMessageId = asTrimmedString(msg.id, 256);
  const contextObj = isPlainRecord(msg.context) ? msg.context : null;
  const replyToMetaMessageId = contextObj
    ? asTrimmedString(contextObj.id, 256)
    : null;
  const { raw: rawTs, date: metaTimestamp } = parseMetaTimestamp(msg.timestamp);
  const rawMetaType = (asTrimmedString(msg.type, 64) ?? "unknown").toLowerCase();

  let messageType: ParsedInboundMessageType = "UNSUPPORTED";
  let interactiveReplyId: string | null = null;
  let interactiveReplyTitle: string | null = null;
  let buttonPayload: string | null = null;
  let bodyText: string | null = null;

  if (rawMetaType === "text") {
    messageType = "TEXT";
    const textObj = isPlainRecord(msg.text) ? msg.text : null;
    bodyText = textObj
      ? asBoundedRawString(textObj.body, MAX_INBOUND_MESSAGE_BODY_LENGTH)
      : null;
  } else if (rawMetaType === "button") {
    messageType = "BUTTON_REPLY";
    const buttonObj = isPlainRecord(msg.button) ? msg.button : null;
    interactiveReplyId = buttonObj
      ? asTrimmedString(buttonObj.payload, 256)
      : null;
    interactiveReplyTitle = buttonObj
      ? asTrimmedString(buttonObj.text, 512)
      : null;
    buttonPayload = interactiveReplyId;
    bodyText = interactiveReplyTitle ?? interactiveReplyId;
  } else if (rawMetaType === "interactive") {
    messageType = "INTERACTIVE_REPLY";
    const interactiveObj = isPlainRecord(msg.interactive) ? msg.interactive : null;
    const interactiveType = interactiveObj
      ? asTrimmedString(interactiveObj.type, 64)?.toLowerCase()
      : null;
    if (interactiveType === "button_reply" && interactiveObj) {
      const replyObj = isPlainRecord(interactiveObj.button_reply)
        ? interactiveObj.button_reply
        : null;
      interactiveReplyId = replyObj ? asTrimmedString(replyObj.id, 256) : null;
      interactiveReplyTitle = replyObj
        ? asTrimmedString(replyObj.title, 512)
        : null;
      buttonPayload = interactiveReplyId;
      bodyText = interactiveReplyTitle ?? interactiveReplyId;
    } else if (interactiveType === "list_reply" && interactiveObj) {
      const replyObj = isPlainRecord(interactiveObj.list_reply)
        ? interactiveObj.list_reply
        : null;
      interactiveReplyId = replyObj ? asTrimmedString(replyObj.id, 256) : null;
      interactiveReplyTitle = replyObj
        ? asTrimmedString(replyObj.title, 512)
        : null;
      bodyText = interactiveReplyTitle ?? interactiveReplyId;
    }
  } else if (MEDIA_META_TYPES.has(rawMetaType)) {
    messageType = "MEDIA";
    const mediaObj = isPlainRecord(msg[rawMetaType])
      ? (msg[rawMetaType] as Record<string, unknown>)
      : null;
    bodyText = mediaObj
      ? asBoundedRawString(mediaObj.caption, MAX_INBOUND_MESSAGE_BODY_LENGTH)
      : null;
  }

  const dedupeKey = metaMessageId
    ? `msg:${phoneNumberId ?? "none"}:${metaMessageId}`
    : `msg:${phoneNumberId ?? "none"}:hash:${sha256Hex(JSON.stringify(msg))}`;

  const summaryPayload: Record<string, unknown> = {
    kind: "INBOUND_MESSAGE",
    phoneNumberId,
    waIdMasked: waId ? maskPhoneForLogs(waId) : null,
    metaMessageId,
    replyToMetaMessageId,
    rawMetaType,
    messageType,
    interactiveReplyId,
    hasText: typeof bodyText === "string" && bodyText.trim().length > 0,
    textLength: typeof bodyText === "string" ? bodyText.length : 0,
    metaTimestamp: metaTimestamp?.toISOString() ?? rawTs,
  };

  return {
    kind: "INBOUND_MESSAGE",
    dedupeKey,
    phoneNumberId,
    waId,
    metaMessageId,
    replyToMetaMessageId,
    metaTimestamp,
    rawMetaType,
    messageType,
    interactiveReplyId,
    interactiveReplyTitle,
    buttonPayload,
    bodyText,
    summaryPayload,
  };
}

function parseSingleStatusEvent(
  st: Record<string, unknown>,
  phoneNumberId: string | null,
  secretsToRedact: readonly (string | null | undefined)[]
): ParsedMessageStatusSubEvent {
  const metaMessageId = asTrimmedString(st.id, 256);
  const recipientWaId = asTrimmedString(st.recipient_id, 32);
  const rawStatus = (asTrimmedString(st.status, 64) ?? "unknown").toLowerCase();
  const { raw: rawTs, date: metaTimestamp } = parseMetaTimestamp(st.timestamp);

  let metaErrorCode: number | null = null;
  let metaErrorTitle: string | null = null;
  let metaErrorMessage: string | null = null;

  if (Array.isArray(st.errors) && st.errors.length > 0 && isPlainRecord(st.errors[0])) {
    const firstErr = st.errors[0];
    if (typeof firstErr.code === "number" && Number.isFinite(firstErr.code)) {
      metaErrorCode = firstErr.code;
    }
    const rawTitle = asTrimmedString(firstErr.title, 256);
    metaErrorTitle = rawTitle ? sanitizeErrorText(rawTitle, secretsToRedact) : null;
    const errDataObj = isPlainRecord(firstErr.error_data) ? firstErr.error_data : null;
    const rawDetail =
      asTrimmedString(errDataObj?.details, 500) ??
      asTrimmedString(firstErr.message, 500);
    metaErrorMessage = rawDetail
      ? sanitizeErrorText(rawDetail, secretsToRedact)
      : null;
  }

  const dedupeKey =
    metaMessageId !== null
      ? `status:${phoneNumberId ?? "none"}:${metaMessageId}:${rawStatus}:${rawTs ?? "none"}`
      : `status:${phoneNumberId ?? "none"}:hash:${sha256Hex(JSON.stringify(st))}`;

  const summaryPayload: Record<string, unknown> = {
    kind: "MESSAGE_STATUS",
    phoneNumberId,
    metaMessageId,
    recipientWaIdMasked: recipientWaId ? maskPhoneForLogs(recipientWaId) : null,
    status: rawStatus,
    metaTimestamp: metaTimestamp?.toISOString() ?? rawTs,
    ...(metaErrorCode !== null ? { metaErrorCode } : {}),
    ...(metaErrorTitle ? { metaErrorTitle } : {}),
  };

  return {
    kind: "MESSAGE_STATUS",
    dedupeKey,
    phoneNumberId,
    metaMessageId,
    recipientWaId,
    rawStatus,
    metaTimestamp,
    metaErrorCode,
    metaErrorTitle,
    metaErrorMessage,
    summaryPayload,
  };
}

/**
 * Parses a Meta WhatsApp Cloud API POST webhook payload into independent,
 * deterministically deduplicated sub-events with PII-sanitized storage summaries.
 */
export function parseMetaWebhookPayload(
  rawJson: unknown,
  secretsToRedact: readonly (string | null | undefined)[] = []
):
  | { ok: true; events: ParsedWhatsAppWebhookSubEvent[] }
  | { ok: false; code: string; message: string } {
  if (!isPlainRecord(rawJson)) {
    return {
      ok: false,
      code: "INVALID_WEBHOOK_PAYLOAD",
      message: "Webhook body must be a JSON object.",
    };
  }

  if (
    rawJson.object !== "whatsapp_business_account" ||
    !Array.isArray(rawJson.entry)
  ) {
    return {
      ok: false,
      code: "INVALID_WEBHOOK_PAYLOAD",
      message:
        'Webhook payload must specify object="whatsapp_business_account" and an entry array.',
    };
  }

  const events: ParsedWhatsAppWebhookSubEvent[] = [];

  for (let entryIdx = 0; entryIdx < rawJson.entry.length; entryIdx += 1) {
    const entryItem = rawJson.entry[entryIdx];
    if (!isPlainRecord(entryItem)) {
      return {
        ok: false,
        code: "INVALID_WEBHOOK_PAYLOAD",
        message: `Webhook entry[${entryIdx}] must be an object.`,
      };
    }

    const entryId = asTrimmedString(entryItem.id, 128);
    if (!Array.isArray(entryItem.changes)) {
      continue;
    }

    for (
      let changeIdx = 0;
      changeIdx < entryItem.changes.length;
      changeIdx += 1
    ) {
      const changeItem = entryItem.changes[changeIdx];
      if (!isPlainRecord(changeItem)) {
        return {
          ok: false,
          code: "INVALID_WEBHOOK_PAYLOAD",
          message: `Webhook entry[${entryIdx}].changes[${changeIdx}] must be an object.`,
        };
      }

      const field = asTrimmedString(changeItem.field, 64) ?? "unknown";
      const value = isPlainRecord(changeItem.value) ? changeItem.value : null;
      const metadata = value && isPlainRecord(value.metadata) ? value.metadata : null;
      const phoneNumberId = metadata
        ? asTrimmedString(metadata.phone_number_id, 64)
        : null;

      let producedAnyForChange = false;

      if (value && Array.isArray(value.messages)) {
        for (const msgItem of value.messages) {
          if (isPlainRecord(msgItem)) {
            events.push(parseSingleInboundMessage(msgItem, phoneNumberId));
            producedAnyForChange = true;
          }
        }
      }

      if (value && Array.isArray(value.statuses)) {
        for (const statusItem of value.statuses) {
          if (isPlainRecord(statusItem)) {
            events.push(
              parseSingleStatusEvent(statusItem, phoneNumberId, secretsToRedact)
            );
            producedAnyForChange = true;
          }
        }
      }

      if (!producedAnyForChange) {
        const fingerprint = sha256Hex(
          JSON.stringify({
            entryId,
            field,
            phoneNumberId,
            keys: value ? Object.keys(value).sort() : [],
            entryIdx,
            changeIdx,
          })
        );
        events.push({
          kind: "UNKNOWN",
          dedupeKey: `unknown:${phoneNumberId ?? "none"}:${fingerprint}`,
          phoneNumberId,
          metaMessageId: null,
          waId: null,
          summaryPayload: {
            kind: "UNKNOWN",
            field,
            phoneNumberId,
          },
        });
      }
    }
  }

  return { ok: true, events };
}

import {
  InterestStatus,
  Prisma,
  WhatsAppConsentEventType,
  WhatsAppConsentSource,
  WhatsAppConsentStatus,
  WhatsAppFlowState,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
  WhatsAppMessageType,
  WhatsAppTimePreferenceChoice,
  WhatsAppWebhookEventType,
  WhatsAppWebhookProcessingStatus,
  type PrismaClient,
} from "../../app/generated/prisma/client.ts";
import {
  createWhatsAppCloudApiClient,
  type WhatsAppCloudApiClient,
} from "./client.ts";
import {
  loadWhatsAppOutboundConfig,
  loadWhatsAppWebhookConfig,
  type EnvRecord,
  type WhatsAppEnabledWebhookConfig,
} from "./config.ts";
import {
  DEFAULT_WHATSAPP_MAX_ATTEMPTS,
  WhatsAppApiError,
  WhatsAppConfigError,
  computeNextWhatsAppRetryAt,
  maskPhoneForLogs,
  sanitizeErrorText,
} from "./errors.ts";
import {
  WHATSAPP_BUTTON_PAYLOADS,
  loadWhatsAppMessageConfig,
  renderWhatsAppMessageTemplate,
  type WhatsAppMessageConfig,
} from "./message-config.ts";
import { validateWhatsAppId } from "./phone.ts";
import {
  MAX_WHATSAPP_WEBHOOK_BODY_BYTES,
  PREFERRED_TIME_TOO_LONG_PROMPT,
  isExactOptOutKeyword,
  normalizePreferredTimeText,
  parseMetaWebhookPayload,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
  type ParsedInboundMessageSubEvent,
  type ParsedMessageStatusSubEvent,
  type ParsedWhatsAppWebhookSubEvent,
} from "./webhook-security.ts";

export interface WebhookProcessorDependencies {
  db?: PrismaClient;
  env?: EnvRecord;
  client?: WhatsAppCloudApiClient;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

export type WebhookSubEventOutcomeKind =
  | "PROCESSED"
  | "IGNORED"
  | "DUPLICATE"
  | "DB_FAILED";

export interface WebhookSubEventOutcome {
  dedupeKey: string;
  eventType: WhatsAppWebhookEventType;
  outcome: WebhookSubEventOutcomeKind;
  outboundReplyStatus:
    | "NONE"
    | "DISPATCHED"
    | "FAILED"
    | "UNCERTAIN_TIMEOUT";
  conversationId: string | null;
  inboundMessageId: string | null;
  outboundMessageId: string | null;
}

export interface ProcessWhatsAppWebhookResult {
  ok: true;
  httpStatus: 200;
  outcomes: WebhookSubEventOutcome[];
}

export interface ProcessWhatsAppWebhookFailure {
  ok: false;
  httpStatus: 400 | 500 | 503;
  code: string;
  message: string;
}

interface PreparedOutboundReply {
  messageId: string;
  conversationId: string;
  toWaId: string;
  bodyText: string;
  replyKind:
    | "PREFERRED_TIME_PROMPT"
    | "PREFERRED_TIME_TOO_LONG_PROMPT"
    | "FINAL_THANK_YOU"
    | "OPT_OUT_ACK";
}

interface Phase1SubEventResult {
  outcome: WebhookSubEventOutcomeKind;
  eventType: WhatsAppWebhookEventType;
  conversationId: string | null;
  inboundMessageId: string | null;
  preparedReply: PreparedOutboundReply | null;
}

const SECURITY_RESPONSE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function webhookJsonOk<T>(data: T, status: number = 200): Response {
  return Response.json(data, {
    status,
    headers: SECURITY_RESPONSE_HEADERS,
  });
}

function webhookJsonError(
  status: number,
  code: string,
  message: string
): Response {
  return Response.json(
    {
      error: {
        code,
        message,
      },
    },
    {
      status,
      headers: SECURITY_RESPONSE_HEADERS,
    }
  );
}

const DELIVERY_STATUS_RANK: Partial<Record<WhatsAppMessageStatus, number>> = {
  [WhatsAppMessageStatus.QUEUED]: 0,
  [WhatsAppMessageStatus.ACCEPTED]: 1,
  [WhatsAppMessageStatus.SENT]: 2,
  [WhatsAppMessageStatus.DELIVERED]: 3,
  [WhatsAppMessageStatus.READ]: 4,
};

async function getDefaultPrisma(): Promise<PrismaClient> {
  const mod = await import("../prisma");
  return mod.prisma;
}

function collectSecretsToRedact(env: EnvRecord): string[] {
  const secrets: string[] = [];
  for (const key of [
    "WHATSAPP_ACCESS_TOKEN",
    "WHATSAPP_APP_SECRET",
    "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
  ]) {
    const val = env[key]?.trim();
    if (val) {
      secrets.push(val);
    }
  }
  return secrets;
}

function logSanitizedWebhookError(
  context: string,
  err: unknown,
  env: EnvRecord
): void {
  const secrets = collectSecretsToRedact(env);
  const raw = err instanceof Error ? err.message : String(err);
  console.error(`${context}:`, sanitizeErrorText(raw, secrets));
}

function extractSafeFirstName(fullName: string | null | undefined): string {
  if (!fullName) return "there";
  const cleaned = fullName.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  const firstToken = cleaned.split(" ")[0] ?? "";
  return firstToken.length > 0 ? firstToken.slice(0, 60) : "there";
}

function toPrismaMessageType(
  parsedType: ParsedInboundMessageSubEvent["messageType"]
): WhatsAppMessageType {
  switch (parsedType) {
    case "TEXT":
      return WhatsAppMessageType.TEXT;
    case "BUTTON_REPLY":
      return WhatsAppMessageType.BUTTON_REPLY;
    case "INTERACTIVE_REPLY":
      return WhatsAppMessageType.INTERACTIVE_REPLY;
    case "MEDIA":
      return WhatsAppMessageType.MEDIA;
    default:
      return WhatsAppMessageType.UNSUPPORTED;
  }
}

function toWebhookEventType(
  subEvent: ParsedWhatsAppWebhookSubEvent
): WhatsAppWebhookEventType {
  switch (subEvent.kind) {
    case "INBOUND_MESSAGE":
      return WhatsAppWebhookEventType.INBOUND_MESSAGE;
    case "MESSAGE_STATUS":
      return WhatsAppWebhookEventType.MESSAGE_STATUS;
    default:
      return WhatsAppWebhookEventType.UNKNOWN;
  }
}

function toTargetDeliveryStatus(
  rawStatus: string
): WhatsAppMessageStatus | null {
  switch (rawStatus) {
    case "sent":
      return WhatsAppMessageStatus.SENT;
    case "delivered":
      return WhatsAppMessageStatus.DELIVERED;
    case "read":
      return WhatsAppMessageStatus.READ;
    case "failed":
      return WhatsAppMessageStatus.FAILED;
    default:
      return null;
  }
}

async function acquireWebhookLocks(
  tx: Prisma.TransactionClient,
  waId: string | null,
  dedupeKey: string
): Promise<void> {
  // Lock order: waid -> dedupe (acyclic with Phase 4C: req -> waid)
  if (waId) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`whatsapp:waid:${waId}`}))`;
  }
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`whatsapp:dedupe:${dedupeKey}`}))`;
}

async function reserveOutboundTextReply(
  tx: Prisma.TransactionClient,
  params: {
    conversationId: string;
    customerRequirementId: string;
    senderPhoneNumberId: string;
    recipientWaId: string;
    idempotencyKey: string;
    bodyText: string;
    replyKind: PreparedOutboundReply["replyKind"];
  }
): Promise<PreparedOutboundReply | null> {
  const existing = await tx.whatsAppMessage.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
    select: { id: true },
  });
  if (existing) {
    return null;
  }

  const created = await tx.whatsAppMessage.create({
    data: {
      conversationId: params.conversationId,
      customerRequirementId: params.customerRequirementId,
      direction: WhatsAppMessageDirection.OUTBOUND,
      messageType: WhatsAppMessageType.TEXT,
      idempotencyKey: params.idempotencyKey,
      senderPhoneNumberId: params.senderPhoneNumberId,
      recipientWaId: params.recipientWaId,
      bodyText: params.bodyText,
      metadataJson: { replyKind: params.replyKind },
      deliveryStatus: WhatsAppMessageStatus.QUEUED,
      nextRetryAt: null,
    },
    select: { id: true },
  });

  return {
    messageId: created.id,
    conversationId: params.conversationId,
    toWaId: params.recipientWaId,
    bodyText: params.bodyText,
    replyKind: params.replyKind,
  };
}

function asJsonMetaObject(
  value: Prisma.JsonValue | null | undefined
): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

async function handleStatusSubEventTx(
  tx: Prisma.TransactionClient,
  params: {
    subEvent: ParsedMessageStatusSubEvent;
    webhookConfig: WhatsAppEnabledWebhookConfig;
    now: Date;
  }
): Promise<{
  status: "PROCESSED" | "IGNORED";
  errorMessage?: string;
  conversationId: string | null;
}> {
  const { subEvent, webhookConfig, now } = params;

  if (!subEvent.metaMessageId) {
    return {
      status: "IGNORED",
      errorMessage: "MISSING_STATUS_META_MESSAGE_ID",
      conversationId: null,
    };
  }

  const targetStatus = toTargetDeliveryStatus(subEvent.rawStatus);
  if (!targetStatus) {
    return {
      status: "IGNORED",
      errorMessage: `UNSUPPORTED_MESSAGE_STATUS:${subEvent.rawStatus.slice(0, 32)}`,
      conversationId: null,
    };
  }

  const eventTime = subEvent.metaTimestamp ?? now;

  const statusMsgSelect = {
    id: true,
    conversationId: true,
    direction: true,
    senderPhoneNumberId: true,
    recipientWaId: true,
    idempotencyKey: true,
    metaMessageId: true,
    deliveryStatus: true,
    metadataJson: true,
    sentAt: true,
    deliveredAt: true,
    readAt: true,
    failedAt: true,
    metaTimestamp: true,
    metaErrorCode: true,
    metaErrorTitle: true,
    metaErrorMessage: true,
    conversation: {
      select: {
        id: true,
        waId: true,
        flowState: true,
        isActive: true,
        lastOutboundAt: true,
        finalThankYouSentAt: true,
      },
    },
  } as const;

  let existingMsg = await tx.whatsAppMessage.findUnique({
    where: { metaMessageId: subEvent.metaMessageId },
    select: statusMsgSelect,
  });

  let reconciledUncertain = false;

  // Passive reconciliation for uncertain/unconfirmed sends lacking a saved metaMessageId
  if (!existingMsg && subEvent.recipientWaId) {
    const recipientCheck = validateWhatsAppId(subEvent.recipientWaId);
    if (recipientCheck.ok) {
      const lookbackStart = new Date(eventTime.getTime() - 24 * 60 * 60 * 1000);
      const lookaheadEnd = new Date(eventTime.getTime() + 60 * 1000);
      const possibleRows = await tx.whatsAppMessage.findMany({
        where: {
          senderPhoneNumberId: webhookConfig.phoneNumberId,
          recipientWaId: recipientCheck.waId,
          direction: WhatsAppMessageDirection.OUTBOUND,
          metaMessageId: null,
          deliveryStatus: {
            in: [WhatsAppMessageStatus.QUEUED, WhatsAppMessageStatus.FAILED],
          },
          createdAt: {
            gte: lookbackStart,
            lte: lookaheadEnd,
          },
        },
        select: statusMsgSelect,
      });

      const uncertainCandidates = possibleRows.filter((row) => {
        if (row.deliveryStatus === WhatsAppMessageStatus.QUEUED) {
          return true;
        }
        const meta = asJsonMetaObject(row.metadataJson);
        return meta.deliveryOutcomeUncertain === true;
      });

      if (uncertainCandidates.length > 1) {
        return {
          status: "IGNORED",
          errorMessage: "AMBIGUOUS_OUTBOUND_CANDIDATES",
          conversationId: null,
        };
      }

      if (uncertainCandidates.length === 1) {
        existingMsg = uncertainCandidates[0]!;
        reconciledUncertain = true;
      }
    }
  }

  if (
    !existingMsg ||
    existingMsg.direction !== WhatsAppMessageDirection.OUTBOUND ||
    existingMsg.senderPhoneNumberId !== webhookConfig.phoneNumberId
  ) {
    return {
      status: "IGNORED",
      errorMessage: "UNKNOWN_OUTBOUND_MESSAGE",
      conversationId: null,
    };
  }

  // Never overwrite CANCELLED messages
  if (existingMsg.deliveryStatus === WhatsAppMessageStatus.CANCELLED) {
    return {
      status: "PROCESSED",
      conversationId: existingMsg.conversationId,
    };
  }

  const baseMeta = asJsonMetaObject(existingMsg.metadataJson);
  const reconciledMetadata: Prisma.InputJsonValue | undefined =
    reconciledUncertain
      ? ({
          ...baseMeta,
          deliveryOutcomeUncertain: false,
          reconciledVia: "STATUS_WEBHOOK",
          reconciledAt: now.toISOString(),
        } as Prisma.InputJsonValue)
      : undefined;

  if (targetStatus === WhatsAppMessageStatus.FAILED) {
    const canFail =
      existingMsg.deliveryStatus === WhatsAppMessageStatus.QUEUED ||
      existingMsg.deliveryStatus === WhatsAppMessageStatus.ACCEPTED ||
      existingMsg.deliveryStatus === WhatsAppMessageStatus.SENT ||
      reconciledUncertain;

    if (canFail) {
      await tx.whatsAppMessage.update({
        where: { id: existingMsg.id },
        data: {
          ...(reconciledUncertain && existingMsg.metaMessageId === null
            ? { metaMessageId: subEvent.metaMessageId }
            : {}),
          deliveryStatus: WhatsAppMessageStatus.FAILED,
          failedAt: existingMsg.failedAt ?? eventTime,
          metaTimestamp: eventTime,
          metaErrorCode: subEvent.metaErrorCode ?? existingMsg.metaErrorCode,
          metaErrorTitle:
            subEvent.metaErrorTitle ??
            existingMsg.metaErrorTitle ??
            "DELIVERY_FAILED",
          metaErrorMessage:
            subEvent.metaErrorMessage ?? existingMsg.metaErrorMessage,
          ...(reconciledMetadata ? { metadataJson: reconciledMetadata } : {}),
          nextRetryAt: null,
        },
      });

      const conv = existingMsg.conversation;
      if (
        conv.isActive &&
        conv.flowState === WhatsAppFlowState.WELCOME_PENDING &&
        existingMsg.idempotencyKey === `welcome:${conv.id}`
      ) {
        await tx.whatsAppConversation.update({
          where: { id: conv.id },
          data: { flowState: WhatsAppFlowState.FAILED },
        });
      }
    }

    return {
      status: "PROCESSED",
      conversationId: existingMsg.conversationId,
    };
  }

  const currentRank =
    DELIVERY_STATUS_RANK[existingMsg.deliveryStatus] ?? -1;
  const targetRank = DELIVERY_STATUS_RANK[targetStatus] ?? -1;
  const shouldAdvanceStatus =
    existingMsg.deliveryStatus === WhatsAppMessageStatus.FAILED ||
    targetRank > currentRank;

  const updateData: Prisma.WhatsAppMessageUpdateInput = {
    nextRetryAt: null,
    ...(reconciledUncertain && existingMsg.metaMessageId === null
      ? { metaMessageId: subEvent.metaMessageId }
      : {}),
    ...(reconciledMetadata ? { metadataJson: reconciledMetadata } : {}),
  };

  if (shouldAdvanceStatus) {
    updateData.deliveryStatus = targetStatus;
    updateData.metaTimestamp = eventTime;
  }

  // Record milestone timestamps monotonically even for out-of-order statuses
  if (targetStatus === WhatsAppMessageStatus.SENT && !existingMsg.sentAt) {
    updateData.sentAt = eventTime;
  } else if (targetStatus === WhatsAppMessageStatus.DELIVERED) {
    if (!existingMsg.sentAt) updateData.sentAt = eventTime;
    if (!existingMsg.deliveredAt) updateData.deliveredAt = eventTime;
  } else if (targetStatus === WhatsAppMessageStatus.READ) {
    if (!existingMsg.sentAt) updateData.sentAt = eventTime;
    if (!existingMsg.readAt) updateData.readAt = eventTime;
  }

  await tx.whatsAppMessage.update({
    where: { id: existingMsg.id },
    data: updateData,
  });

  // Sync conversation state passively on confirmed delivery if active and not terminal
  const conv = existingMsg.conversation;
  if (
    conv.isActive &&
    conv.flowState !== WhatsAppFlowState.OPTED_OUT &&
    conv.flowState !== WhatsAppFlowState.MANUAL_HANDOFF
  ) {
    const suppression = await tx.whatsAppSuppression.findUnique({
      where: { waId: conv.waId },
      select: { isActive: true },
    });

    if (!suppression?.isActive) {
      const convUpdate: Prisma.WhatsAppConversationUpdateInput = {};
      if (!conv.lastOutboundAt) {
        convUpdate.lastOutboundAt = eventTime;
      }

      if (
        existingMsg.idempotencyKey === `welcome:${conv.id}` &&
        conv.flowState === WhatsAppFlowState.WELCOME_PENDING
      ) {
        convUpdate.flowState = WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE;
        convUpdate.lastOutboundAt = conv.lastOutboundAt ?? eventTime;
      } else if (
        existingMsg.idempotencyKey === `final-thank-you:${conv.id}` &&
        !conv.finalThankYouSentAt
      ) {
        convUpdate.finalThankYouSentAt = eventTime;
      }

      if (Object.keys(convUpdate).length > 0) {
        await tx.whatsAppConversation.update({
          where: { id: conv.id },
          data: convUpdate,
        });
      }
    }
  }

  return {
    status: "PROCESSED",
    conversationId: existingMsg.conversationId,
  };
}

async function handleStopOptOutTx(
  tx: Prisma.TransactionClient,
  params: {
    subEvent: ParsedInboundMessageSubEvent;
    waId: string;
    phoneNormalized: string;
    phoneNumberId: string;
    msgTime: Date;
    now: Date;
    repliedConversation: {
      id: string;
      customerRequirementId: string;
      isActive: boolean;
      flowState: WhatsAppFlowState;
      automationStoppedAt: Date | null;
      customerRequirement: { fullName: string };
    } | null;
    activeConversation: {
      id: string;
      customerRequirementId: string;
      isActive: boolean;
      flowState: WhatsAppFlowState;
      automationStoppedAt: Date | null;
      customerRequirement: { fullName: string };
    } | null;
    messageConfig: WhatsAppMessageConfig;
  }
): Promise<{
  conversationId: string | null;
  inboundMessageId: string | null;
  preparedReply: PreparedOutboundReply | null;
}> {
  const {
    subEvent,
    waId,
    phoneNormalized,
    phoneNumberId,
    msgTime,
    now,
    repliedConversation,
    activeConversation,
    messageConfig,
  } = params;

  const existingSuppression = await tx.whatsAppSuppression.findUnique({
    where: { waId },
    select: {
      id: true,
      isActive: true,
      sourceConversationId: true,
      revocationEventId: true,
    },
  });
  const wasAlreadySuppressed = existingSuppression?.isActive === true;

  const targetConversation =
    activeConversation ??
    repliedConversation ??
    (await tx.whatsAppConversation.findFirst({
      where: { phoneNumberId, waId },
      orderBy: [{ updatedAt: "desc" }],
      select: {
        id: true,
        customerRequirementId: true,
        isActive: true,
        flowState: true,
        automationStoppedAt: true,
        customerRequirement: { select: { fullName: true } },
      },
    }));

  // Revoke all granted WhatsAppConsent records for this waId and append immutable ConsentEvents
  const grantedConsents = await tx.whatsAppConsent.findMany({
    where: {
      waId,
      status: WhatsAppConsentStatus.GRANTED,
    },
    select: {
      id: true,
      customerRequirementId: true,
      phoneNormalized: true,
      waId: true,
      consentTextSnapshot: true,
      policyVersion: true,
    },
  });

  const revocationReason = "Customer replied with STOP keyword on WhatsApp";
  let primaryRevocationEventId: string | null = null;

  for (const consent of grantedConsents) {
    await tx.whatsAppConsent.update({
      where: { id: consent.id },
      data: {
        status: WhatsAppConsentStatus.REVOKED,
        revokedAt: now,
        revocationSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
        revocationReason,
      },
    });

    const revocationEvent = await tx.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: consent.id,
        customerRequirementId: consent.customerRequirementId,
        phoneNormalized: consent.phoneNormalized,
        waId: consent.waId,
        previousStatus: WhatsAppConsentStatus.GRANTED,
        newStatus: WhatsAppConsentStatus.REVOKED,
        eventType: WhatsAppConsentEventType.CONSENT_REVOKED,
        consentSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
        consentTextSnapshot: consent.consentTextSnapshot,
        policyVersion: consent.policyVersion,
        eventTimestamp: msgTime,
        revocationReason,
      },
      select: { id: true },
    });

    if (
      primaryRevocationEventId === null ||
      (targetConversation &&
        consent.customerRequirementId ===
          targetConversation.customerRequirementId)
    ) {
      primaryRevocationEventId = revocationEvent.id;
    }

    await tx.auditLog.create({
      data: {
        actorId: null,
        actorType: "WHATSAPP_CUSTOMER",
        action: "WHATSAPP_CONSENT_REVOKED_STOP",
        entityId: consent.customerRequirementId,
        entityType: "CustomerRequirement",
        oldValue: { status: WhatsAppConsentStatus.GRANTED },
        newValue: {
          status: WhatsAppConsentStatus.REVOKED,
          consentEventId: revocationEvent.id,
          consentSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
        },
        ipAddress: null,
      },
    });
  }

  // Stop all active conversations for this waId (and targetConversation even if already inactive/FAILED)
  const activeConvs = await tx.whatsAppConversation.findMany({
    where: {
      waId,
      isActive: true,
    },
    select: { id: true },
  });
  const convIdsToOptOut = new Set<string>(activeConvs.map((c) => c.id));
  if (targetConversation) {
    convIdsToOptOut.add(targetConversation.id);
  }
  const convIdList = Array.from(convIdsToOptOut);

  if (convIdList.length > 0) {
    await tx.whatsAppConversation.updateMany({
      where: { id: { in: convIdList } },
      data: {
        flowState: WhatsAppFlowState.OPTED_OUT,
        isActive: false,
        automationStoppedAt: now,
        lastInboundAt: msgTime,
      },
    });

    await tx.whatsAppMessage.updateMany({
      where: {
        conversationId: { in: convIdList },
        direction: WhatsAppMessageDirection.OUTBOUND,
        deliveryStatus: {
          in: [WhatsAppMessageStatus.QUEUED, WhatsAppMessageStatus.FAILED],
        },
      },
      data: {
        deliveryStatus: WhatsAppMessageStatus.CANCELLED,
        nextRetryAt: null,
        cancelledAt: now,
        cancellationReason: "CUSTOMER_OPTED_OUT",
      },
    });
  }

  // Activate or refresh global phone-level suppression
  await tx.whatsAppSuppression.upsert({
    where: { waId },
    create: {
      waId,
      phoneNormalized,
      suppressedAt: now,
      reason: "WHATSAPP_STOP_KEYWORD",
      sourceConversationId: targetConversation?.id ?? null,
      revocationEventId: primaryRevocationEventId,
      isActive: true,
    },
    update: {
      phoneNormalized,
      suppressedAt: now,
      reason: "WHATSAPP_STOP_KEYWORD",
      sourceConversationId:
        targetConversation?.id ?? existingSuppression?.sourceConversationId ?? null,
      revocationEventId:
        primaryRevocationEventId ??
        existingSuppression?.revocationEventId ??
        null,
      isActive: true,
    },
  });

  // Unknown sender: suppress silently without creating fake leads/conversations or sending ack
  if (!targetConversation) {
    return {
      conversationId: null,
      inboundMessageId: null,
      preparedReply: null,
    };
  }

  const inboundMsg = await tx.whatsAppMessage.create({
    data: {
      conversationId: targetConversation.id,
      customerRequirementId: targetConversation.customerRequirementId,
      direction: WhatsAppMessageDirection.INBOUND,
      messageType: toPrismaMessageType(subEvent.messageType),
      metaMessageId: subEvent.metaMessageId,
      replyToMetaMessageId: subEvent.replyToMetaMessageId,
      senderPhoneNumberId: phoneNumberId,
      recipientWaId: waId,
      bodyText: subEvent.bodyText,
      metadataJson: subEvent.summaryPayload as Prisma.InputJsonValue,
      deliveryStatus: WhatsAppMessageStatus.RECEIVED,
      metaTimestamp: msgTime,
      nextRetryAt: null,
    },
    select: { id: true },
  });

  // Send terminal STOP ack exactly once when known customer is not already suppressed
  let preparedReply: PreparedOutboundReply | null = null;
  if (!wasAlreadySuppressed) {
    const ackKey = primaryRevocationEventId
      ? `stop-ack:${primaryRevocationEventId}`
      : `stop-ack:conv:${targetConversation.id}`;
    preparedReply = await reserveOutboundTextReply(tx, {
      conversationId: targetConversation.id,
      customerRequirementId: targetConversation.customerRequirementId,
      senderPhoneNumberId: phoneNumberId,
      recipientWaId: waId,
      idempotencyKey: ackKey,
      bodyText: messageConfig.optOutAck,
      replyKind: "OPT_OUT_ACK",
    });
  }

  return {
    conversationId: targetConversation.id,
    inboundMessageId: inboundMsg.id,
    preparedReply,
  };
}

async function handleInboundMessageSubEventTx(
  tx: Prisma.TransactionClient,
  params: {
    subEvent: ParsedInboundMessageSubEvent;
    webhookConfig: WhatsAppEnabledWebhookConfig;
    messageConfig: WhatsAppMessageConfig;
    now: Date;
  }
): Promise<{
  status: "PROCESSED" | "IGNORED";
  errorMessage?: string;
  conversationId: string | null;
  inboundMessageId: string | null;
  preparedReply: PreparedOutboundReply | null;
}> {
  const { subEvent, webhookConfig, messageConfig, now } = params;

  if (!subEvent.waId) {
    return {
      status: "IGNORED",
      errorMessage: "MISSING_SENDER_WA_ID",
      conversationId: null,
      inboundMessageId: null,
      preparedReply: null,
    };
  }

  const waIdCheck = validateWhatsAppId(subEvent.waId);
  if (!waIdCheck.ok) {
    return {
      status: "IGNORED",
      errorMessage: "INVALID_SENDER_WA_ID",
      conversationId: null,
      inboundMessageId: null,
      preparedReply: null,
    };
  }
  const { waId, phoneNormalized } = waIdCheck;

  // Duplicate inbound Meta message ID guard
  if (subEvent.metaMessageId) {
    const existingInbound = await tx.whatsAppMessage.findUnique({
      where: { metaMessageId: subEvent.metaMessageId },
      select: { id: true, conversationId: true },
    });
    if (existingInbound) {
      return {
        status: "PROCESSED",
        conversationId: existingInbound.conversationId,
        inboundMessageId: existingInbound.id,
        preparedReply: null,
      };
    }
  }

  const msgTime = subEvent.metaTimestamp ?? now;
  const windowExpiresAt = new Date(msgTime.getTime() + 24 * 60 * 60 * 1000);
  const isStop =
    subEvent.messageType === "TEXT" && isExactOptOutKeyword(subEvent.bodyText);

  let repliedConversation: {
    id: string;
    customerRequirementId: string;
    isActive: boolean;
    flowState: WhatsAppFlowState;
    preferredTimeChoice: WhatsAppTimePreferenceChoice | null;
    preferredContactTimeText: string | null;
    preferredTimeRespondedAt: Date | null;
    finalThankYouSentAt: Date | null;
    automationStoppedAt: Date | null;
    customerRequirement: { fullName: string };
  } | null = null;

  if (subEvent.replyToMetaMessageId) {
    const repliedMsg = await tx.whatsAppMessage.findUnique({
      where: { metaMessageId: subEvent.replyToMetaMessageId },
      select: {
        senderPhoneNumberId: true,
        recipientWaId: true,
        conversation: {
          select: {
            id: true,
            customerRequirementId: true,
            isActive: true,
            flowState: true,
            preferredTimeChoice: true,
            preferredContactTimeText: true,
            preferredTimeRespondedAt: true,
            finalThankYouSentAt: true,
            automationStoppedAt: true,
            customerRequirement: { select: { fullName: true } },
          },
        },
      },
    });
    if (
      repliedMsg &&
      repliedMsg.senderPhoneNumberId === webhookConfig.phoneNumberId &&
      repliedMsg.recipientWaId === waId
    ) {
      repliedConversation = repliedMsg.conversation;
    }
  }

  const activeConversation =
    repliedConversation && repliedConversation.isActive
      ? repliedConversation
      : repliedConversation && !repliedConversation.isActive && !isStop
        ? null
        : await tx.whatsAppConversation.findFirst({
            where: {
              phoneNumberId: webhookConfig.phoneNumberId,
              waId,
              isActive: true,
            },
            select: {
              id: true,
              customerRequirementId: true,
              isActive: true,
              flowState: true,
              preferredTimeChoice: true,
              preferredContactTimeText: true,
              preferredTimeRespondedAt: true,
              finalThankYouSentAt: true,
              automationStoppedAt: true,
              customerRequirement: { select: { fullName: true } },
            },
          });

  // Priority 1: STOP / opt-out regardless of conversation state (including unknown sender)
  if (isStop) {
    const stopResult = await handleStopOptOutTx(tx, {
      subEvent,
      waId,
      phoneNormalized,
      phoneNumberId: webhookConfig.phoneNumberId,
      msgTime,
      now,
      repliedConversation,
      activeConversation,
      messageConfig,
    });
    return {
      status: "PROCESSED",
      conversationId: stopResult.conversationId,
      inboundMessageId: stopResult.inboundMessageId,
      preparedReply: stopResult.preparedReply,
    };
  }

  // Non-STOP reply referencing an inactive/superseded/opted-out historical conversation
  if (!activeConversation && repliedConversation) {
    const historicalInbound = await tx.whatsAppMessage.create({
      data: {
        conversationId: repliedConversation.id,
        customerRequirementId: repliedConversation.customerRequirementId,
        direction: WhatsAppMessageDirection.INBOUND,
        messageType: toPrismaMessageType(subEvent.messageType),
        metaMessageId: subEvent.metaMessageId,
        replyToMetaMessageId: subEvent.replyToMetaMessageId,
        senderPhoneNumberId: webhookConfig.phoneNumberId,
        recipientWaId: waId,
        interactiveReplyId: subEvent.interactiveReplyId,
        interactiveReplyTitle: subEvent.interactiveReplyTitle,
        bodyText: subEvent.bodyText,
        metadataJson: subEvent.summaryPayload as Prisma.InputJsonValue,
        deliveryStatus: WhatsAppMessageStatus.RECEIVED,
        metaTimestamp: msgTime,
        nextRetryAt: null,
      },
      select: { id: true },
    });
    return {
      status: "PROCESSED",
      conversationId: repliedConversation.id,
      inboundMessageId: historicalInbound.id,
      preparedReply: null,
    };
  }

  // Unknown sender or no active conversation -> ignore safely with zero fake rows or replies
  if (!activeConversation) {
    return {
      status: "IGNORED",
      errorMessage: "NO_ACTIVE_CONVERSATION",
      conversationId: null,
      inboundMessageId: null,
      preparedReply: null,
    };
  }

  const inboundMessage = await tx.whatsAppMessage.create({
    data: {
      conversationId: activeConversation.id,
      customerRequirementId: activeConversation.customerRequirementId,
      direction: WhatsAppMessageDirection.INBOUND,
      messageType: toPrismaMessageType(subEvent.messageType),
      metaMessageId: subEvent.metaMessageId,
      replyToMetaMessageId: subEvent.replyToMetaMessageId,
      senderPhoneNumberId: webhookConfig.phoneNumberId,
      recipientWaId: waId,
      interactiveReplyId: subEvent.interactiveReplyId,
      interactiveReplyTitle: subEvent.interactiveReplyTitle,
      bodyText: subEvent.bodyText,
      metadataJson: subEvent.summaryPayload as Prisma.InputJsonValue,
      deliveryStatus: WhatsAppMessageStatus.RECEIVED,
      metaTimestamp: msgTime,
      nextRetryAt: null,
    },
    select: { id: true },
  });

  const convUpdate: Prisma.WhatsAppConversationUpdateInput = {
    lastInboundAt: msgTime,
    customerWindowExpiresAt: windowExpiresAt,
  };

  let preparedReply: PreparedOutboundReply | null = null;
  const suppression = await tx.whatsAppSuppression.findUnique({
    where: { waId },
    select: { isActive: true },
  });

  if (!suppression?.isActive) {
    const firstName = extractSafeFirstName(
      activeConversation.customerRequirement.fullName
    );

    // Reconcile uncertain WELCOME_PENDING delivery if customer tapped YES/NO button first
    let effectiveFlowState = activeConversation.flowState;
    if (
      effectiveFlowState === WhatsAppFlowState.WELCOME_PENDING &&
      (subEvent.buttonPayload === WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES ||
        subEvent.buttonPayload === WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO)
    ) {
      const welcomeMsg = await tx.whatsAppMessage.findUnique({
        where: { idempotencyKey: `welcome:${activeConversation.id}` },
        select: {
          id: true,
          metaMessageId: true,
          deliveryStatus: true,
          sentAt: true,
          deliveredAt: true,
          metadataJson: true,
        },
      });

      if (
        welcomeMsg &&
        welcomeMsg.deliveryStatus !== WhatsAppMessageStatus.CANCELLED
      ) {
        let candidateWamidToBind: string | null = null;
        if (!welcomeMsg.metaMessageId && subEvent.replyToMetaMessageId) {
          const wamidOwner = await tx.whatsAppMessage.findUnique({
            where: { metaMessageId: subEvent.replyToMetaMessageId },
            select: { id: true },
          });
          if (!wamidOwner) {
            candidateWamidToBind = subEvent.replyToMetaMessageId;
          }
        }

        const mergedMeta = {
          ...asJsonMetaObject(welcomeMsg.metadataJson),
          deliveryOutcomeUncertain: false,
          reconciledVia: "INBOUND_BUTTON_REPLY",
          reconciledAt: now.toISOString(),
        };

        await tx.whatsAppMessage.update({
          where: { id: welcomeMsg.id },
          data: {
            ...(candidateWamidToBind ? { metaMessageId: candidateWamidToBind } : {}),
            ...(welcomeMsg.deliveryStatus !== WhatsAppMessageStatus.READ
              ? { deliveryStatus: WhatsAppMessageStatus.DELIVERED }
              : {}),
            sentAt: welcomeMsg.sentAt ?? msgTime,
            deliveredAt: welcomeMsg.deliveredAt ?? msgTime,
            nextRetryAt: null,
            metadataJson: mergedMeta as Prisma.InputJsonValue,
          },
        });

        convUpdate.lastOutboundAt = welcomeMsg.sentAt ?? msgTime;
        effectiveFlowState = WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE;
      }
    }

    if (
      effectiveFlowState === WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE
    ) {
      if (subEvent.buttonPayload === WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES) {
        convUpdate.preferredTimeChoice =
          WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME;
        convUpdate.preferredTimeRespondedAt = msgTime;
        convUpdate.flowState = WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT;

        preparedReply = await reserveOutboundTextReply(tx, {
          conversationId: activeConversation.id,
          customerRequirementId: activeConversation.customerRequirementId,
          senderPhoneNumberId: webhookConfig.phoneNumberId,
          recipientWaId: waId,
          idempotencyKey: `pref-time-prompt:${activeConversation.id}`,
          bodyText: renderWhatsAppMessageTemplate(
            messageConfig.preferredTimeFollowUpPrompt,
            { firstName }
          ),
          replyKind: "PREFERRED_TIME_PROMPT",
        });
      } else if (
        subEvent.buttonPayload === WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO
      ) {
        convUpdate.preferredTimeChoice = WhatsAppTimePreferenceChoice.ANYTIME;
        convUpdate.preferredTimeRespondedAt = msgTime;
        convUpdate.automationStoppedAt = now;
        convUpdate.flowState = WhatsAppFlowState.COMPLETED_ANYTIME;

        preparedReply = await reserveOutboundTextReply(tx, {
          conversationId: activeConversation.id,
          customerRequirementId: activeConversation.customerRequirementId,
          senderPhoneNumberId: webhookConfig.phoneNumberId,
          recipientWaId: waId,
          idempotencyKey: `final-thank-you:${activeConversation.id}`,
          bodyText: renderWhatsAppMessageTemplate(
            messageConfig.thankYouAnytime,
            { firstName }
          ),
          replyKind: "FINAL_THANK_YOU",
        });
      }
    } else if (
      effectiveFlowState === WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT
    ) {
      if (subEvent.messageType === "TEXT") {
        const normalizedTime = normalizePreferredTimeText(subEvent.bodyText);
        if (normalizedTime.ok) {
          convUpdate.preferredContactTimeText = normalizedTime.text;
          convUpdate.preferredTimeRespondedAt = msgTime;
          convUpdate.automationStoppedAt = now;
          convUpdate.flowState = WhatsAppFlowState.COMPLETED_WITH_TIME;

          preparedReply = await reserveOutboundTextReply(tx, {
            conversationId: activeConversation.id,
            customerRequirementId: activeConversation.customerRequirementId,
            senderPhoneNumberId: webhookConfig.phoneNumberId,
            recipientWaId: waId,
            idempotencyKey: `final-thank-you:${activeConversation.id}`,
            bodyText: renderWhatsAppMessageTemplate(
              messageConfig.thankYouWithTime,
              { firstName }
            ),
            replyKind: "FINAL_THANK_YOU",
          });
        } else if (normalizedTime.reason === "TOO_LONG") {
          // Keep AWAITING_PREFERRED_TIME_TEXT; do not truncate or save oversized text
          const tooLongIdempotencyKey = subEvent.metaMessageId
            ? `pref-time-too-long:${activeConversation.id}:${subEvent.metaMessageId}`
            : `pref-time-too-long:${activeConversation.id}:${inboundMessage.id}`;

          preparedReply = await reserveOutboundTextReply(tx, {
            conversationId: activeConversation.id,
            customerRequirementId: activeConversation.customerRequirementId,
            senderPhoneNumberId: webhookConfig.phoneNumberId,
            recipientWaId: waId,
            idempotencyKey: tooLongIdempotencyKey,
            bodyText: PREFERRED_TIME_TOO_LONG_PROMPT,
            replyKind: "PREFERRED_TIME_TOO_LONG_PROMPT",
          });
        }
      }
    } else if (
      effectiveFlowState === WhatsAppFlowState.COMPLETED_WITH_TIME ||
      effectiveFlowState === WhatsAppFlowState.COMPLETED_ANYTIME ||
      effectiveFlowState === WhatsAppFlowState.MANUAL_HANDOFF
    ) {
      // Final thank-you completed or already handed off: enforce MANUAL_HANDOFF and cancel any pending automated messages
      if (effectiveFlowState !== WhatsAppFlowState.MANUAL_HANDOFF) {
        convUpdate.flowState = WhatsAppFlowState.MANUAL_HANDOFF;
        convUpdate.automationStoppedAt =
          activeConversation.automationStoppedAt ?? now;
      }

      await tx.whatsAppMessage.updateMany({
        where: {
          conversationId: activeConversation.id,
          direction: WhatsAppMessageDirection.OUTBOUND,
          deliveryStatus: {
            in: [WhatsAppMessageStatus.QUEUED, WhatsAppMessageStatus.FAILED],
          },
        },
        data: {
          deliveryStatus: WhatsAppMessageStatus.CANCELLED,
          nextRetryAt: null,
          cancelledAt: now,
          cancellationReason: "MANUAL_HANDOFF",
        },
      });
    }
    // WELCOME_PENDING (without button reply), FAILED, OPTED_OUT: preserve state, zero automated replies
  }

  // Enforce interest requirement consistency safety (never revert interest, just update conversation)
  void InterestStatus.INTERESTED;

  await tx.whatsAppConversation.update({
    where: { id: activeConversation.id },
    data: convUpdate,
  });

  return {
    status: "PROCESSED",
    conversationId: activeConversation.id,
    inboundMessageId: inboundMessage.id,
    preparedReply,
  };
}

async function processSingleWebhookSubEvent(params: {
  subEvent: ParsedWhatsAppWebhookSubEvent;
  db: PrismaClient;
  env: EnvRecord;
  webhookConfig: WhatsAppEnabledWebhookConfig;
  messageConfig: WhatsAppMessageConfig;
  client?: WhatsAppCloudApiClient;
  fetchImpl?: typeof fetch;
  now: () => Date;
}): Promise<WebhookSubEventOutcome> {
  const { subEvent, db, env, webhookConfig, messageConfig, now } = params;
  const eventType = toWebhookEventType(subEvent);
  const rawLockWaId =
    subEvent.kind === "INBOUND_MESSAGE"
      ? subEvent.waId
      : subEvent.kind === "MESSAGE_STATUS"
        ? subEvent.recipientWaId
        : null;
  const lockWaId =
    rawLockWaId && validateWhatsAppId(rawLockWaId).ok
      ? rawLockWaId.trim()
      : null;

  let phase1: Phase1SubEventResult;
  try {
    phase1 = await db.$transaction(async (tx) => {
      await acquireWebhookLocks(tx, lockWaId, subEvent.dedupeKey);

      const existingEvent = await tx.whatsAppWebhookEvent.findUnique({
        where: { dedupeKey: subEvent.dedupeKey },
        select: {
          id: true,
          processingStatus: true,
        },
      });

      if (existingEvent) {
        if (
          existingEvent.processingStatus ===
            WhatsAppWebhookProcessingStatus.PROCESSED ||
          existingEvent.processingStatus ===
            WhatsAppWebhookProcessingStatus.IGNORED ||
          existingEvent.processingStatus ===
            WhatsAppWebhookProcessingStatus.PROCESSING
        ) {
          return {
            outcome: "DUPLICATE" as const,
            eventType,
            conversationId: null,
            inboundMessageId: null,
            preparedReply: null,
          };
        }

        await tx.whatsAppWebhookEvent.update({
          where: { id: existingEvent.id },
          data: {
            processingStatus: WhatsAppWebhookProcessingStatus.PROCESSING,
            errorMessage: null,
            retryCount: { increment: 1 },
          },
        });
      } else {
        await tx.whatsAppWebhookEvent.create({
          data: {
            dedupeKey: subEvent.dedupeKey,
            eventType,
            phoneNumberId: subEvent.phoneNumberId,
            metaMessageId: subEvent.metaMessageId,
            waId: lockWaId,
            processingStatus: WhatsAppWebhookProcessingStatus.PROCESSING,
            payload: subEvent.summaryPayload as Prisma.InputJsonValue,
          },
        });
      }

      const txNow = now();

      if (subEvent.phoneNumberId !== webhookConfig.phoneNumberId) {
        await tx.whatsAppWebhookEvent.update({
          where: { dedupeKey: subEvent.dedupeKey },
          data: {
            processingStatus: WhatsAppWebhookProcessingStatus.IGNORED,
            errorMessage: "UNRECOGNIZED_PHONE_NUMBER_ID",
            processedAt: txNow,
          },
        });
        return {
          outcome: "IGNORED" as const,
          eventType,
          conversationId: null,
          inboundMessageId: null,
          preparedReply: null,
        };
      }

      if (subEvent.kind === "UNKNOWN") {
        await tx.whatsAppWebhookEvent.update({
          where: { dedupeKey: subEvent.dedupeKey },
          data: {
            processingStatus: WhatsAppWebhookProcessingStatus.IGNORED,
            errorMessage: "UNSUPPORTED_WEBHOOK_EVENT_TYPE",
            processedAt: txNow,
          },
        });
        return {
          outcome: "IGNORED" as const,
          eventType,
          conversationId: null,
          inboundMessageId: null,
          preparedReply: null,
        };
      }

      if (subEvent.kind === "MESSAGE_STATUS") {
        const statusOutcome = await handleStatusSubEventTx(tx, {
          subEvent,
          webhookConfig,
          now: txNow,
        });

        await tx.whatsAppWebhookEvent.update({
          where: { dedupeKey: subEvent.dedupeKey },
          data: {
            processingStatus:
              statusOutcome.status === "PROCESSED"
                ? WhatsAppWebhookProcessingStatus.PROCESSED
                : WhatsAppWebhookProcessingStatus.IGNORED,
            errorMessage: statusOutcome.errorMessage ?? null,
            processedAt: txNow,
          },
        });

        return {
          outcome: statusOutcome.status,
          eventType,
          conversationId: statusOutcome.conversationId,
          inboundMessageId: null,
          preparedReply: null,
        };
      }

      const inboundOutcome = await handleInboundMessageSubEventTx(tx, {
        subEvent,
        webhookConfig,
        messageConfig,
        now: txNow,
      });

      await tx.whatsAppWebhookEvent.update({
        where: { dedupeKey: subEvent.dedupeKey },
        data: {
          processingStatus:
            inboundOutcome.status === "PROCESSED"
              ? WhatsAppWebhookProcessingStatus.PROCESSED
              : WhatsAppWebhookProcessingStatus.IGNORED,
          errorMessage: inboundOutcome.errorMessage ?? null,
          processedAt: txNow,
        },
      });

      return {
        outcome: inboundOutcome.status,
        eventType,
        conversationId: inboundOutcome.conversationId,
        inboundMessageId: inboundOutcome.inboundMessageId,
        preparedReply: inboundOutcome.preparedReply,
      };
    });
  } catch (dbErr) {
    logSanitizedWebhookError(
      `WhatsApp webhook Phase 1 DB failure for ${subEvent.dedupeKey}`,
      dbErr,
      env
    );
    return {
      dedupeKey: subEvent.dedupeKey,
      eventType,
      outcome: "DB_FAILED",
      outboundReplyStatus: "NONE",
      conversationId: null,
      inboundMessageId: null,
      outboundMessageId: null,
    };
  }

  if (!phase1.preparedReply) {
    return {
      dedupeKey: subEvent.dedupeKey,
      eventType: phase1.eventType,
      outcome: phase1.outcome,
      outboundReplyStatus: "NONE",
      conversationId: phase1.conversationId,
      inboundMessageId: phase1.inboundMessageId,
      outboundMessageId: null,
    };
  }

  const reply = phase1.preparedReply;
  const secretsToRedact = collectSecretsToRedact(env);

  // Phase 2: Execute single outbound Meta Cloud API HTTP call OUTSIDE DB transaction
  try {
    const client =
      params.client ??
      createWhatsAppCloudApiClient(loadWhatsAppOutboundConfig(env), {
        fetchImpl: params.fetchImpl,
      });

    const sendResult = await client.sendTextMessage({
      toWaId: reply.toWaId,
      body: reply.bodyText,
    });

    // Phase 3a: Persist accepted WAMID and timestamps
    const sentAt = now();
    await db.$transaction(async (tx) => {
      await tx.whatsAppMessage.update({
        where: { id: reply.messageId },
        data: {
          metaMessageId: sendResult.metaMessageId,
          deliveryStatus: WhatsAppMessageStatus.ACCEPTED,
          sentAt,
          nextRetryAt: null,
        },
      });

      await tx.whatsAppConversation.update({
        where: { id: reply.conversationId },
        data: {
          lastOutboundAt: sentAt,
          ...(reply.replyKind === "FINAL_THANK_YOU"
            ? { finalThankYouSentAt: sentAt }
            : {}),
        },
      });
    });

    return {
      dedupeKey: subEvent.dedupeKey,
      eventType: phase1.eventType,
      outcome: phase1.outcome,
      outboundReplyStatus: "DISPATCHED",
      conversationId: phase1.conversationId,
      inboundMessageId: phase1.inboundMessageId,
      outboundMessageId: reply.messageId,
    };
  } catch (sendErr) {
    const failedAt = now();
    const apiErr =
      sendErr instanceof WhatsAppApiError
        ? sendErr
        : new WhatsAppApiError({
            category:
              sendErr instanceof WhatsAppConfigError
                ? "AUTHENTICATION_ERROR"
                : "NETWORK_ERROR",
            message:
              sendErr instanceof Error
                ? sendErr.message
                : "Unexpected error during WhatsApp webhook reply dispatch.",
            retryable: false,
            deliveryOutcomeUncertain: !(sendErr instanceof WhatsAppConfigError),
            secretsToRedact,
          });

    console.error(
      `WhatsApp webhook outbound reply failed for ${maskPhoneForLogs(reply.toWaId)}:`,
      sanitizeErrorText(apiErr.message, secretsToRedact)
    );

    const nextRetryAt = computeNextWhatsAppRetryAt({
      retryable: apiErr.retryable,
      deliveryOutcomeUncertain: apiErr.deliveryOutcomeUncertain,
      nextRetryCount: 1,
      maxAttempts: DEFAULT_WHATSAPP_MAX_ATTEMPTS,
      retryAfterSeconds: apiErr.retryAfterSeconds,
      now: failedAt,
      isStopAck: reply.replyKind === "OPT_OUT_ACK",
    });

    // Phase 3b: Record sanitized failure on reserved outbound message without replaying inbound webhook
    try {
      await db.whatsAppMessage.update({
        where: { id: reply.messageId },
        data: {
          deliveryStatus: WhatsAppMessageStatus.FAILED,
          failedAt,
          metaErrorCode: apiErr.metaErrorCode,
          metaErrorTitle: apiErr.metaErrorTitle ?? apiErr.category,
          metaErrorMessage: apiErr.metaErrorMessage ?? apiErr.message,
          metadataJson: {
            replyKind: reply.replyKind,
            errorCategory: apiErr.category,
            retryable: apiErr.retryable,
            deliveryOutcomeUncertain: apiErr.deliveryOutcomeUncertain,
            ...(apiErr.fbtraceId ? { fbtraceId: apiErr.fbtraceId } : {}),
            ...(apiErr.retryAfterSeconds !== null
              ? { retryAfterSeconds: apiErr.retryAfterSeconds }
              : {}),
          },
          retryCount: { increment: 1 },
          nextRetryAt,
        },
      });
    } catch (finalizeErr) {
      logSanitizedWebhookError(
        `Failed to record outbound failure on message ${reply.messageId}`,
        finalizeErr,
        env
      );
    }

    return {
      dedupeKey: subEvent.dedupeKey,
      eventType: phase1.eventType,
      outcome: phase1.outcome,
      outboundReplyStatus: apiErr.deliveryOutcomeUncertain
        ? "UNCERTAIN_TIMEOUT"
        : "FAILED",
      conversationId: phase1.conversationId,
      inboundMessageId: phase1.inboundMessageId,
      outboundMessageId: reply.messageId,
    };
  }
}

/**
 * Processes a verified Meta WhatsApp Business Cloud API webhook payload
 * event-by-event against PostgreSQL using Phase 4A tables and constraints.
 */
export async function processWhatsAppWebhookPayload(
  params: {
    rawJson: unknown;
  } & WebhookProcessorDependencies
): Promise<ProcessWhatsAppWebhookResult | ProcessWhatsAppWebhookFailure> {
  const env = params.env ?? process.env;
  const now = params.now ?? (() => new Date());

  let webhookConfig;
  let messageConfig;
  try {
    webhookConfig = loadWhatsAppWebhookConfig(env);
    messageConfig = loadWhatsAppMessageConfig(env);
  } catch (err) {
    if (err instanceof WhatsAppConfigError) {
      logSanitizedWebhookError("WhatsApp webhook configuration error", err, env);
      return {
        ok: false,
        httpStatus: 500,
        code: err.code,
        message: "WhatsApp webhook configuration is invalid.",
      };
    }
    throw err;
  }

  if (!webhookConfig.enabled) {
    return {
      ok: false,
      httpStatus: 503,
      code: "WHATSAPP_DISABLED",
      message: "WhatsApp webhooks are currently disabled.",
    };
  }

  const secretsToRedact = collectSecretsToRedact(env);
  const parsed = parseMetaWebhookPayload(params.rawJson, secretsToRedact);
  if (!parsed.ok) {
    return {
      ok: false,
      httpStatus: 400,
      code: parsed.code,
      message: parsed.message,
    };
  }

  const db = params.db ?? (await getDefaultPrisma());
  const outcomes: WebhookSubEventOutcome[] = [];
  let anyDbFailure = false;

  for (const subEvent of parsed.events) {
    const outcome = await processSingleWebhookSubEvent({
      subEvent,
      db,
      env,
      webhookConfig,
      messageConfig,
      client: params.client,
      fetchImpl: params.fetchImpl,
      now,
    });
    outcomes.push(outcome);
    if (outcome.outcome === "DB_FAILED") {
      anyDbFailure = true;
    }
  }

  if (anyDbFailure) {
    return {
      ok: false,
      httpStatus: 500,
      code: "WEBHOOK_PERSISTENCE_FAILED",
      message: "Failed to persist one or more WhatsApp webhook events.",
    };
  }

  return {
    ok: true,
    httpStatus: 200,
    outcomes,
  };
}

/**
 * Handles GET /api/webhooks/whatsapp Meta subscription verification.
 */
export function handleWhatsAppWebhookGetRequest(
  request: Request,
  deps: { env?: EnvRecord } = {}
): Response {
  const env = deps.env ?? process.env;

  let webhookConfig;
  try {
    webhookConfig = loadWhatsAppWebhookConfig(env);
  } catch (err) {
    if (err instanceof WhatsAppConfigError) {
      logSanitizedWebhookError("WhatsApp GET webhook configuration error", err, env);
      return webhookJsonError(
        500,
        "WHATSAPP_CONFIGURATION_ERROR",
        "WhatsApp webhook configuration is invalid."
      );
    }
    throw err;
  }

  if (!webhookConfig.enabled) {
    return webhookJsonError(
      503,
      "WHATSAPP_DISABLED",
      "WhatsApp webhooks are currently disabled."
    );
  }

  const url = new URL(request.url);
  const check = verifyMetaWebhookChallenge({
    searchParams: url.searchParams,
    verifyToken: webhookConfig.webhookVerifyToken,
  });

  if (!check.ok) {
    return webhookJsonError(check.status, check.code, check.message);
  }

  return new Response(check.challenge, {
    status: 200,
    headers: {
      ...SECURITY_RESPONSE_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

/**
 * Handles POST /api/webhooks/whatsapp: reads exact raw bytes, enforces 256 KB
 * cap, verifies HMAC-SHA256 X-Hub-Signature-256 BEFORE JSON parsing or DB writes,
 * and processes each logical sub-event safely.
 */
export async function handleWhatsAppWebhookPostRequest(
  request: Request,
  deps: WebhookProcessorDependencies = {}
): Promise<Response> {
  const env = deps.env ?? process.env;

  let webhookConfig;
  try {
    webhookConfig = loadWhatsAppWebhookConfig(env);
  } catch (err) {
    if (err instanceof WhatsAppConfigError) {
      logSanitizedWebhookError("WhatsApp POST webhook configuration error", err, env);
      return webhookJsonError(
        500,
        "WHATSAPP_CONFIGURATION_ERROR",
        "WhatsApp webhook configuration is invalid."
      );
    }
    throw err;
  }

  if (!webhookConfig.enabled) {
    return webhookJsonError(
      503,
      "WHATSAPP_DISABLED",
      "WhatsApp webhooks are currently disabled."
    );
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declaredBytes = Number(contentLengthHeader);
    if (
      Number.isFinite(declaredBytes) &&
      declaredBytes > MAX_WHATSAPP_WEBHOOK_BODY_BYTES
    ) {
      return webhookJsonError(
        413,
        "PAYLOAD_TOO_LARGE",
        `Webhook payload exceeds maximum allowed size of ${MAX_WHATSAPP_WEBHOOK_BODY_BYTES} bytes.`
      );
    }
  }

  let rawBuffer: Buffer;
  try {
    rawBuffer = Buffer.from(await request.arrayBuffer());
  } catch (readErr) {
    logSanitizedWebhookError("Failed to read WhatsApp webhook body", readErr, env);
    return webhookJsonError(
      400,
      "INVALID_BODY",
      "Unable to read webhook request body."
    );
  }

  if (rawBuffer.byteLength > MAX_WHATSAPP_WEBHOOK_BODY_BYTES) {
    return webhookJsonError(
      413,
      "PAYLOAD_TOO_LARGE",
      `Webhook payload exceeds maximum allowed size of ${MAX_WHATSAPP_WEBHOOK_BODY_BYTES} bytes.`
    );
  }

  const signatureCheck = verifyMetaWebhookSignature({
    rawBody: rawBuffer,
    signatureHeader: request.headers.get("x-hub-signature-256"),
    appSecret: webhookConfig.appSecret,
  });

  if (!signatureCheck.ok) {
    return webhookJsonError(
      401,
      signatureCheck.code,
      "Invalid or missing Meta webhook signature."
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBuffer.toString("utf8"));
  } catch {
    return webhookJsonError(
      400,
      "INVALID_JSON",
      "Webhook body must contain valid JSON."
    );
  }

  const result = await processWhatsAppWebhookPayload({
    rawJson,
    db: deps.db,
    env,
    client: deps.client,
    fetchImpl: deps.fetchImpl,
    now: deps.now,
  });

  if (!result.ok) {
    return webhookJsonError(result.httpStatus, result.code, result.message);
  }

  return webhookJsonOk({ received: true }, 200);
}

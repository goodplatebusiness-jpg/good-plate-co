import {
  InterestStatus,
  Prisma,
  WhatsAppConsentStatus,
  WhatsAppFlowState,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
  WhatsAppMessageType,
  type PrismaClient,
} from "../../app/generated/prisma/client.ts";
import {
  createWhatsAppCloudApiClient,
  type WhatsAppCloudApiClient,
} from "./client.ts";
import { loadWhatsAppOutboundConfig, type EnvRecord } from "./config.ts";
import {
  WhatsAppApiError,
  WhatsAppConfigError,
  computeNextWhatsAppRetryAt,
  maskPhoneForLogs,
  sanitizeErrorText,
} from "./errors.ts";
import { WHATSAPP_BUTTON_PAYLOADS } from "./message-config.ts";

export const DEFAULT_RECOVERY_BATCH_SIZE = 20;
export const MAX_RECOVERY_BATCH_SIZE = 100;
export const DEFAULT_STALE_QUEUED_MS = 120_000;
export const DEFAULT_UNCERTAIN_EXPIRY_MS = 24 * 60 * 60 * 1000;

export interface WhatsAppRecoveryOptions {
  db?: PrismaClient;
  env?: EnvRecord;
  client?: WhatsAppCloudApiClient;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  randomFn?: () => number;
  batchSize?: number;
  staleQueuedMs?: number;
  uncertainExpiryMs?: number;
}

export interface WhatsAppRecoveryCycleReport {
  startedAt: string;
  completedAt: string;
  skippedRetriesBecauseDisabled: boolean;
  cancelledTerminalCount: number;
  clearedStopAckScheduleCount: number;
  orphanedQueuedCount: number;
  welcomeAdvancedCount: number;
  welcomeFailedCount: number;
  uncertainExpiredCount: number;
  claimedRetryCount: number;
  cancelledPreRetryCount: number;
  retriedSucceededCount: number;
  retriedScheduledCount: number;
  retriedUncertainCount: number;
  retriedPermanentFailCount: number;
  abortedAtPreFlightCount: number;
}

interface ClaimedRetryJob {
  messageId: string;
  conversationId: string;
  customerRequirementId: string;
  senderPhoneNumberId: string;
  recipientWaId: string;
  messageType: WhatsAppMessageType;
  idempotencyKey: string | null;
  bodyText: string | null;
  firstName: string;
  retryCount: number;
  maxAttempts: number;
  existingMeta: Record<string, unknown>;
}

async function getDefaultPrisma(): Promise<PrismaClient> {
  const mod = await import("../prisma");
  return mod.prisma;
}

function asMetaObject(
  value: Prisma.JsonValue | null | undefined
): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

function isUncertainOutcome(value: Prisma.JsonValue | null | undefined): boolean {
  return asMetaObject(value).deliveryOutcomeUncertain === true;
}

function extractSafeFirstName(fullName: string | null | undefined): string {
  if (!fullName) return "there";
  const cleaned = fullName.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  const firstToken = cleaned.split(" ")[0] ?? "";
  return firstToken.length > 0 ? firstToken.slice(0, 60) : "there";
}

function collectSecretsToRedact(env: EnvRecord): string[] {
  const secrets: string[] = [];
  for (const key of [
    "WHATSAPP_ACCESS_TOKEN",
    "WHATSAPP_APP_SECRET",
    "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
  ]) {
    const val = env[key]?.trim();
    if (val) secrets.push(val);
  }
  return secrets;
}

async function acquireWaIdLock(
  tx: Prisma.TransactionClient,
  waId: string
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`whatsapp:waid:${waId}`}))`;
}

function clampBatchSize(raw?: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return DEFAULT_RECOVERY_BATCH_SIZE;
  }
  return Math.max(1, Math.min(MAX_RECOVERY_BATCH_SIZE, Math.trunc(raw)));
}

function evaluateSecurityGateReason(params: {
  msg: {
    deliveryStatus: WhatsAppMessageStatus;
    metaMessageId: string | null;
    idempotencyKey: string | null;
    senderPhoneNumberId: string;
    messageType: WhatsAppMessageType;
    retryCount: number;
    maxAttempts: number;
    nextRetryAt: Date | null;
    metadataJson: Prisma.JsonValue | null;
  };
  expectedDeliveryStatus: WhatsAppMessageStatus;
  checkDueNextRetryAt: boolean;
  configuredPhoneNumberId: string;
  suppressionActive: boolean;
  consentStatus: WhatsAppConsentStatus | null;
  interestStatus: InterestStatus;
  conversation: {
    id: string;
    isActive: boolean;
    flowState: WhatsAppFlowState;
    customerWindowExpiresAt: Date | null;
  };
  now: Date;
}): string | null {
  const { msg, conversation, now } = params;

  if (msg.idempotencyKey?.startsWith("stop-ack:")) {
    return "STOP_ACK_NO_RETRY";
  }
  if (msg.metaMessageId !== null) {
    return "ALREADY_HAS_META_ID";
  }
  if (msg.deliveryStatus !== params.expectedDeliveryStatus) {
    return "MESSAGE_STATUS_CHANGED";
  }
  if (isUncertainOutcome(msg.metadataJson)) {
    return "UNCERTAIN_DELIVERY_NO_RETRY";
  }
  if (msg.retryCount >= msg.maxAttempts) {
    return "MAX_ATTEMPTS_REACHED";
  }
  if (
    params.checkDueNextRetryAt &&
    (!msg.nextRetryAt || msg.nextRetryAt.getTime() > now.getTime())
  ) {
    return "RETRY_NOT_DUE";
  }
  if (msg.senderPhoneNumberId !== params.configuredPhoneNumberId) {
    return "SENDER_PHONE_MISMATCH";
  }
  if (params.suppressionActive) {
    return "CUSTOMER_OPTED_OUT";
  }
  if (params.consentStatus !== WhatsAppConsentStatus.GRANTED) {
    return "CONSENT_NOT_GRANTED";
  }
  if (params.interestStatus !== InterestStatus.INTERESTED) {
    return "INTEREST_NOT_ACTIVE";
  }
  if (conversation.flowState === WhatsAppFlowState.OPTED_OUT) {
    return "CUSTOMER_OPTED_OUT";
  }
  if (conversation.flowState === WhatsAppFlowState.MANUAL_HANDOFF) {
    return "MANUAL_HANDOFF";
  }
  if (!conversation.isActive) {
    return "CONVERSATION_INACTIVE";
  }
  if (
    conversation.flowState === WhatsAppFlowState.FAILED &&
    msg.idempotencyKey !== `welcome:${conversation.id}`
  ) {
    return "CONVERSATION_FAILED";
  }
  if (
    msg.messageType === WhatsAppMessageType.TEXT &&
    (!conversation.customerWindowExpiresAt ||
      conversation.customerWindowExpiresAt.getTime() <= now.getTime())
  ) {
    return "CUSTOMER_WINDOW_EXPIRED";
  }

  return null;
}

/**
 * Executes one bounded, concurrency-safe WhatsApp recovery cycle across:
 * 1. Terminal conversation hygiene (MANUAL_HANDOFF, OPTED_OUT, inactive, stop-ack guard)
 * 2. Orphaned QUEUED message detection (process crash during Meta HTTP request)
 * 3. WELCOME_PENDING passive reconciliation & uncertain-delivery expiration
 * 4. Bounded retries for definitively rejected temporary failures with double pre-send gate
 */
export async function runWhatsAppRecoveryCycle(
  options: WhatsAppRecoveryOptions = {}
): Promise<WhatsAppRecoveryCycleReport> {
  const env = options.env ?? process.env;
  const nowFn = options.now ?? (() => new Date());
  const startedAtDate = nowFn();
  const batchSize = clampBatchSize(options.batchSize);
  const staleQueuedMs = options.staleQueuedMs ?? DEFAULT_STALE_QUEUED_MS;
  const uncertainExpiryMs =
    options.uncertainExpiryMs ?? DEFAULT_UNCERTAIN_EXPIRY_MS;
  const secretsToRedact = collectSecretsToRedact(env);

  const report: WhatsAppRecoveryCycleReport = {
    startedAt: startedAtDate.toISOString(),
    completedAt: startedAtDate.toISOString(),
    skippedRetriesBecauseDisabled: false,
    cancelledTerminalCount: 0,
    clearedStopAckScheduleCount: 0,
    orphanedQueuedCount: 0,
    welcomeAdvancedCount: 0,
    welcomeFailedCount: 0,
    uncertainExpiredCount: 0,
    claimedRetryCount: 0,
    cancelledPreRetryCount: 0,
    retriedSucceededCount: 0,
    retriedScheduledCount: 0,
    retriedUncertainCount: 0,
    retriedPermanentFailCount: 0,
    abortedAtPreFlightCount: 0,
  };

  const db = options.db ?? (await getDefaultPrisma());

  // -------------------------------------------------------------------------
  // Pass 1: Cancel pending automated messages on MANUAL_HANDOFF / OPTED_OUT /
  // inactive conversations, and clear any accidental schedule on stop-ack:*
  // -------------------------------------------------------------------------
  const terminalCandidates = await db.whatsAppMessage.findMany({
    where: {
      direction: WhatsAppMessageDirection.OUTBOUND,
      deliveryStatus: {
        in: [WhatsAppMessageStatus.QUEUED, WhatsAppMessageStatus.FAILED],
      },
      OR: [
        {
          idempotencyKey: { startsWith: "stop-ack:" },
          nextRetryAt: { not: null },
        },
        {
          conversation: {
            OR: [
              { flowState: WhatsAppFlowState.MANUAL_HANDOFF },
              { flowState: WhatsAppFlowState.OPTED_OUT },
              { isActive: false },
            ],
          },
        },
      ],
    },
    select: {
      id: true,
      recipientWaId: true,
      idempotencyKey: true,
    },
    orderBy: { createdAt: "asc" },
    take: batchSize,
  });

  if (terminalCandidates.length > 0) {
    const pass1Now = nowFn();
    await db.$transaction(async (tx) => {
      for (const candidate of terminalCandidates) {
        await acquireWaIdLock(tx, candidate.recipientWaId);
        const liveMsg = await tx.whatsAppMessage.findUnique({
          where: { id: candidate.id },
          select: {
            id: true,
            deliveryStatus: true,
            nextRetryAt: true,
            idempotencyKey: true,
            conversation: {
              select: {
                flowState: true,
                isActive: true,
              },
            },
          },
        });
        if (!liveMsg) continue;

        if (liveMsg.idempotencyKey?.startsWith("stop-ack:")) {
          if (liveMsg.nextRetryAt !== null) {
            await tx.whatsAppMessage.update({
              where: { id: liveMsg.id },
              data: { nextRetryAt: null },
            });
            report.clearedStopAckScheduleCount += 1;
          }
          continue;
        }

        if (
          liveMsg.deliveryStatus !== WhatsAppMessageStatus.QUEUED &&
          liveMsg.deliveryStatus !== WhatsAppMessageStatus.FAILED
        ) {
          continue;
        }

        const conv = liveMsg.conversation;
        if (
          conv.flowState === WhatsAppFlowState.MANUAL_HANDOFF ||
          conv.flowState === WhatsAppFlowState.OPTED_OUT ||
          !conv.isActive
        ) {
          const reason =
            conv.flowState === WhatsAppFlowState.MANUAL_HANDOFF
              ? "MANUAL_HANDOFF"
              : conv.flowState === WhatsAppFlowState.OPTED_OUT
                ? "CUSTOMER_OPTED_OUT"
                : "CONVERSATION_INACTIVE";

          await tx.whatsAppMessage.update({
            where: { id: liveMsg.id },
            data: {
              deliveryStatus: WhatsAppMessageStatus.CANCELLED,
              nextRetryAt: null,
              cancelledAt: pass1Now,
              cancellationReason: reason,
            },
          });
          report.cancelledTerminalCount += 1;
        }
      }
    });
  }

  // -------------------------------------------------------------------------
  // Pass 2: Recover orphaned QUEUED messages interrupted mid-HTTP request
  // -------------------------------------------------------------------------
  const staleNow = nowFn();
  const staleCutoff = new Date(staleNow.getTime() - staleQueuedMs);

  await db.$transaction(async (tx) => {
    const staleRows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM "WhatsAppMessage"
      WHERE "direction" = 'OUTBOUND'
        AND "deliveryStatus" = 'QUEUED'
        AND "metaMessageId" IS NULL
        AND "updatedAt" <= ${staleCutoff}
      ORDER BY "updatedAt" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    `;

    for (const row of staleRows) {
      const msg = await tx.whatsAppMessage.findUnique({
        where: { id: row.id },
        select: {
          id: true,
          recipientWaId: true,
          deliveryStatus: true,
          metaMessageId: true,
          idempotencyKey: true,
          metadataJson: true,
          conversation: {
            select: {
              flowState: true,
              isActive: true,
            },
          },
        },
      });
      if (!msg) continue;

      await acquireWaIdLock(tx, msg.recipientWaId);
      const rechecked = await tx.whatsAppMessage.findUnique({
        where: { id: msg.id },
        select: {
          deliveryStatus: true,
          metaMessageId: true,
          idempotencyKey: true,
          metadataJson: true,
          conversation: {
            select: {
              flowState: true,
              isActive: true,
            },
          },
        },
      });
      if (
        !rechecked ||
        rechecked.deliveryStatus !== WhatsAppMessageStatus.QUEUED ||
        rechecked.metaMessageId !== null
      ) {
        continue;
      }

      // Never leave interrupted message queued; mark uncertain FAILED (or CANCELLED if already terminal)
      if (
        !rechecked.idempotencyKey?.startsWith("stop-ack:") &&
        (rechecked.conversation.flowState === WhatsAppFlowState.MANUAL_HANDOFF ||
          rechecked.conversation.flowState === WhatsAppFlowState.OPTED_OUT ||
          !rechecked.conversation.isActive)
      ) {
        await tx.whatsAppMessage.update({
          where: { id: msg.id },
          data: {
            deliveryStatus: WhatsAppMessageStatus.CANCELLED,
            nextRetryAt: null,
            cancelledAt: staleNow,
            cancellationReason:
              rechecked.conversation.flowState ===
              WhatsAppFlowState.MANUAL_HANDOFF
                ? "MANUAL_HANDOFF"
                : "CUSTOMER_OPTED_OUT",
          },
        });
        report.cancelledTerminalCount += 1;
        continue;
      }

      const mergedMeta = {
        ...asMetaObject(rechecked.metadataJson),
        errorCategory: "INTERRUPTED_IN_FLIGHT",
        retryable: false,
        deliveryOutcomeUncertain: true,
        interruptedDetectedAt: staleNow.toISOString(),
      };

      await tx.whatsAppMessage.update({
        where: { id: msg.id },
        data: {
          deliveryStatus: WhatsAppMessageStatus.FAILED,
          failedAt: staleNow,
          metaErrorTitle: "INTERRUPTED_IN_FLIGHT",
          metaErrorMessage:
            "Outbound send was interrupted before Meta confirmation; delivery outcome is uncertain.",
          metadataJson: mergedMeta as Prisma.InputJsonValue,
          nextRetryAt: null,
        },
      });
      report.orphanedQueuedCount += 1;
    }
  });

  // -------------------------------------------------------------------------
  // Pass 3: Reconcile WELCOME_PENDING conversations & expire old uncertain attempts
  // -------------------------------------------------------------------------
  const welcomePendingConvs = await db.whatsAppConversation.findMany({
    where: {
      flowState: WhatsAppFlowState.WELCOME_PENDING,
      isActive: true,
    },
    select: {
      id: true,
      waId: true,
    },
    orderBy: { updatedAt: "asc" },
    take: batchSize,
  });

  if (welcomePendingConvs.length > 0) {
    const pass3Now = nowFn();
    const uncertainCutoff = new Date(pass3Now.getTime() - uncertainExpiryMs);

    for (const candidate of welcomePendingConvs) {
      await db.$transaction(async (tx) => {
        await acquireWaIdLock(tx, candidate.waId);

        const conv = await tx.whatsAppConversation.findUnique({
          where: { id: candidate.id },
          select: {
            id: true,
            customerRequirementId: true,
            waId: true,
            flowState: true,
            isActive: true,
            lastOutboundAt: true,
            customerRequirement: {
              select: {
                interestStatus: true,
                whatsappConsent: {
                  select: { status: true },
                },
              },
            },
          },
        });

        if (
          !conv ||
          !conv.isActive ||
          conv.flowState !== WhatsAppFlowState.WELCOME_PENDING
        ) {
          return;
        }

        const suppression = await tx.whatsAppSuppression.findUnique({
          where: { waId: conv.waId },
          select: { isActive: true },
        });
        const consentStatus =
          conv.customerRequirement.whatsappConsent?.status ?? null;

        if (
          suppression?.isActive ||
          consentStatus === WhatsAppConsentStatus.REVOKED
        ) {
          await tx.whatsAppConversation.update({
            where: { id: conv.id },
            data: {
              flowState: WhatsAppFlowState.OPTED_OUT,
              isActive: false,
              automationStoppedAt: pass3Now,
            },
          });
          await tx.whatsAppMessage.updateMany({
            where: {
              conversationId: conv.id,
              direction: WhatsAppMessageDirection.OUTBOUND,
              deliveryStatus: {
                in: [WhatsAppMessageStatus.QUEUED, WhatsAppMessageStatus.FAILED],
              },
            },
            data: {
              deliveryStatus: WhatsAppMessageStatus.CANCELLED,
              nextRetryAt: null,
              cancelledAt: pass3Now,
              cancellationReason: "CUSTOMER_OPTED_OUT",
            },
          });
          return;
        }

        const welcomeMsg = await tx.whatsAppMessage.findUnique({
          where: { idempotencyKey: `welcome:${conv.id}` },
          select: {
            id: true,
            deliveryStatus: true,
            sentAt: true,
            createdAt: true,
            retryCount: true,
            maxAttempts: true,
            nextRetryAt: true,
            metadataJson: true,
          },
        });

        if (!welcomeMsg) {
          return;
        }

        if (
          welcomeMsg.deliveryStatus === WhatsAppMessageStatus.ACCEPTED ||
          welcomeMsg.deliveryStatus === WhatsAppMessageStatus.SENT ||
          welcomeMsg.deliveryStatus === WhatsAppMessageStatus.DELIVERED ||
          welcomeMsg.deliveryStatus === WhatsAppMessageStatus.READ
        ) {
          await tx.whatsAppConversation.update({
            where: { id: conv.id },
            data: {
              flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
              lastOutboundAt: conv.lastOutboundAt ?? welcomeMsg.sentAt ?? pass3Now,
            },
          });
          report.welcomeAdvancedCount += 1;
          return;
        }

        if (welcomeMsg.deliveryStatus === WhatsAppMessageStatus.CANCELLED) {
          await tx.whatsAppConversation.update({
            where: { id: conv.id },
            data: { flowState: WhatsAppFlowState.FAILED },
          });
          report.welcomeFailedCount += 1;
          return;
        }

        if (welcomeMsg.deliveryStatus === WhatsAppMessageStatus.FAILED) {
          const uncertain = isUncertainOutcome(welcomeMsg.metadataJson);
          if (uncertain) {
            if (welcomeMsg.createdAt.getTime() <= uncertainCutoff.getTime()) {
              const expiredMeta = {
                ...asMetaObject(welcomeMsg.metadataJson),
                reconciliationExpired: true,
                reconciliationExpiredAt: pass3Now.toISOString(),
              };
              await tx.whatsAppMessage.update({
                where: { id: welcomeMsg.id },
                data: {
                  metadataJson: expiredMeta as Prisma.InputJsonValue,
                  nextRetryAt: null,
                },
              });
              await tx.whatsAppConversation.update({
                where: { id: conv.id },
                data: { flowState: WhatsAppFlowState.FAILED },
              });
              report.uncertainExpiredCount += 1;
              report.welcomeFailedCount += 1;
            }
            return;
          }

          if (
            welcomeMsg.nextRetryAt === null ||
            welcomeMsg.retryCount >= welcomeMsg.maxAttempts
          ) {
            await tx.whatsAppConversation.update({
              where: { id: conv.id },
              data: { flowState: WhatsAppFlowState.FAILED },
            });
            report.welcomeFailedCount += 1;
          }
        }
      });
    }
  }

  // -------------------------------------------------------------------------
  // Pass 4: Retry eligible definitively rejected temporary failures (3-Phase)
  // -------------------------------------------------------------------------
  let outboundConfig;
  try {
    outboundConfig = loadWhatsAppOutboundConfig(env);
  } catch (cfgErr) {
    const safeMsg = sanitizeErrorText(
      cfgErr instanceof Error ? cfgErr.message : String(cfgErr),
      secretsToRedact
    );
    console.error("WhatsApp recovery worker config error:", safeMsg);
    throw cfgErr;
  }

  if (!outboundConfig.enabled) {
    report.skippedRetriesBecauseDisabled = true;
    report.completedAt = nowFn().toISOString();
    return report;
  }

  const claimNow = nowFn();
  const claimedJobs: ClaimedRetryJob[] = [];

  await db.$transaction(async (tx) => {
    const dueIds = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM "WhatsAppMessage"
      WHERE "direction" = 'OUTBOUND'
        AND "deliveryStatus" = 'FAILED'
        AND "nextRetryAt" IS NOT NULL
        AND "nextRetryAt" <= ${claimNow}
        AND "retryCount" < "maxAttempts"
        AND "metaMessageId" IS NULL
        AND COALESCE(("metadataJson"->>'deliveryOutcomeUncertain')::boolean, false) = false
      ORDER BY "nextRetryAt" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    `;

    for (const row of dueIds) {
      const preRead = await tx.whatsAppMessage.findUnique({
        where: { id: row.id },
        select: { id: true, recipientWaId: true },
      });
      if (!preRead) continue;

      await acquireWaIdLock(tx, preRead.recipientWaId);

      const fullMsg = await tx.whatsAppMessage.findUnique({
        where: { id: preRead.id },
        select: {
          id: true,
          conversationId: true,
          customerRequirementId: true,
          senderPhoneNumberId: true,
          recipientWaId: true,
          messageType: true,
          idempotencyKey: true,
          bodyText: true,
          metaMessageId: true,
          deliveryStatus: true,
          retryCount: true,
          maxAttempts: true,
          nextRetryAt: true,
          metadataJson: true,
          conversation: {
            select: {
              id: true,
              isActive: true,
              flowState: true,
              customerWindowExpiresAt: true,
            },
          },
          customerRequirement: {
            select: {
              fullName: true,
              interestStatus: true,
              whatsappConsent: {
                select: { status: true },
              },
            },
          },
        },
      });
      if (!fullMsg) continue;

      const suppression = await tx.whatsAppSuppression.findUnique({
        where: { waId: fullMsg.recipientWaId },
        select: { isActive: true },
      });

      const rejectReason = evaluateSecurityGateReason({
        msg: fullMsg,
        expectedDeliveryStatus: WhatsAppMessageStatus.FAILED,
        checkDueNextRetryAt: true,
        configuredPhoneNumberId: outboundConfig.phoneNumberId,
        suppressionActive: suppression?.isActive === true,
        consentStatus: fullMsg.customerRequirement.whatsappConsent?.status ?? null,
        interestStatus: fullMsg.customerRequirement.interestStatus,
        conversation: fullMsg.conversation,
        now: claimNow,
      });

      if (rejectReason) {
        if (
          rejectReason === "STOP_ACK_NO_RETRY" ||
          rejectReason === "UNCERTAIN_DELIVERY_NO_RETRY" ||
          rejectReason === "MAX_ATTEMPTS_REACHED"
        ) {
          await tx.whatsAppMessage.update({
            where: { id: fullMsg.id },
            data: { nextRetryAt: null },
          });
          if (rejectReason === "STOP_ACK_NO_RETRY") {
            report.clearedStopAckScheduleCount += 1;
          }
        } else if (
          rejectReason === "CUSTOMER_OPTED_OUT" ||
          rejectReason === "CONSENT_NOT_GRANTED" ||
          rejectReason === "INTEREST_NOT_ACTIVE" ||
          rejectReason === "CONVERSATION_INACTIVE" ||
          rejectReason === "MANUAL_HANDOFF" ||
          rejectReason === "CONVERSATION_FAILED" ||
          rejectReason === "CUSTOMER_WINDOW_EXPIRED"
        ) {
          await tx.whatsAppMessage.update({
            where: { id: fullMsg.id },
            data: {
              deliveryStatus: WhatsAppMessageStatus.CANCELLED,
              nextRetryAt: null,
              cancelledAt: claimNow,
              cancellationReason: rejectReason,
            },
          });
          report.cancelledPreRetryCount += 1;
        }
        continue;
      }

      // Claim atomically as QUEUED with nextRetryAt cleared before releasing transaction
      await tx.whatsAppMessage.update({
        where: { id: fullMsg.id },
        data: {
          deliveryStatus: WhatsAppMessageStatus.QUEUED,
          nextRetryAt: null,
        },
      });

      claimedJobs.push({
        messageId: fullMsg.id,
        conversationId: fullMsg.conversationId,
        customerRequirementId: fullMsg.customerRequirementId,
        senderPhoneNumberId: fullMsg.senderPhoneNumberId,
        recipientWaId: fullMsg.recipientWaId,
        messageType: fullMsg.messageType,
        idempotencyKey: fullMsg.idempotencyKey,
        bodyText: fullMsg.bodyText,
        firstName: extractSafeFirstName(fullMsg.customerRequirement.fullName),
        retryCount: fullMsg.retryCount,
        maxAttempts: fullMsg.maxAttempts,
        existingMeta: asMetaObject(fullMsg.metadataJson),
      });
    }
  });

  report.claimedRetryCount = claimedJobs.length;
  if (claimedJobs.length === 0) {
    report.completedAt = nowFn().toISOString();
    return report;
  }

  const client =
    options.client ??
    createWhatsAppCloudApiClient(outboundConfig, {
      fetchImpl: options.fetchImpl,
    });

  for (const job of claimedJobs) {
    // Immediate Pre-Flight Re-Verification before external Meta HTTP request
    const preFlightNow = nowFn();
    const preFlightApproved = await db.$transaction(async (tx) => {
      await acquireWaIdLock(tx, job.recipientWaId);

      const liveMsg = await tx.whatsAppMessage.findUnique({
        where: { id: job.messageId },
        select: {
          id: true,
          senderPhoneNumberId: true,
          recipientWaId: true,
          messageType: true,
          idempotencyKey: true,
          metaMessageId: true,
          deliveryStatus: true,
          retryCount: true,
          maxAttempts: true,
          nextRetryAt: true,
          metadataJson: true,
          conversation: {
            select: {
              id: true,
              isActive: true,
              flowState: true,
              customerWindowExpiresAt: true,
            },
          },
          customerRequirement: {
            select: {
              interestStatus: true,
              whatsappConsent: {
                select: { status: true },
              },
            },
          },
        },
      });
      if (!liveMsg) return false;

      const suppression = await tx.whatsAppSuppression.findUnique({
        where: { waId: liveMsg.recipientWaId },
        select: { isActive: true },
      });

      const gateFailure = evaluateSecurityGateReason({
        msg: liveMsg,
        expectedDeliveryStatus: WhatsAppMessageStatus.QUEUED,
        checkDueNextRetryAt: false,
        configuredPhoneNumberId: outboundConfig.phoneNumberId,
        suppressionActive: suppression?.isActive === true,
        consentStatus: liveMsg.customerRequirement.whatsappConsent?.status ?? null,
        interestStatus: liveMsg.customerRequirement.interestStatus,
        conversation: liveMsg.conversation,
        now: preFlightNow,
      });

      if (gateFailure) {
        if (liveMsg.deliveryStatus === WhatsAppMessageStatus.QUEUED) {
          if (gateFailure === "STOP_ACK_NO_RETRY") {
            await tx.whatsAppMessage.update({
              where: { id: liveMsg.id },
              data: {
                deliveryStatus: WhatsAppMessageStatus.FAILED,
                nextRetryAt: null,
              },
            });
          } else {
            await tx.whatsAppMessage.update({
              where: { id: liveMsg.id },
              data: {
                deliveryStatus: WhatsAppMessageStatus.CANCELLED,
                nextRetryAt: null,
                cancelledAt: preFlightNow,
                cancellationReason: gateFailure,
              },
            });
          }
        }
        return false;
      }

      return true;
    });

    if (!preFlightApproved) {
      report.abortedAtPreFlightCount += 1;
      continue;
    }

    // Phase 2: Single Meta Graph API retry attempt outside DB transaction
    try {
      const sendResult =
        job.messageType === WhatsAppMessageType.TEMPLATE
          ? await client.sendTemplateMessage({
              toWaId: job.recipientWaId,
              templateName: outboundConfig.welcomeTemplateName,
              templateLanguage: outboundConfig.welcomeTemplateLang,
              bodyParameters: [job.firstName],
              buttonPayloads: [
                { index: 0, payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES },
                { index: 1, payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO },
              ],
            })
          : await client.sendTextMessage({
              toWaId: job.recipientWaId,
              body: job.bodyText ?? "",
            });

      // Phase 3a: Finalize accepted WAMID and advance conversation state
      const sentAt = nowFn();
      await db.$transaction(async (tx) => {
        await acquireWaIdLock(tx, job.recipientWaId);

        await tx.whatsAppMessage.update({
          where: { id: job.messageId },
          data: {
            metaMessageId: sendResult.metaMessageId,
            deliveryStatus: WhatsAppMessageStatus.ACCEPTED,
            sentAt,
            nextRetryAt: null,
            metaErrorCode: null,
            metaErrorTitle: null,
            metaErrorMessage: null,
          },
        });

        const liveConv = await tx.whatsAppConversation.findUnique({
          where: { id: job.conversationId },
          select: { flowState: true, isActive: true, finalThankYouSentAt: true },
        });
        if (
          liveConv &&
          liveConv.isActive &&
          liveConv.flowState !== WhatsAppFlowState.OPTED_OUT &&
          liveConv.flowState !== WhatsAppFlowState.MANUAL_HANDOFF
        ) {
          const convUpdate: Prisma.WhatsAppConversationUpdateInput = {
            lastOutboundAt: sentAt,
          };
          if (
            job.idempotencyKey === `welcome:${job.conversationId}` &&
            (liveConv.flowState === WhatsAppFlowState.WELCOME_PENDING ||
              liveConv.flowState === WhatsAppFlowState.FAILED)
          ) {
            convUpdate.flowState =
              WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE;
          } else if (
            job.idempotencyKey === `final-thank-you:${job.conversationId}` &&
            !liveConv.finalThankYouSentAt
          ) {
            convUpdate.finalThankYouSentAt = sentAt;
          }

          await tx.whatsAppConversation.update({
            where: { id: job.conversationId },
            data: convUpdate,
          });
        }
      });

      report.retriedSucceededCount += 1;
    } catch (retryErr) {
      const failedAt = nowFn();
      const apiErr =
        retryErr instanceof WhatsAppApiError
          ? retryErr
          : new WhatsAppApiError({
              category:
                retryErr instanceof WhatsAppConfigError
                  ? "AUTHENTICATION_ERROR"
                  : "NETWORK_ERROR",
              message:
                retryErr instanceof Error
                  ? retryErr.message
                  : "Unexpected error during WhatsApp retry attempt.",
              retryable: false,
              deliveryOutcomeUncertain: !(retryErr instanceof WhatsAppConfigError),
              secretsToRedact,
            });

      const nextRetryCount = job.retryCount + 1;
      const nextRetryAt = computeNextWhatsAppRetryAt({
        retryable: apiErr.retryable,
        deliveryOutcomeUncertain: apiErr.deliveryOutcomeUncertain,
        nextRetryCount,
        maxAttempts: job.maxAttempts,
        retryAfterSeconds: apiErr.retryAfterSeconds,
        now: failedAt,
        randomFn: options.randomFn,
        isStopAck: job.idempotencyKey?.startsWith("stop-ack:") ?? false,
      });

      console.error(
        `WhatsApp recovery retry failed for ${maskPhoneForLogs(job.recipientWaId)} (msg ${job.messageId}):`,
        sanitizeErrorText(apiErr.message, secretsToRedact)
      );

      await db.$transaction(async (tx) => {
        await acquireWaIdLock(tx, job.recipientWaId);

        const updatedMeta = {
          ...job.existingMeta,
          errorCategory: apiErr.category,
          retryable: apiErr.retryable,
          deliveryOutcomeUncertain: apiErr.deliveryOutcomeUncertain,
          ...(apiErr.fbtraceId ? { fbtraceId: apiErr.fbtraceId } : {}),
          ...(apiErr.retryAfterSeconds !== null
            ? { retryAfterSeconds: apiErr.retryAfterSeconds }
            : {}),
        };

        await tx.whatsAppMessage.update({
          where: { id: job.messageId },
          data: {
            deliveryStatus: WhatsAppMessageStatus.FAILED,
            failedAt,
            metaErrorCode: apiErr.metaErrorCode,
            metaErrorTitle: apiErr.metaErrorTitle ?? apiErr.category,
            metaErrorMessage: apiErr.metaErrorMessage ?? apiErr.message,
            metadataJson: updatedMeta as Prisma.InputJsonValue,
            retryCount: { increment: 1 },
            nextRetryAt,
          },
        });

        if (
          job.idempotencyKey === `welcome:${job.conversationId}` &&
          !apiErr.deliveryOutcomeUncertain &&
          nextRetryAt === null
        ) {
          const liveConv = await tx.whatsAppConversation.findUnique({
            where: { id: job.conversationId },
            select: { flowState: true },
          });
          if (
            liveConv &&
            liveConv.flowState !== WhatsAppFlowState.OPTED_OUT &&
            liveConv.flowState !== WhatsAppFlowState.MANUAL_HANDOFF
          ) {
            await tx.whatsAppConversation.update({
              where: { id: job.conversationId },
              data: { flowState: WhatsAppFlowState.FAILED },
            });
          }
        }
      });

      if (apiErr.deliveryOutcomeUncertain) {
        report.retriedUncertainCount += 1;
      } else if (nextRetryAt !== null) {
        report.retriedScheduledCount += 1;
      } else {
        report.retriedPermanentFailCount += 1;
      }
    }
  }

  report.completedAt = nowFn().toISOString();
  return report;
}

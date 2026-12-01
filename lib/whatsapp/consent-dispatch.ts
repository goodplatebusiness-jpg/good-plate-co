import {
  InterestStatus,
  Prisma,
  RoleName,
  WhatsAppConsentEventType,
  WhatsAppConsentSource,
  WhatsAppConsentStatus,
  WhatsAppFlowState,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
  WhatsAppMessageType,
  type PrismaClient,
} from "../../app/generated/prisma/client.ts";
import {
  authorizeRequirementActorForRecord,
  validateRequirementActorPreCheck,
} from "../auth/requirement-actor.ts";
import type {
  AuthenticatedContext,
  RequirementClaimCookiePayload,
} from "../auth/session.ts";
import {
  DEFAULT_WHATSAPP_CONSENT_POLICY_VERSION,
  WHATSAPP_CONSENT_WORDING,
  type ValidatedWhatsAppConsentInput,
} from "../validation/whatsapp-consent.ts";
import {
  createWhatsAppCloudApiClient,
  type WhatsAppCloudApiClient,
} from "./client.ts";
import {
  loadWhatsAppOutboundConfig,
  type EnvRecord,
  type WhatsAppEnabledOutboundConfig,
} from "./config.ts";
import {
  DEFAULT_WHATSAPP_MAX_ATTEMPTS,
  WhatsAppApiError,
  computeNextWhatsAppRetryAt,
} from "./errors.ts";
import {
  WHATSAPP_BUTTON_PAYLOADS,
  loadWhatsAppMessageConfig,
  renderWhatsAppMessageTemplate,
} from "./message-config.ts";
import { e164ToWaId, normalizeRecipientPhoneForWhatsApp } from "./phone.ts";

export type WhatsAppWelcomeDispatchStatus =
  | "DEFERRED_AWAITING_INTEREST"
  | "DISABLED"
  | "BLOCKED_SUPPRESSED"
  | "DISPATCHED"
  | "ALREADY_SENT"
  | "IN_PROGRESS"
  | "FAILED"
  | "UNCERTAIN_TIMEOUT";

export interface SerializedWhatsAppDispatchSummary {
  status: WhatsAppWelcomeDispatchStatus;
  conversationId: string | null;
  attemptNumber: number | null;
  messageId: string | null;
  deliveryOutcomeUncertain: boolean;
}

export interface SubmitWhatsAppConsentResult {
  httpStatus: 200 | 201;
  body: {
    success: true;
    requirementId: string;
    duplicate: boolean;
    consent: {
      status: WhatsAppConsentStatus;
      consentedAt: string;
      consentSource: WhatsAppConsentSource;
      policyVersion: string;
    };
    dispatch: SerializedWhatsAppDispatchSummary;
  };
}

export class WhatsAppConsentServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "WhatsAppConsentServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getDefaultPrisma(): Promise<PrismaClient> {
  const mod = await import("../prisma");
  return mod.prisma;
}

function extractSafeFirstName(fullName: string): string {
  const cleaned = fullName.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  const firstToken = cleaned.split(" ")[0] ?? "";
  if (firstToken.length === 0) {
    return "there";
  }
  return firstToken.slice(0, 60);
}

function resolveWaIdFromRequirement(
  phoneNormalized: string | null,
  rawPhone: string
): { phoneNormalized: string; waId: string } {
  if (phoneNormalized) {
    return {
      phoneNormalized,
      waId: e164ToWaId(phoneNormalized),
    };
  }
  const normalized = normalizeRecipientPhoneForWhatsApp(rawPhone);
  if (!normalized.ok) {
    throw new WhatsAppConsentServiceError(
      422,
      "INVALID_RECIPIENT_PHONE",
      "The phone number on this requirement cannot be normalized for WhatsApp."
    );
  }
  return {
    phoneNormalized: normalized.data.phoneNormalized,
    waId: normalized.data.waId,
  };
}

interface AuthorizedRequirementRecord {
  id: string;
  userId: string | null;
  fullName: string;
  phone: string;
  phoneNormalized: string | null;
  interestStatus: InterestStatus;
}

/**
 * Strictly authorizes WhatsApp consent submission:
 * - Rejects ALL staff roles (ADMIN, MANAGER, CUSTOMER_SUPPORT, KITCHEN, DELIVERY).
 * - Authenticated CUSTOMER requires ACTIVE status, exclusive CUSTOMER role,
 *   verified email or phone, and exact userId match (or valid claimToken for unlinked rows).
 * - Never falls back to unverified email matching or unsafe account linking.
 * - Anonymous visitors require a valid claimToken matching claimTokenHash via timingSafeEqual.
 */
async function authorizeWhatsAppConsentActor(params: {
  db: PrismaClient;
  requirementId: string;
  explicitClaimToken?: string;
  cookieClaim?: RequirementClaimCookiePayload | null;
  auth: AuthenticatedContext | null;
}): Promise<AuthorizedRequirementRecord> {
  const { db, requirementId, explicitClaimToken, cookieClaim, auth } = params;

  const preCheck = validateRequirementActorPreCheck({
    auth,
    requirementId,
    explicitClaimToken,
    cookieClaim,
    action: "whatsapp_consent",
  });
  if (!preCheck.ok) {
    throw new WhatsAppConsentServiceError(
      preCheck.status,
      preCheck.code,
      preCheck.message
    );
  }

  const record = await db.customerRequirement.findUnique({
    where: { id: requirementId },
    select: {
      id: true,
      userId: true,
      claimTokenHash: true,
      fullName: true,
      phone: true,
      phoneNormalized: true,
      interestStatus: true,
    },
  });

  const authCheck = authorizeRequirementActorForRecord({
    auth,
    requirementId,
    explicitClaimToken,
    cookieClaim,
    record,
    action: "whatsapp_consent",
  });
  if (!authCheck.ok) {
    throw new WhatsAppConsentServiceError(
      authCheck.status,
      authCheck.code,
      authCheck.message
    );
  }

  if (!record) {
    throw new WhatsAppConsentServiceError(
      403,
      "INVALID_REQUIREMENT_CLAIM",
      "You are not authorized to grant WhatsApp consent for this requirement."
    );
  }

  return record;
}

async function acquireRequirementAndWaIdLocks(
  tx: Prisma.TransactionClient,
  requirementId: string,
  waId: string
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`whatsapp:req:${requirementId}`}))`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`whatsapp:waid:${waId}`}))`;
}

function classifyExistingWelcomeMessageStatus(msg: {
  id: string;
  deliveryStatus: WhatsAppMessageStatus;
  metadataJson: Prisma.JsonValue | null;
}): {
  status: "IN_PROGRESS" | "ALREADY_SENT" | "UNCERTAIN_TIMEOUT" | "FAILED";
  deliveryOutcomeUncertain: boolean;
} {
  if (msg.deliveryStatus === WhatsAppMessageStatus.QUEUED) {
    return { status: "IN_PROGRESS", deliveryOutcomeUncertain: false };
  }

  if (
    msg.deliveryStatus === WhatsAppMessageStatus.ACCEPTED ||
    msg.deliveryStatus === WhatsAppMessageStatus.SENT ||
    msg.deliveryStatus === WhatsAppMessageStatus.DELIVERED ||
    msg.deliveryStatus === WhatsAppMessageStatus.READ
  ) {
    return { status: "ALREADY_SENT", deliveryOutcomeUncertain: false };
  }

  const meta =
    msg.metadataJson &&
    typeof msg.metadataJson === "object" &&
    !Array.isArray(msg.metadataJson)
      ? (msg.metadataJson as Record<string, unknown>)
      : null;
  if (meta?.deliveryOutcomeUncertain === true) {
    return { status: "UNCERTAIN_TIMEOUT", deliveryOutcomeUncertain: true };
  }

  return { status: "FAILED", deliveryOutcomeUncertain: false };
}

type PreparedWelcomeDispatch =
  | {
      kind: "NO_OP";
      hasGrantedConsent: boolean;
      summary: SerializedWhatsAppDispatchSummary;
    }
  | {
      kind: "READY";
      outboundConfig: WhatsAppEnabledOutboundConfig;
      conversationId: string;
      attemptNumber: number;
      messageId: string;
      waId: string;
      firstName: string;
    };

export interface DispatchDependencies {
  db?: PrismaClient;
  env?: EnvRecord;
  client?: WhatsAppCloudApiClient;
  fetchImpl?: typeof fetch;
}

/**
 * Coordinates Phase 1 (DB reservation), Phase 2 (single Meta HTTP attempt outside DB tx),
 * and Phase 3 (atomic status finalization) when BOTH valid GRANTED consent and
 * CustomerRequirement.interestStatus === INTERESTED are satisfied.
 */
export async function tryDispatchWhatsAppWelcomeForRequirement(
  params: {
    requirementId: string;
    auth: AuthenticatedContext | null;
    explicitClaimToken?: string;
    cookieClaim?: RequirementClaimCookiePayload | null;
  } & DispatchDependencies
): Promise<{
  hasGrantedConsent: boolean;
  summary: SerializedWhatsAppDispatchSummary;
}> {
  const preCheck = validateRequirementActorPreCheck({
    auth: params.auth,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim,
    action: "whatsapp_dispatch",
  });
  if (!preCheck.ok) {
    throw new WhatsAppConsentServiceError(
      preCheck.status,
      preCheck.code,
      preCheck.message
    );
  }

  const db = params.db ?? (await getDefaultPrisma());
  const env = params.env ?? process.env;
  const outboundConfig = loadWhatsAppOutboundConfig(env);
  const messageConfig = loadWhatsAppMessageConfig(env);

  const initialReq = await db.customerRequirement.findUnique({
    where: { id: params.requirementId },
    select: {
      id: true,
      userId: true,
      claimTokenHash: true,
      phone: true,
      phoneNormalized: true,
    },
  });

  const initialAuthCheck = authorizeRequirementActorForRecord({
    auth: params.auth,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim,
    record: initialReq,
    action: "whatsapp_dispatch",
  });
  if (!initialAuthCheck.ok) {
    throw new WhatsAppConsentServiceError(
      initialAuthCheck.status,
      initialAuthCheck.code,
      initialAuthCheck.message
    );
  }

  if (!initialReq) {
    throw new WhatsAppConsentServiceError(
      403,
      "INVALID_REQUIREMENT_CLAIM",
      "You are not authorized to dispatch WhatsApp messages for this requirement."
    );
  }

  const { waId } = resolveWaIdFromRequirement(
    initialReq.phoneNormalized,
    initialReq.phone
  );

  // Phase 1: Atomic reservation inside transaction (never holds lock during HTTP call)
  const prepared: PreparedWelcomeDispatch = await db.$transaction(async (tx) => {
    await acquireRequirementAndWaIdLocks(tx, params.requirementId, waId);

    const req = await tx.customerRequirement.findUnique({
      where: { id: params.requirementId },
      select: {
        id: true,
        userId: true,
        claimTokenHash: true,
        fullName: true,
        interestStatus: true,
      },
    });

    const lockedAuthCheck = authorizeRequirementActorForRecord({
      auth: params.auth,
      requirementId: params.requirementId,
      explicitClaimToken: params.explicitClaimToken,
      cookieClaim: params.cookieClaim,
      record: req,
      action: "whatsapp_dispatch",
    });
    if (!lockedAuthCheck.ok) {
      throw new WhatsAppConsentServiceError(
        lockedAuthCheck.status,
        lockedAuthCheck.code,
        lockedAuthCheck.message
      );
    }

    if (!req) {
      throw new WhatsAppConsentServiceError(
        403,
        "INVALID_REQUIREMENT_CLAIM",
        "You are not authorized to dispatch WhatsApp messages for this requirement."
      );
    }

    const consent = await tx.whatsAppConsent.findUnique({
      where: { customerRequirementId: req.id },
      select: {
        id: true,
        status: true,
      },
    });

    const hasGrantedConsent = consent?.status === WhatsAppConsentStatus.GRANTED;
    if (!hasGrantedConsent || req.interestStatus !== InterestStatus.INTERESTED) {
      return {
        kind: "NO_OP",
        hasGrantedConsent,
        summary: {
          status: "DEFERRED_AWAITING_INTEREST",
          conversationId: null,
          attemptNumber: null,
          messageId: null,
          deliveryOutcomeUncertain: false,
        },
      };
    }

    const suppression = await tx.whatsAppSuppression.findUnique({
      where: { waId },
      select: { isActive: true },
    });
    if (suppression?.isActive) {
      return {
        kind: "NO_OP",
        hasGrantedConsent: true,
        summary: {
          status: "BLOCKED_SUPPRESSED",
          conversationId: null,
          attemptNumber: null,
          messageId: null,
          deliveryOutcomeUncertain: false,
        },
      };
    }

    if (!outboundConfig.enabled) {
      return {
        kind: "NO_OP",
        hasGrantedConsent: true,
        summary: {
          status: "DISABLED",
          conversationId: null,
          attemptNumber: null,
          messageId: null,
          deliveryOutcomeUncertain: false,
        },
      };
    }

    const latestGrantEvent = await tx.whatsAppConsentEvent.findFirst({
      where: {
        whatsAppConsentId: consent.id,
        eventType: {
          in: [
            WhatsAppConsentEventType.CONSENT_GRANTED,
            WhatsAppConsentEventType.CONSENT_REGRANTED,
          ],
        },
      },
      orderBy: [{ eventTimestamp: "desc" }, { createdAt: "desc" }],
      select: { id: true },
    });

    if (!latestGrantEvent) {
      throw new WhatsAppConsentServiceError(
        500,
        "CONSENT_HISTORY_MISSING",
        "WhatsApp consent event history could not be located."
      );
    }

    // Check if this consentEventId already spawned a conversation on this sender,
    // or if an active conversation already exists for this requirement + sender
    const existingConv =
      (await tx.whatsAppConversation.findUnique({
        where: {
          consentEventId_phoneNumberId: {
            consentEventId: latestGrantEvent.id,
            phoneNumberId: outboundConfig.phoneNumberId,
          },
        },
        select: {
          id: true,
          attemptNumber: true,
        },
      })) ??
      (await tx.whatsAppConversation.findFirst({
        where: {
          customerRequirementId: req.id,
          phoneNumberId: outboundConfig.phoneNumberId,
          isActive: true,
        },
        select: {
          id: true,
          attemptNumber: true,
        },
      }));

    if (existingConv) {
      const existingWelcome = await tx.whatsAppMessage.findUnique({
        where: { idempotencyKey: `welcome:${existingConv.id}` },
        select: {
          id: true,
          deliveryStatus: true,
          metadataJson: true,
        },
      });

      if (existingWelcome) {
        const classified = classifyExistingWelcomeMessageStatus(existingWelcome);
        return {
          kind: "NO_OP",
          hasGrantedConsent: true,
          summary: {
            status: classified.status,
            conversationId: existingConv.id,
            attemptNumber: existingConv.attemptNumber,
            messageId: existingWelcome.id,
            deliveryOutcomeUncertain: classified.deliveryOutcomeUncertain,
          },
        };
      }

      return {
        kind: "NO_OP",
        hasGrantedConsent: true,
        summary: {
          status: "IN_PROGRESS",
          conversationId: existingConv.id,
          attemptNumber: existingConv.attemptNumber,
          messageId: null,
          deliveryOutcomeUncertain: false,
        },
      };
    }

    // Deactivate any other active conversation on (phoneNumberId, waId) and cancel its pending retries
    const now = new Date();
    const activeSameSenderAndWaId = await tx.whatsAppConversation.findMany({
      where: {
        phoneNumberId: outboundConfig.phoneNumberId,
        waId,
        isActive: true,
      },
      select: { id: true },
    });

    if (activeSameSenderAndWaId.length > 0) {
      const staleConvIds = activeSameSenderAndWaId.map((c) => c.id);
      await tx.whatsAppConversation.updateMany({
        where: { id: { in: staleConvIds } },
        data: {
          isActive: false,
          automationStoppedAt: now,
        },
      });
      await tx.whatsAppMessage.updateMany({
        where: {
          conversationId: { in: staleConvIds },
          deliveryStatus: {
            in: [WhatsAppMessageStatus.QUEUED, WhatsAppMessageStatus.FAILED],
          },
        },
        data: {
          deliveryStatus: WhatsAppMessageStatus.CANCELLED,
          nextRetryAt: null,
          cancelledAt: now,
          cancellationReason: "CONVERSATION_SUPERSEDED",
        },
      });
    }

    const maxAttemptAgg = await tx.whatsAppConversation.aggregate({
      where: {
        customerRequirementId: req.id,
        phoneNumberId: outboundConfig.phoneNumberId,
      },
      _max: { attemptNumber: true },
    });
    const nextAttemptNumber = (maxAttemptAgg._max.attemptNumber ?? 0) + 1;

    const createdConv = await tx.whatsAppConversation.create({
      data: {
        customerRequirementId: req.id,
        userId: req.userId,
        phoneNumberId: outboundConfig.phoneNumberId,
        waId,
        attemptNumber: nextAttemptNumber,
        consentEventId: latestGrantEvent.id,
        flowState: WhatsAppFlowState.WELCOME_PENDING,
        isActive: true,
      },
      select: {
        id: true,
        attemptNumber: true,
      },
    });

    const firstName = extractSafeFirstName(req.fullName);
    const bodyPreview = renderWhatsAppMessageTemplate(
      messageConfig.welcomePreview,
      { firstName }
    );

    const createdMsg = await tx.whatsAppMessage.create({
      data: {
        conversationId: createdConv.id,
        customerRequirementId: req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEMPLATE,
        idempotencyKey: `welcome:${createdConv.id}`,
        senderPhoneNumberId: outboundConfig.phoneNumberId,
        recipientWaId: waId,
        templateName: outboundConfig.welcomeTemplateName,
        templateLanguage: outboundConfig.welcomeTemplateLang,
        bodyText: bodyPreview,
        deliveryStatus: WhatsAppMessageStatus.QUEUED,
        nextRetryAt: null,
      },
      select: { id: true },
    });

    return {
      kind: "READY",
      outboundConfig,
      conversationId: createdConv.id,
      attemptNumber: createdConv.attemptNumber,
      messageId: createdMsg.id,
      waId,
      firstName,
    };
  });

  if (prepared.kind === "NO_OP") {
    return {
      hasGrantedConsent: prepared.hasGrantedConsent,
      summary: prepared.summary,
    };
  }

  // Phase 2: Single Meta Graph API attempt outside any DB transaction (no automatic retries)
  const client =
    params.client ??
    createWhatsAppCloudApiClient(prepared.outboundConfig, {
      fetchImpl: params.fetchImpl,
    });

  try {
    const sendResult = await client.sendTemplateMessage({
      toWaId: prepared.waId,
      templateName: prepared.outboundConfig.welcomeTemplateName,
      templateLanguage: prepared.outboundConfig.welcomeTemplateLang,
      bodyParameters: [prepared.firstName],
      buttonPayloads: [
        { index: 0, payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES },
        { index: 1, payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO },
      ],
    });

    // Phase 3a: Persist accepted WAMID & advance conversation state
    const sentAt = new Date();
    await db.$transaction(async (tx) => {
      await tx.whatsAppMessage.update({
        where: { id: prepared.messageId },
        data: {
          metaMessageId: sendResult.metaMessageId,
          deliveryStatus: WhatsAppMessageStatus.ACCEPTED,
          sentAt,
          nextRetryAt: null,
        },
      });
      await tx.whatsAppConversation.update({
        where: { id: prepared.conversationId },
        data: {
          flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
          lastOutboundAt: sentAt,
        },
      });
    });

    return {
      hasGrantedConsent: true,
      summary: {
        status: "DISPATCHED",
        conversationId: prepared.conversationId,
        attemptNumber: prepared.attemptNumber,
        messageId: prepared.messageId,
        deliveryOutcomeUncertain: false,
      },
    };
  } catch (err) {
    const failedAt = new Date();
    const apiErr =
      err instanceof WhatsAppApiError
        ? err
        : new WhatsAppApiError({
            category: "NETWORK_ERROR",
            message:
              err instanceof Error
                ? err.message
                : "Unexpected error during Meta WhatsApp dispatch.",
            retryable: false,
            deliveryOutcomeUncertain: true,
            secretsToRedact: [prepared.outboundConfig.accessToken],
          });

    const nextRetryAt = computeNextWhatsAppRetryAt({
      retryable: apiErr.retryable,
      deliveryOutcomeUncertain: apiErr.deliveryOutcomeUncertain,
      nextRetryCount: 1,
      maxAttempts: DEFAULT_WHATSAPP_MAX_ATTEMPTS,
      retryAfterSeconds: apiErr.retryAfterSeconds,
      now: failedAt,
    });

    // Phase 3b/3c: Record sanitized failure; timeouts preserve uncertain outcome and never auto-resend;
    // keep WELCOME_PENDING while retries remain or delivery is uncertain, move to FAILED only on permanent failure
    await db.$transaction(async (tx) => {
      await tx.whatsAppMessage.update({
        where: { id: prepared.messageId },
        data: {
          deliveryStatus: WhatsAppMessageStatus.FAILED,
          failedAt,
          metaErrorCode: apiErr.metaErrorCode,
          metaErrorTitle: apiErr.metaErrorTitle ?? apiErr.category,
          metaErrorMessage: apiErr.metaErrorMessage ?? apiErr.message,
          metadataJson: {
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

      if (!apiErr.deliveryOutcomeUncertain && nextRetryAt === null) {
        await tx.whatsAppConversation.update({
          where: { id: prepared.conversationId },
          data: {
            flowState: WhatsAppFlowState.FAILED,
          },
        });
      }
    });

    return {
      hasGrantedConsent: true,
      summary: {
        status: apiErr.deliveryOutcomeUncertain
          ? "UNCERTAIN_TIMEOUT"
          : "FAILED",
        conversationId: prepared.conversationId,
        attemptNumber: prepared.attemptNumber,
        messageId: prepared.messageId,
        deliveryOutcomeUncertain: apiErr.deliveryOutcomeUncertain,
      },
    };
  }
}

/**
 * Helper invoked from PATCH /api/customer-requirements/[id]/interest when
 * interestStatus transitions to INTERESTED. Returns null immediately if no
 * granted WhatsAppConsent exists (preserving zero side effects for non-consented leads).
 */
export async function tryDispatchWhatsAppWelcomeIfConsented(
  params: {
    requirementId: string;
    auth: AuthenticatedContext | null;
    explicitClaimToken?: string;
    cookieClaim?: RequirementClaimCookiePayload | null;
  } & DispatchDependencies
): Promise<SerializedWhatsAppDispatchSummary | null> {
  const preCheck = validateRequirementActorPreCheck({
    auth: params.auth,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim,
    action: "whatsapp_dispatch",
  });
  if (!preCheck.ok) {
    throw new WhatsAppConsentServiceError(
      preCheck.status,
      preCheck.code,
      preCheck.message
    );
  }

  const db = params.db ?? (await getDefaultPrisma());
  const record = await db.customerRequirement.findUnique({
    where: { id: params.requirementId },
    select: {
      id: true,
      userId: true,
      claimTokenHash: true,
    },
  });

  const authCheck = authorizeRequirementActorForRecord({
    auth: params.auth,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim,
    record,
    action: "whatsapp_dispatch",
  });
  if (!authCheck.ok) {
    throw new WhatsAppConsentServiceError(
      authCheck.status,
      authCheck.code,
      authCheck.message
    );
  }

  const existingConsent = await db.whatsAppConsent.findUnique({
    where: { customerRequirementId: params.requirementId },
    select: { status: true },
  });

  if (existingConsent?.status !== WhatsAppConsentStatus.GRANTED) {
    return null;
  }

  const result = await tryDispatchWhatsAppWelcomeForRequirement({
    requirementId: params.requirementId,
    auth: params.auth,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim,
    db,
    env: params.env,
    client: params.client,
    fetchImpl: params.fetchImpl,
  });

  if (!result.hasGrantedConsent) {
    return null;
  }

  return result.summary;
}

/**
 * Records explicit WhatsApp contact consent (plus immutable WhatsAppConsentEvent
 * and AuditLog) and dispatches the welcome template ONLY if interestStatus is already
 * INTERESTED. When interestStatus is PENDING or NOT_INTERESTED, returns HTTP 201
 * with dispatch.status = "DEFERRED_AWAITING_INTEREST" and sends zero WhatsApp messages.
 */
export async function submitWhatsAppConsent(
  params: {
    requirementId: string;
    input: ValidatedWhatsAppConsentInput;
    explicitClaimToken?: string;
    cookieClaim?: RequirementClaimCookiePayload | null;
    auth: AuthenticatedContext | null;
    ipAddress: string;
    userAgent: string | null;
  } & DispatchDependencies
): Promise<SubmitWhatsAppConsentResult> {
  const db = params.db ?? (await getDefaultPrisma());
  const env = params.env ?? process.env;

  // Validate enabled outbound config upfront (fails closed if WHATSAPP_ENABLED="true" with invalid config)
  const outboundConfig = loadWhatsAppOutboundConfig(env);
  const policyVersion = outboundConfig.enabled
    ? outboundConfig.consentPolicyVersion
    : env.WHATSAPP_CONSENT_POLICY_VERSION?.trim() ||
      DEFAULT_WHATSAPP_CONSENT_POLICY_VERSION;

  const authorizedReq = await authorizeWhatsAppConsentActor({
    db,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken ?? params.input.claimToken,
    cookieClaim: params.cookieClaim,
    auth: params.auth,
  });

  const { phoneNormalized, waId } = resolveWaIdFromRequirement(
    authorizedReq.phoneNormalized,
    authorizedReq.phone
  );

  const consentSource = WhatsAppConsentSource[params.input.consentSource];
  const sanitizedUserAgent = params.userAgent
    ? params.userAgent.trim().slice(0, 512)
    : null;

  const persistedConsent = await db.$transaction(async (tx) => {
    await acquireRequirementAndWaIdLocks(tx, authorizedReq.id, waId);

    const suppression = await tx.whatsAppSuppression.findUnique({
      where: { waId },
      select: {
        id: true,
        isActive: true,
      },
    });

    if (suppression?.isActive && !params.input.reconsent) {
      throw new WhatsAppConsentServiceError(
        409,
        "WHATSAPP_RECIPIENT_SUPPRESSED",
        "This WhatsApp number is currently opted out. Explicit re-consent is required."
      );
    }

    const existingConsent = await tx.whatsAppConsent.findUnique({
      where: { customerRequirementId: authorizedReq.id },
      select: {
        id: true,
        status: true,
        consentedAt: true,
        consentSource: true,
        policyVersion: true,
      },
    });

    if (
      existingConsent?.status === WhatsAppConsentStatus.GRANTED &&
      !suppression?.isActive
    ) {
      return {
        consentCreated: false,
        consent: {
          status: existingConsent.status,
          consentedAt: existingConsent.consentedAt,
          consentSource: existingConsent.consentSource,
          policyVersion: existingConsent.policyVersion,
        },
        interestStatus: authorizedReq.interestStatus,
      };
    }

    const now = new Date();
    const eventType = existingConsent
      ? WhatsAppConsentEventType.CONSENT_REGRANTED
      : WhatsAppConsentEventType.CONSENT_GRANTED;

    const upsertedConsent = await tx.whatsAppConsent.upsert({
      where: { customerRequirementId: authorizedReq.id },
      update: {
        phoneNormalized,
        waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: now,
        revokedAt: null,
        consentSource,
        policyVersion,
        consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
        revocationSource: null,
        revocationReason: null,
        ipAddress: params.ipAddress,
        userAgent: sanitizedUserAgent,
      },
      create: {
        customerRequirementId: authorizedReq.id,
        phoneNormalized,
        waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: now,
        consentSource,
        policyVersion,
        consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
        ipAddress: params.ipAddress,
        userAgent: sanitizedUserAgent,
      },
      select: {
        id: true,
        status: true,
        consentedAt: true,
        consentSource: true,
        policyVersion: true,
      },
    });

    const createdEvent = await tx.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: upsertedConsent.id,
        customerRequirementId: authorizedReq.id,
        phoneNormalized,
        waId,
        previousStatus: existingConsent?.status ?? null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType,
        consentSource,
        consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
        policyVersion,
        eventTimestamp: now,
        ipAddress: params.ipAddress,
        userAgent: sanitizedUserAgent,
      },
      select: { id: true },
    });

    if (suppression?.isActive && params.input.reconsent) {
      await tx.whatsAppSuppression.update({
        where: { id: suppression.id },
        data: {
          isActive: false,
          reconsentedAt: now,
          reconsentEventId: createdEvent.id,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: params.auth?.userId ?? null,
        actorType: params.auth ? RoleName.CUSTOMER : "ANONYMOUS_VISITOR",
        action:
          eventType === WhatsAppConsentEventType.CONSENT_REGRANTED
            ? "WHATSAPP_CONSENT_REGRANTED"
            : "WHATSAPP_CONSENT_GRANTED",
        entityId: authorizedReq.id,
        entityType: "CustomerRequirement",
        newValue: {
          consentEventId: createdEvent.id,
          consentSource,
          policyVersion,
          reconsent: params.input.reconsent,
        },
        ipAddress: params.ipAddress,
      },
    });

    const latestReq = await tx.customerRequirement.findUnique({
      where: { id: authorizedReq.id },
      select: { interestStatus: true },
    });

    return {
      consentCreated: true,
      consent: {
        status: upsertedConsent.status,
        consentedAt: upsertedConsent.consentedAt,
        consentSource: upsertedConsent.consentSource,
        policyVersion: upsertedConsent.policyVersion,
      },
      interestStatus: latestReq?.interestStatus ?? authorizedReq.interestStatus,
    };
  });

  // Never trigger welcome message until visitor has clicked "I am Interested"
  if (persistedConsent.interestStatus !== InterestStatus.INTERESTED) {
    return {
      httpStatus: persistedConsent.consentCreated ? 201 : 200,
      body: {
        success: true,
        requirementId: authorizedReq.id,
        duplicate: !persistedConsent.consentCreated,
        consent: {
          status: persistedConsent.consent.status,
          consentedAt: persistedConsent.consent.consentedAt.toISOString(),
          consentSource: persistedConsent.consent.consentSource,
          policyVersion: persistedConsent.consent.policyVersion,
        },
        dispatch: {
          status: "DEFERRED_AWAITING_INTEREST",
          conversationId: null,
          attemptNumber: null,
          messageId: null,
          deliveryOutcomeUncertain: false,
        },
      },
    };
  }

  const dispatchResult = await tryDispatchWhatsAppWelcomeForRequirement({
    requirementId: authorizedReq.id,
    auth: params.auth,
    explicitClaimToken: params.explicitClaimToken ?? params.input.claimToken,
    cookieClaim: params.cookieClaim,
    db,
    env,
    client: params.client,
    fetchImpl: params.fetchImpl,
  });

  const isDuplicateResponse =
    !persistedConsent.consentCreated &&
    (dispatchResult.summary.status === "ALREADY_SENT" ||
      dispatchResult.summary.status === "IN_PROGRESS" ||
      dispatchResult.summary.status === "UNCERTAIN_TIMEOUT" ||
      dispatchResult.summary.status === "FAILED" ||
      dispatchResult.summary.status === "DISABLED");

  return {
    httpStatus: persistedConsent.consentCreated ? 201 : 200,
    body: {
      success: true,
      requirementId: authorizedReq.id,
      duplicate: isDuplicateResponse,
      consent: {
        status: persistedConsent.consent.status,
        consentedAt: persistedConsent.consent.consentedAt.toISOString(),
        consentSource: persistedConsent.consent.consentSource,
        policyVersion: persistedConsent.consent.policyVersion,
      },
      dispatch: dispatchResult.summary,
    },
  };
}

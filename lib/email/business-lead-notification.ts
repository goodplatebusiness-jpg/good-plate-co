import crypto from "node:crypto";
import {
  InterestStatus,
  Prisma,
  type PrismaClient,
} from "../../app/generated/prisma/client.ts";
import type { EnvRecord } from "../whatsapp/config.ts";
import { sanitizeErrorText } from "../whatsapp/errors.ts";
import {
  assertEmailServerOnly,
  collectEmailSecretsForRedaction,
  loadBusinessEmailConfig,
  type EnabledBusinessEmailConfig,
} from "./config.ts";
import {
  DEFAULT_MAX_EMAIL_ATTEMPTS,
  EmailConfigError,
  classifyEmailSendError,
  computeNextEmailRetryAt,
} from "./errors.ts";
import {
  buildBusinessLeadNotificationEmail,
  type BusinessLeadEmailRequirementRecord,
} from "./templates.ts";
import {
  createNodemailerTransport,
  type BusinessEmailTransport,
} from "./transport.ts";

export const BUSINESS_LEAD_EMAIL_TYPE = "BUSINESS_LEAD_EMAIL";
export const BUSINESS_LEAD_EMAIL_CHANNEL = "EMAIL";
export const BUSINESS_LEAD_EMAIL_RECIPIENT_TYPE = "BUSINESS_LEAD";

export const DEFAULT_STALE_EMAIL_IN_FLIGHT_MS = 2 * 60 * 1000;
export const DEFAULT_STALE_EMAIL_UNSTARTED_PENDING_MS = 30 * 1000;
export const DEFAULT_EMAIL_RECOVERY_BATCH_SIZE = 20;
export const MAX_EMAIL_RECOVERY_BATCH_SIZE = 100;

export interface BusinessLeadEmailPayload {
  version: 1;
  requirementId: string;
  to: string[];
  subject: string;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  deliveryOutcomeUncertain: boolean;
  sendInFlightAt: string | null;
  providerMessageId: string | null;
  lastAttemptAt: string | null;
  failedAt: string | null;
  lastErrorCategory: string | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
}

export interface BusinessEmailDispatchResult {
  status:
    | "SENT"
    | "FAILED"
    | "DISABLED"
    | "NOT_ELIGIBLE"
    | "ALREADY_EXISTS"
    | "UNCERTAIN";
  notificationId: string | null;
  deliveryOutcomeUncertain: boolean;
}

export interface BusinessEmailRecoveryReport {
  startedAt: string;
  finishedAt: string;
  skippedDisabled: boolean;
  interruptedPendingMarkedUncertainCount: number;
  retriedCount: number;
  retriedSucceededCount: number;
  retriedFailedCount: number;
  skippedIneligibleCount: number;
}

async function getDefaultPrisma(): Promise<PrismaClient> {
  const mod = await import("../prisma");
  return mod.prisma;
}

/**
 * Derives a deterministic RFC-4122 UUIDv5 from `(BUSINESS_LEAD_EMAIL, requirementId)`.
 * Enforces one Notification record per CustomerRequirement at the database level
 * via the existing PostgreSQL PRIMARY KEY (`Notification_pkey`) without extra migrations.
 */
export function buildBusinessLeadEmailNotificationId(requirementId: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(`${BUSINESS_LEAD_EMAIL_TYPE}:${requirementId}`, "utf8")
    .digest();
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function acquireBusinessLeadEmailLock(
  tx: Prisma.TransactionClient,
  requirementId: string
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`email:lead:${requirementId}`}))`;
}

function isPrismaUniqueConstraintError(err: unknown): boolean {
  return (
    err !== null &&
    typeof err === "object" &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

function parseNotificationPayload(
  raw: Prisma.JsonValue | null | undefined,
  requirementId: string
): BusinessLeadEmailPayload {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    version: 1,
    requirementId:
      typeof obj.requirementId === "string" ? obj.requirementId : requirementId,
    to: Array.isArray(obj.to)
      ? obj.to.filter((item): item is string => typeof item === "string")
      : [],
    subject: typeof obj.subject === "string" ? obj.subject : "",
    attemptCount:
      typeof obj.attemptCount === "number" && Number.isFinite(obj.attemptCount)
        ? obj.attemptCount
        : 0,
    maxAttempts:
      typeof obj.maxAttempts === "number" && Number.isFinite(obj.maxAttempts)
        ? obj.maxAttempts
        : DEFAULT_MAX_EMAIL_ATTEMPTS,
    nextRetryAt: typeof obj.nextRetryAt === "string" ? obj.nextRetryAt : null,
    deliveryOutcomeUncertain: obj.deliveryOutcomeUncertain === true,
    sendInFlightAt:
      typeof obj.sendInFlightAt === "string" ? obj.sendInFlightAt : null,
    providerMessageId:
      typeof obj.providerMessageId === "string" ? obj.providerMessageId : null,
    lastAttemptAt:
      typeof obj.lastAttemptAt === "string" ? obj.lastAttemptAt : null,
    failedAt: typeof obj.failedAt === "string" ? obj.failedAt : null,
    lastErrorCategory:
      typeof obj.lastErrorCategory === "string" ? obj.lastErrorCategory : null,
    lastErrorCode:
      typeof obj.lastErrorCode === "string" ? obj.lastErrorCode : null,
    lastErrorMessage:
      typeof obj.lastErrorMessage === "string" ? obj.lastErrorMessage : null,
  };
}

const REQUIREMENT_EMAIL_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  phoneNormalized: true,
  age: true,
  dateOfBirth: true,
  gender: true,
  genderIdentity: true,
  heightCm: true,
  currentWeightKg: true,
  deliveryArea: true,
  city: true,
  fitnessGoal: true,
  activityLevel: true,
  activityTimeRange: true,
  workoutFrequency: true,
  workoutType: true,
  dietaryPreference: true,
  hasAllergies: true,
  allergiesDetail: true,
  hasMedicalConditions: true,
  medicalConditionsDetail: true,
  prescribedDiet: true,
  pregnantOrBreastfeeding: true,
  additionalNotes: true,
  nutritionCalculationStatus: true,
  bmrCalculationMethod: true,
  estimatedBmi: true,
  bmiCategory: true,
  estimatedBmr: true,
  estimatedTdee: true,
  estimatedDailyCalories: true,
  estimatedProteinGrams: true,
  estimatedCarbsGrams: true,
  estimatedFatGrams: true,
  macroFormulaVersion: true,
  interestStatus: true,
  interestedAt: true,
  createdAt: true,
  allergies: {
    select: {
      allergenName: true,
      severity: true,
      notes: true,
    },
    orderBy: { createdAt: "asc" as const },
  },
  nutritionGoals: {
    select: {
      goalName: true,
    },
    orderBy: { createdAt: "asc" as const },
  },
  physicalActivities: {
    select: {
      activityName: true,
      otherDetail: true,
    },
    orderBy: { createdAt: "asc" as const },
  },
  specialMealPreferences: {
    select: {
      preferenceName: true,
    },
    orderBy: { createdAt: "asc" as const },
  },
  whatsappConsent: {
    select: {
      status: true,
    },
  },
} as const;

function isEligibleInterestStatus(status: InterestStatus): boolean {
  return (
    status === InterestStatus.INTERESTED ||
    status === InterestStatus.NOT_INTERESTED
  );
}

async function executeSingleEmailDeliveryAttempt(params: {
  db: PrismaClient;
  notificationId: string;
  requirement: BusinessLeadEmailRequirementRecord;
  emailConfig: EnabledBusinessEmailConfig;
  transport: BusinessEmailTransport;
  secretsToRedact: readonly string[];
  nowFn: () => Date;
  randomFn?: () => number;
}): Promise<{
  status: "SENT" | "FAILED" | "UNCERTAIN";
  deliveryOutcomeUncertain: boolean;
}> {
  const { db, notificationId, requirement, emailConfig, transport, secretsToRedact, nowFn } =
    params;

  const built = buildBusinessLeadNotificationEmail(requirement);
  const startAt = nowFn();

  const claimedForSend = await db.$transaction(async (tx) => {
    await acquireBusinessLeadEmailLock(tx, requirement.id);

    const live = await tx.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, status: true, payload: true },
    });
    if (!live || live.status === "SENT") {
      return null;
    }

    const currentPayload = parseNotificationPayload(live.payload, requirement.id);
    if (
      currentPayload.deliveryOutcomeUncertain ||
      currentPayload.attemptCount >= currentPayload.maxAttempts
    ) {
      return null;
    }

    const nextPayload: BusinessLeadEmailPayload = {
      ...currentPayload,
      to: [...emailConfig.notificationRecipients],
      subject: built.subject,
      sendInFlightAt: startAt.toISOString(),
      lastAttemptAt: startAt.toISOString(),
      nextRetryAt: null,
    };

    await tx.notification.update({
      where: { id: notificationId },
      data: {
        status: "PENDING",
        payload: nextPayload as unknown as Prisma.InputJsonValue,
      },
    });

    return nextPayload;
  });

  if (!claimedForSend) {
    return { status: "FAILED", deliveryOutcomeUncertain: false };
  }

  try {
    const result = await transport.sendMail({
      from: emailConfig.emailFrom,
      to: emailConfig.notificationRecipients,
      subject: built.subject,
      text: built.text,
      html: built.html,
    });

    const sentAt = nowFn();
    await db.$transaction(async (tx) => {
      await acquireBusinessLeadEmailLock(tx, requirement.id);
      const current = await tx.notification.findUnique({
        where: { id: notificationId },
        select: { payload: true },
      });
      const base = parseNotificationPayload(current?.payload, requirement.id);
      const sentPayload: BusinessLeadEmailPayload = {
        ...base,
        attemptCount: base.attemptCount + 1,
        sendInFlightAt: null,
        nextRetryAt: null,
        deliveryOutcomeUncertain: false,
        providerMessageId: result.messageId,
        lastErrorCategory: null,
        lastErrorCode: null,
        lastErrorMessage: null,
      };
      await tx.notification.update({
        where: { id: notificationId },
        data: {
          status: "SENT",
          sentAt,
          payload: sentPayload as unknown as Prisma.InputJsonValue,
        },
      });
    });

    return { status: "SENT", deliveryOutcomeUncertain: false };
  } catch (err) {
    const failedAt = nowFn();
    const classified = classifyEmailSendError(err, secretsToRedact);

    await db.$transaction(async (tx) => {
      await acquireBusinessLeadEmailLock(tx, requirement.id);
      const current = await tx.notification.findUnique({
        where: { id: notificationId },
        select: { payload: true },
      });
      const base = parseNotificationPayload(current?.payload, requirement.id);
      const nextAttemptCount = base.attemptCount + 1;
      const nextRetryAt = computeNextEmailRetryAt({
        retryable: classified.retryable,
        deliveryOutcomeUncertain: classified.deliveryOutcomeUncertain,
        nextAttemptCount,
        maxAttempts: base.maxAttempts,
        now: failedAt,
        randomFn: params.randomFn,
      });

      const failedPayload: BusinessLeadEmailPayload = {
        ...base,
        attemptCount: nextAttemptCount,
        sendInFlightAt: null,
        nextRetryAt: nextRetryAt ? nextRetryAt.toISOString() : null,
        deliveryOutcomeUncertain: classified.deliveryOutcomeUncertain,
        failedAt: failedAt.toISOString(),
        lastErrorCategory: classified.category,
        lastErrorCode: classified.errorCode,
        lastErrorMessage: classified.message,
      };

      await tx.notification.update({
        where: { id: notificationId },
        data: {
          status: "FAILED",
          payload: failedPayload as unknown as Prisma.InputJsonValue,
        },
      });
    });

    console.error(
      `Business lead email failed for requirement ${requirement.id}: ${classified.message}`
    );

    return {
      status: classified.deliveryOutcomeUncertain ? "UNCERTAIN" : "FAILED",
      deliveryOutcomeUncertain: classified.deliveryOutcomeUncertain,
    };
  }
}

/**
 * Triggers a business lead email ONLY once per CustomerRequirement when its status is
 * INTERESTED, failing closed when EMAIL_ENABLED is false and relying on PostgreSQL
 * primary-key uniqueness (`Notification_pkey`) plus advisory locking for concurrency safety.
 */
export async function dispatchBusinessLeadEmailForRequirement(params: {
  requirementId: string;
  db?: PrismaClient;
  env?: EnvRecord;
  transport?: BusinessEmailTransport;
  now?: () => Date;
  randomFn?: () => number;
}): Promise<BusinessEmailDispatchResult> {
  assertEmailServerOnly();

  const env = params.env ?? process.env;
  const db = params.db ?? (await getDefaultPrisma());
  const nowFn = params.now ?? (() => new Date());
  const secrets = collectEmailSecretsForRedaction(env);

  let emailConfig;
  try {
    emailConfig = loadBusinessEmailConfig(env);
  } catch (err) {
    const safeMsg = sanitizeErrorText(
      err instanceof Error ? err.message : String(err),
      secrets
    );
    console.error(
      `Business email configuration invalid for requirement ${params.requirementId}: ${safeMsg}`
    );
    return {
      status: "FAILED",
      notificationId: null,
      deliveryOutcomeUncertain: false,
    };
  }

  if (!emailConfig.enabled) {
    return {
      status: "DISABLED",
      notificationId: null,
      deliveryOutcomeUncertain: false,
    };
  }

  const notificationId = buildBusinessLeadEmailNotificationId(params.requirementId);

  const reservation = await db.$transaction(async (tx) => {
    await acquireBusinessLeadEmailLock(tx, params.requirementId);

    const req = await tx.customerRequirement.findUnique({
      where: { id: params.requirementId },
      select: REQUIREMENT_EMAIL_SELECT,
    });
    if (!req || !isEligibleInterestStatus(req.interestStatus)) {
      return { kind: "NOT_ELIGIBLE" as const };
    }

    const existing = await tx.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, status: true, payload: true },
    });
    if (existing) {
      return {
        kind: "ALREADY_EXISTS" as const,
        notificationId: existing.id,
        deliveryOutcomeUncertain: parseNotificationPayload(
          existing.payload,
          params.requirementId
        ).deliveryOutcomeUncertain,
      };
    }

    const built = buildBusinessLeadNotificationEmail(req);
    const initialPayload: BusinessLeadEmailPayload = {
      version: 1,
      requirementId: req.id,
      to: [...emailConfig.notificationRecipients],
      subject: built.subject,
      attemptCount: 0,
      maxAttempts: DEFAULT_MAX_EMAIL_ATTEMPTS,
      nextRetryAt: null,
      deliveryOutcomeUncertain: false,
      sendInFlightAt: null,
      providerMessageId: null,
      lastAttemptAt: null,
      failedAt: null,
      lastErrorCategory: null,
      lastErrorCode: null,
      lastErrorMessage: null,
    };

    try {
      await tx.notification.create({
        data: {
          id: notificationId,
          recipientId: req.id,
          recipientType: BUSINESS_LEAD_EMAIL_RECIPIENT_TYPE,
          type: BUSINESS_LEAD_EMAIL_TYPE,
          channel: BUSINESS_LEAD_EMAIL_CHANNEL,
          status: "PENDING",
          payload: initialPayload as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (createErr) {
      if (isPrismaUniqueConstraintError(createErr)) {
        return {
          kind: "ALREADY_EXISTS" as const,
          notificationId,
          deliveryOutcomeUncertain: false,
        };
      }
      throw createErr;
    }

    return { kind: "CLAIMED" as const, requirement: req };
  });

  if (reservation.kind === "NOT_ELIGIBLE") {
    return {
      status: "NOT_ELIGIBLE",
      notificationId: null,
      deliveryOutcomeUncertain: false,
    };
  }

  if (reservation.kind === "ALREADY_EXISTS") {
    return {
      status: "ALREADY_EXISTS",
      notificationId: reservation.notificationId,
      deliveryOutcomeUncertain: reservation.deliveryOutcomeUncertain,
    };
  }

  const transport = params.transport ?? createNodemailerTransport(emailConfig);
  const delivery = await executeSingleEmailDeliveryAttempt({
    db,
    notificationId,
    requirement: reservation.requirement,
    emailConfig,
    transport,
    secretsToRedact: [...secrets, emailConfig.smtpPassword, emailConfig.smtpUser],
    nowFn,
    randomFn: params.randomFn,
  });

  return {
    status: delivery.status,
    notificationId,
    deliveryOutcomeUncertain: delivery.deliveryOutcomeUncertain,
  };
}

/**
 * Retries due FAILED or unstarted PENDING business lead email notifications safely.
 * Mid-flight interrupted PENDING rows (`sendInFlightAt` set) are marked FAILED with
 * `deliveryOutcomeUncertain = true` and are never blindly resent.
 */
export async function runBusinessEmailRecoveryCycle(params: {
  db?: PrismaClient;
  env?: EnvRecord;
  transport?: BusinessEmailTransport;
  batchSize?: number;
  staleInFlightMs?: number;
  staleUnstartedPendingMs?: number;
  now?: () => Date;
  randomFn?: () => number;
} = {}): Promise<BusinessEmailRecoveryReport> {
  assertEmailServerOnly();

  const env = params.env ?? process.env;
  const db = params.db ?? (await getDefaultPrisma());
  const nowFn = params.now ?? (() => new Date());
  const startedAt = nowFn();
  const secrets = collectEmailSecretsForRedaction(env);

  let emailConfig;
  try {
    emailConfig = loadBusinessEmailConfig(env);
  } catch (err) {
    if (err instanceof EmailConfigError) {
      console.error(
        "Business email recovery aborted due to invalid configuration:",
        sanitizeErrorText(err.message, secrets)
      );
    }
    throw err;
  }

  if (!emailConfig.enabled) {
    return {
      startedAt: startedAt.toISOString(),
      finishedAt: nowFn().toISOString(),
      skippedDisabled: true,
      interruptedPendingMarkedUncertainCount: 0,
      retriedCount: 0,
      retriedSucceededCount: 0,
      retriedFailedCount: 0,
      skippedIneligibleCount: 0,
    };
  }

  const batchSize = Math.min(
    MAX_EMAIL_RECOVERY_BATCH_SIZE,
    Math.max(1, params.batchSize ?? DEFAULT_EMAIL_RECOVERY_BATCH_SIZE)
  );
  const staleInFlightCutoff = new Date(
    startedAt.getTime() - (params.staleInFlightMs ?? DEFAULT_STALE_EMAIL_IN_FLIGHT_MS)
  );
  const staleUnstartedCutoff = new Date(
    startedAt.getTime() -
      (params.staleUnstartedPendingMs ?? DEFAULT_STALE_EMAIL_UNSTARTED_PENDING_MS)
  );

  // Step 1: Lock and scan candidate PENDING/FAILED notifications safely with FOR UPDATE SKIP LOCKED
  const scanResult = await db.$transaction(async (tx) => {
    const candidates = await tx.$queryRaw<
      Array<{
        id: string;
        recipientId: string;
        status: string;
        payload: Prisma.JsonValue | null;
        createdAt: Date;
      }>
    >`
      SELECT "id", "recipientId", "status", "payload", "createdAt"
      FROM "Notification"
      WHERE "type" = ${BUSINESS_LEAD_EMAIL_TYPE}
        AND "channel" = ${BUSINESS_LEAD_EMAIL_CHANNEL}
        AND "status" IN ('PENDING', 'FAILED')
      ORDER BY "createdAt" ASC
      LIMIT ${batchSize * 2}
      FOR UPDATE SKIP LOCKED
    `;

    let interruptedCount = 0;
    const dueIds: Array<{ notificationId: string; requirementId: string }> = [];

    for (const row of candidates) {
      if (dueIds.length >= batchSize) break;
      const payload = parseNotificationPayload(row.payload, row.recipientId);

      if (payload.deliveryOutcomeUncertain || payload.attemptCount >= payload.maxAttempts) {
        continue;
      }

      if (row.status === "PENDING") {
        if (payload.sendInFlightAt !== null) {
          const inFlightTime = Date.parse(payload.sendInFlightAt);
          if (!Number.isNaN(inFlightTime) && inFlightTime <= staleInFlightCutoff.getTime()) {
            const uncertainPayload: BusinessLeadEmailPayload = {
              ...payload,
              deliveryOutcomeUncertain: true,
              sendInFlightAt: null,
              nextRetryAt: null,
              failedAt: startedAt.toISOString(),
              lastErrorCategory: "NETWORK_ERROR",
              lastErrorCode: "INTERRUPTED_IN_FLIGHT",
              lastErrorMessage:
                "Email delivery was interrupted mid-flight; delivery outcome is uncertain and auto-retry is blocked.",
            };
            await tx.notification.update({
              where: { id: row.id },
              data: {
                status: "FAILED",
                payload: uncertainPayload as unknown as Prisma.InputJsonValue,
              },
            });
            interruptedCount += 1;
          }
          continue;
        }

        // Unstarted PENDING notification (never called SMTP before crash)
        if (row.createdAt.getTime() <= staleUnstartedCutoff.getTime()) {
          dueIds.push({ notificationId: row.id, requirementId: row.recipientId });
        }
        continue;
      }

      // FAILED notification: retry only if nextRetryAt is explicitly scheduled and due
      if (payload.nextRetryAt !== null) {
        const retryDueMs = Date.parse(payload.nextRetryAt);
        if (!Number.isNaN(retryDueMs) && retryDueMs <= startedAt.getTime()) {
          dueIds.push({ notificationId: row.id, requirementId: row.recipientId });
        }
      }
    }

    return { interruptedCount, dueIds };
  });

  const transport = params.transport ?? createNodemailerTransport(emailConfig);
  const allSecrets = [...secrets, emailConfig.smtpPassword, emailConfig.smtpUser];

  let retriedCount = 0;
  let retriedSucceededCount = 0;
  let retriedFailedCount = 0;
  let skippedIneligibleCount = 0;

  for (const item of scanResult.dueIds) {
    const req = await db.customerRequirement.findUnique({
      where: { id: item.requirementId },
      select: REQUIREMENT_EMAIL_SELECT,
    });
    if (!req || !isEligibleInterestStatus(req.interestStatus)) {
      skippedIneligibleCount += 1;
      continue;
    }

    retriedCount += 1;
    const outcome = await executeSingleEmailDeliveryAttempt({
      db,
      notificationId: item.notificationId,
      requirement: req,
      emailConfig,
      transport,
      secretsToRedact: allSecrets,
      nowFn,
      randomFn: params.randomFn,
    });

    if (outcome.status === "SENT") {
      retriedSucceededCount += 1;
    } else {
      retriedFailedCount += 1;
    }
  }

  return {
    startedAt: startedAt.toISOString(),
    finishedAt: nowFn().toISOString(),
    skippedDisabled: false,
    interruptedPendingMarkedUncertainCount: scanResult.interruptedCount,
    retriedCount,
    retriedSucceededCount,
    retriedFailedCount,
    skippedIneligibleCount,
  };
}

import "dotenv/config";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ActivityLevel,
  FitnessGoal,
  Gender,
  InterestStatus,
  NutritionCalculationStatus,
  Prisma,
  UserStatus,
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
} from "../app/generated/prisma/client.ts";
import { createTestPrismaClient } from "./helpers/test-db.ts";

const prisma = createTestPrismaClient();
const TEST_RUN_TAG = `wa_schema_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const CONSENT_WORDING_V1 =
  "I agree to receive WhatsApp messages from Maushuu regarding my meal service enquiry. I understand that I can withdraw my consent at any time.";
const CONSENT_WORDING_V2 =
  "I explicitly agree to receive WhatsApp callback scheduling messages from Maushuu for my enquiry. I can reply STOP anytime to withdraw consent.";

const createdRequirementIds: string[] = [];
const createdUserIds: string[] = [];
const createdWebhookEventIds: string[] = [];
const createdWaIds: string[] = [];

function uniquePhone(suffix: string): {
  phone: string;
  phoneNormalized: string;
  waId: string;
} {
  const digits = `${Math.floor(100000 + Math.random() * 899999)}${suffix.replace(/\D/g, "").slice(-4).padStart(4, "0")}`;
  const tenDigits = `9${digits.slice(0, 9)}`;
  const waId = `91${tenDigits}`;
  createdWaIds.push(waId);
  return {
    phone: tenDigits,
    phoneNormalized: `+${waId}`,
    waId,
  };
}

async function createTestRequirement(params: {
  fullName: string;
  phone: string;
  phoneNormalized: string;
  interestStatus?: InterestStatus;
  consentAcceptedAt?: Date | null;
}) {
  const req = await prisma.customerRequirement.create({
    data: {
      fullName: params.fullName,
      phone: params.phone,
      phoneNormalized: params.phoneNormalized,
      age: 29,
      gender: Gender.FEMALE,
      heightCm: new Prisma.Decimal("164.00"),
      currentWeightKg: new Prisma.Decimal("62.00"),
      fitnessGoal: FitnessGoal.MAINTENANCE,
      activityLevel: ActivityLevel.MODERATELY_ACTIVE,
      nutritionCalculationStatus: NutritionCalculationStatus.CALCULATED,
      bmrCalculationMethod: "MIFFLIN_ST_JEOR",
      estimatedBmr: 1350,
      estimatedTdee: 2093,
      estimatedDailyCalories: 2093,
      estimatedProteinGrams: 115,
      estimatedCarbsGrams: 245,
      estimatedFatGrams: 65,
      macroFormulaVersion: "MAUSHUU_MACRO_V1",
      interestStatus: params.interestStatus ?? InterestStatus.INTERESTED,
      interestedAt:
        (params.interestStatus ?? InterestStatus.INTERESTED) ===
        InterestStatus.INTERESTED
          ? new Date()
          : null,
      consentAcceptedAt:
        params.consentAcceptedAt === undefined
          ? new Date("2026-11-29T05:00:00.000Z")
          : params.consentAcceptedAt,
    },
  });
  createdRequirementIds.push(req.id);
  return req;
}

function assertPrismaErrorCode(err: unknown, expectedCode: string): void {
  assert.ok(
    err && typeof err === "object" && "code" in err,
    `Expected Prisma error with code ${expectedCode}, got: ${String(err)}`
  );
  assert.equal((err as { code: string }).code, expectedCode);
}

function assertCheckConstraintViolation(
  err: unknown,
  constraintName: string
): void {
  const message = err instanceof Error ? err.message : String(err);
  const metaCode =
    err &&
    typeof err === "object" &&
    "meta" in err &&
    err.meta &&
    typeof err.meta === "object" &&
    "driverAdapterError" in err.meta
      ? JSON.stringify(err.meta)
      : "";
  assert.ok(
    message.includes(constraintName) ||
      message.includes("23514") ||
      metaCode.includes(constraintName) ||
      metaCode.includes("23514"),
    `Expected PostgreSQL CHECK constraint ${constraintName} (23514) failure, got: ${message}`
  );
}

function assertImmutabilityTriggerViolation(
  err: unknown,
  expectedVerb: "updated" | "deleted" | "truncated"
): void {
  const message = err instanceof Error ? err.message : String(err);
  const metaText =
    err &&
    typeof err === "object" &&
    "meta" in err &&
    err.meta &&
    typeof err.meta === "object"
      ? JSON.stringify(err.meta)
      : "";
  const expectedPhrase = `WhatsAppConsentEvent records are append-only and cannot be ${expectedVerb}`;
  assert.ok(
    message.includes(expectedPhrase) || metaText.includes(expectedPhrase),
    `Expected PostgreSQL immutability trigger error "${expectedPhrase}", got: ${message}`
  );
}

describe("Phase 4A WhatsApp Database Schema & Migration", () => {
  after(async () => {
    try {
      if (createdRequirementIds.length > 0) {
        await prisma.whatsAppMessage.deleteMany({
          where: { customerRequirementId: { in: createdRequirementIds } },
        });
      }
      if (createdWaIds.length > 0) {
        await prisma.whatsAppSuppression.deleteMany({
          where: { waId: { in: createdWaIds } },
        });
      }
      if (createdRequirementIds.length > 0) {
        await prisma.whatsAppConversation.deleteMany({
          where: { customerRequirementId: { in: createdRequirementIds } },
        });
        // WhatsAppConsentEvent rows are append-only at DB level; only clean up parents without events
        await prisma.whatsAppConsent.deleteMany({
          where: {
            customerRequirementId: { in: createdRequirementIds },
            events: { none: {} },
          },
        });
        await prisma.customerRequirement.deleteMany({
          where: {
            id: { in: createdRequirementIds },
            whatsappConsentEvents: { none: {} },
          },
        });
      }
      if (createdWebhookEventIds.length > 0) {
        await prisma.whatsAppWebhookEvent.deleteMany({
          where: { id: { in: createdWebhookEventIds } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it("verifies partial unique indexes and CHECK constraints exist and enforce invariants in PostgreSQL", async () => {
    const indexes = await prisma.$queryRaw<
      Array<{ indexname: string; indexdef: string }>
    >`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'WhatsAppConversation'
        AND indexname IN (
          'WhatsAppConversation_one_active_per_sender_waid_key',
          'WhatsAppConversation_one_active_per_req_sender_key'
        )
      ORDER BY indexname ASC
    `;

    assert.equal(indexes.length, 2);
    assert.equal(
      indexes[0]!.indexname,
      "WhatsAppConversation_one_active_per_req_sender_key"
    );
    assert.match(indexes[0]!.indexdef, /"customerRequirementId"/);
    assert.match(indexes[0]!.indexdef, /"phoneNumberId"/);
    assert.match(indexes[0]!.indexdef, /WHERE \("isActive" = true\)/i);

    assert.equal(
      indexes[1]!.indexname,
      "WhatsAppConversation_one_active_per_sender_waid_key"
    );
    assert.match(indexes[1]!.indexdef, /"phoneNumberId"/);
    assert.match(indexes[1]!.indexdef, /"waId"/);
    assert.match(indexes[1]!.indexdef, /WHERE \("isActive" = true\)/i);

    const constraints = await prisma.$queryRaw<Array<{ conname: string }>>`
      SELECT conname
      FROM pg_constraint
      WHERE conname IN (
        'WhatsAppConversation_attempt_number_positive_chk',
        'WhatsAppConversation_opted_out_inactive_chk',
        'WhatsAppMessage_terminal_status_no_retry_chk'
      )
      ORDER BY conname ASC
    `;
    assert.deepEqual(
      constraints.map((c) => c.conname),
      [
        "WhatsAppConversation_attempt_number_positive_chk",
        "WhatsAppConversation_opted_out_inactive_chk",
        "WhatsAppMessage_terminal_status_no_retry_chk",
      ]
    );

    const contact = uniquePhone("1000");
    const req = await createTestRequirement({
      fullName: `Constraint Lead ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
    });

    await assert.rejects(
      () =>
        prisma.whatsAppConversation.create({
          data: {
            customerRequirementId: req.id,
            phoneNumberId: `pn_chk_${TEST_RUN_TAG}`,
            waId: contact.waId,
            attemptNumber: 0,
          },
        }),
      (err) => {
        assertCheckConstraintViolation(
          err,
          "WhatsAppConversation_attempt_number_positive_chk"
        );
        return true;
      }
    );

    await assert.rejects(
      () =>
        prisma.whatsAppConversation.create({
          data: {
            customerRequirementId: req.id,
            phoneNumberId: `pn_chk_${TEST_RUN_TAG}`,
            waId: contact.waId,
            flowState: WhatsAppFlowState.OPTED_OUT,
            isActive: true,
          },
        }),
      (err) => {
        assertCheckConstraintViolation(
          err,
          "WhatsAppConversation_opted_out_inactive_chk"
        );
        return true;
      }
    );
  });

  it("preserves full append-only WhatsAppConsentEvent history across repeated consent and revocation cycles", async () => {
    const contact = uniquePhone("1001");
    const questionnaireConsentAt = new Date("2026-11-29T04:00:00.000Z");
    const req = await createTestRequirement({
      fullName: `Consent Cycle Lead ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
      interestStatus: InterestStatus.INTERESTED,
      consentAcceptedAt: questionnaireConsentAt,
    });

    const t1 = new Date("2026-11-29T04:10:00.000Z");
    const t2 = new Date("2026-11-29T04:20:00.000Z");
    const t3 = new Date("2026-11-29T04:30:00.000Z");
    const t4 = new Date("2026-11-29T04:40:00.000Z");

    // Cycle 1: Initial explicit WhatsApp consent
    const consent = await prisma.$transaction(async (tx) => {
      const created = await tx.whatsAppConsent.create({
        data: {
          customerRequirementId: req.id,
          phoneNormalized: contact.phoneNormalized,
          waId: contact.waId,
          status: WhatsAppConsentStatus.GRANTED,
          consentedAt: t1,
          consentSource: WhatsAppConsentSource.WEB_POST_INTEREST_FORM,
          policyVersion: "whatsapp_contact_v1",
          consentTextSnapshot: CONSENT_WORDING_V1,
          ipAddress: "203.0.113.10",
          userAgent: "Mozilla/5.0 Cycle1",
        },
      });
      await tx.whatsAppConsentEvent.create({
        data: {
          whatsAppConsentId: created.id,
          customerRequirementId: req.id,
          phoneNormalized: contact.phoneNormalized,
          waId: contact.waId,
          previousStatus: null,
          newStatus: WhatsAppConsentStatus.GRANTED,
          eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
          consentSource: WhatsAppConsentSource.WEB_POST_INTEREST_FORM,
          consentTextSnapshot: CONSENT_WORDING_V1,
          policyVersion: "whatsapp_contact_v1",
          eventTimestamp: t1,
          ipAddress: "203.0.113.10",
          userAgent: "Mozilla/5.0 Cycle1",
        },
      });
      return created;
    });

    // Duplicate WhatsAppConsent row for same requirement still fails
    await assert.rejects(
      () =>
        prisma.whatsAppConsent.create({
          data: {
            customerRequirementId: req.id,
            phoneNormalized: contact.phoneNormalized,
            waId: contact.waId,
            status: WhatsAppConsentStatus.GRANTED,
            consentedAt: t1,
            consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
            policyVersion: "whatsapp_contact_v1",
            consentTextSnapshot: CONSENT_WORDING_V1,
          },
        }),
      (err) => {
        assertPrismaErrorCode(err, "P2002");
        return true;
      }
    );

    // Cycle 2: Visitor opts out via STOP keyword
    await prisma.$transaction(async (tx) => {
      await tx.whatsAppConsent.update({
        where: { id: consent.id },
        data: {
          status: WhatsAppConsentStatus.REVOKED,
          revokedAt: t2,
          revocationSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
          revocationReason: "Visitor replied STOP",
        },
      });
      await tx.whatsAppConsentEvent.create({
        data: {
          whatsAppConsentId: consent.id,
          customerRequirementId: req.id,
          phoneNormalized: contact.phoneNormalized,
          waId: contact.waId,
          previousStatus: WhatsAppConsentStatus.GRANTED,
          newStatus: WhatsAppConsentStatus.REVOKED,
          eventType: WhatsAppConsentEventType.CONSENT_REVOKED,
          consentSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
          consentTextSnapshot: CONSENT_WORDING_V1,
          policyVersion: "whatsapp_contact_v1",
          eventTimestamp: t2,
          revocationReason: "Visitor replied STOP",
        },
      });
    });

    // Cycle 3: Visitor re-grants fresh consent under updated policy v2
    await prisma.$transaction(async (tx) => {
      await tx.whatsAppConsent.update({
        where: { id: consent.id },
        data: {
          status: WhatsAppConsentStatus.GRANTED,
          consentedAt: t3,
          revokedAt: null,
          consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
          policyVersion: "whatsapp_contact_v2",
          consentTextSnapshot: CONSENT_WORDING_V2,
          revocationSource: null,
          revocationReason: null,
          ipAddress: "198.51.100.42",
          userAgent: "Mozilla/5.0 Cycle3",
        },
      });
      await tx.whatsAppConsentEvent.create({
        data: {
          whatsAppConsentId: consent.id,
          customerRequirementId: req.id,
          phoneNormalized: contact.phoneNormalized,
          waId: contact.waId,
          previousStatus: WhatsAppConsentStatus.REVOKED,
          newStatus: WhatsAppConsentStatus.GRANTED,
          eventType: WhatsAppConsentEventType.CONSENT_REGRANTED,
          consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
          consentTextSnapshot: CONSENT_WORDING_V2,
          policyVersion: "whatsapp_contact_v2",
          eventTimestamp: t3,
          ipAddress: "198.51.100.42",
          userAgent: "Mozilla/5.0 Cycle3",
        },
      });
    });

    // Cycle 4: Second revocation via admin manual opt-out
    await prisma.$transaction(async (tx) => {
      await tx.whatsAppConsent.update({
        where: { id: consent.id },
        data: {
          status: WhatsAppConsentStatus.REVOKED,
          revokedAt: t4,
          revocationSource: WhatsAppConsentSource.ADMIN_MANUAL,
          revocationReason: "Customer requested manual opt-out on call",
        },
      });
      await tx.whatsAppConsentEvent.create({
        data: {
          whatsAppConsentId: consent.id,
          customerRequirementId: req.id,
          phoneNormalized: contact.phoneNormalized,
          waId: contact.waId,
          previousStatus: WhatsAppConsentStatus.GRANTED,
          newStatus: WhatsAppConsentStatus.REVOKED,
          eventType: WhatsAppConsentEventType.CONSENT_REVOKED,
          consentSource: WhatsAppConsentSource.ADMIN_MANUAL,
          consentTextSnapshot: CONSENT_WORDING_V2,
          policyVersion: "whatsapp_contact_v2",
          eventTimestamp: t4,
          revocationReason: "Customer requested manual opt-out on call",
        },
      });
    });

    // All 4 immutable events preserved in chronological order without erasing earlier evidence
    const events = await prisma.whatsAppConsentEvent.findMany({
      where: { customerRequirementId: req.id },
      orderBy: { eventTimestamp: "asc" },
    });
    assert.equal(events.length, 4);

    assert.equal(events[0]!.previousStatus, null);
    assert.equal(events[0]!.newStatus, WhatsAppConsentStatus.GRANTED);
    assert.equal(events[0]!.eventType, WhatsAppConsentEventType.CONSENT_GRANTED);
    assert.equal(
      events[0]!.consentSource,
      WhatsAppConsentSource.WEB_POST_INTEREST_FORM
    );
    assert.equal(events[0]!.consentTextSnapshot, CONSENT_WORDING_V1);
    assert.equal(events[0]!.policyVersion, "whatsapp_contact_v1");
    assert.equal(events[0]!.ipAddress, "203.0.113.10");
    assert.equal(events[0]!.userAgent, "Mozilla/5.0 Cycle1");

    assert.equal(events[1]!.previousStatus, WhatsAppConsentStatus.GRANTED);
    assert.equal(events[1]!.newStatus, WhatsAppConsentStatus.REVOKED);
    assert.equal(events[1]!.eventType, WhatsAppConsentEventType.CONSENT_REVOKED);
    assert.equal(
      events[1]!.consentSource,
      WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD
    );
    assert.equal(events[1]!.revocationReason, "Visitor replied STOP");
    assert.equal(events[1]!.policyVersion, "whatsapp_contact_v1");

    assert.equal(events[2]!.previousStatus, WhatsAppConsentStatus.REVOKED);
    assert.equal(events[2]!.newStatus, WhatsAppConsentStatus.GRANTED);
    assert.equal(
      events[2]!.eventType,
      WhatsAppConsentEventType.CONSENT_REGRANTED
    );
    assert.equal(events[2]!.consentSource, WhatsAppConsentSource.WEB_RESULTS_PAGE);
    assert.equal(events[2]!.consentTextSnapshot, CONSENT_WORDING_V2);
    assert.equal(events[2]!.policyVersion, "whatsapp_contact_v2");
    assert.equal(events[2]!.ipAddress, "198.51.100.42");
    assert.equal(events[2]!.userAgent, "Mozilla/5.0 Cycle3");

    assert.equal(events[3]!.previousStatus, WhatsAppConsentStatus.GRANTED);
    assert.equal(events[3]!.newStatus, WhatsAppConsentStatus.REVOKED);
    assert.equal(events[3]!.eventType, WhatsAppConsentEventType.CONSENT_REVOKED);
    assert.equal(events[3]!.consentSource, WhatsAppConsentSource.ADMIN_MANUAL);
    assert.equal(
      events[3]!.revocationReason,
      "Customer requested manual opt-out on call"
    );

    // Questionnaire consent and interestStatus remain untouched
    const reloadedReq = await prisma.customerRequirement.findUniqueOrThrow({
      where: { id: req.id },
      include: { whatsappConsent: true, whatsappConsentEvents: true },
    });
    assert.equal(
      reloadedReq.consentAcceptedAt?.toISOString(),
      questionnaireConsentAt.toISOString()
    );
    assert.equal(reloadedReq.interestStatus, InterestStatus.INTERESTED);
    assert.equal(
      reloadedReq.whatsappConsent?.status,
      WhatsAppConsentStatus.REVOKED
    );
    assert.equal(reloadedReq.whatsappConsentEvents.length, 4);

    // Deleting WhatsAppConsent while events exist is blocked (onDelete: Restrict)
    await assert.rejects(
      () => prisma.whatsAppConsent.delete({ where: { id: consent.id } }),
      (err) => {
        assertPrismaErrorCode(err, "P2003");
        return true;
      }
    );
  });

  it("supports multiple conversation attempts on the same requirement and sender across opt-out and re-consent without retrying old messages", async () => {
    const contact = uniquePhone("1002");
    const senderId = `pn_restart_${TEST_RUN_TAG}`;
    const req = await createTestRequirement({
      fullName: `Restart Lead ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
    });

    const t1 = new Date("2026-11-29T05:00:00.000Z");
    const t2 = new Date("2026-11-29T05:10:00.000Z");
    const t3 = new Date("2026-11-29T05:20:00.000Z");

    // 1. Initial consent + Attempt 1 + queued welcome message M1
    const { consent, grantEvent1, conv1, msg1 } = await prisma.$transaction(
      async (tx) => {
        const c = await tx.whatsAppConsent.create({
          data: {
            customerRequirementId: req.id,
            phoneNormalized: contact.phoneNormalized,
            waId: contact.waId,
            status: WhatsAppConsentStatus.GRANTED,
            consentedAt: t1,
            consentSource: WhatsAppConsentSource.WEB_POST_INTEREST_FORM,
            policyVersion: "whatsapp_contact_v1",
            consentTextSnapshot: CONSENT_WORDING_V1,
          },
        });
        const ev1 = await tx.whatsAppConsentEvent.create({
          data: {
            whatsAppConsentId: c.id,
            customerRequirementId: req.id,
            phoneNormalized: contact.phoneNormalized,
            waId: contact.waId,
            previousStatus: null,
            newStatus: WhatsAppConsentStatus.GRANTED,
            eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
            consentSource: WhatsAppConsentSource.WEB_POST_INTEREST_FORM,
            consentTextSnapshot: CONSENT_WORDING_V1,
            policyVersion: "whatsapp_contact_v1",
            eventTimestamp: t1,
          },
        });
        const a1 = await tx.whatsAppConversation.create({
          data: {
            customerRequirementId: req.id,
            phoneNumberId: senderId,
            waId: contact.waId,
            attemptNumber: 1,
            consentEventId: ev1.id,
            flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
            isActive: true,
          },
        });
        const m1 = await tx.whatsAppMessage.create({
          data: {
            conversationId: a1.id,
            customerRequirementId: req.id,
            direction: WhatsAppMessageDirection.OUTBOUND,
            messageType: WhatsAppMessageType.TEMPLATE,
            idempotencyKey: `welcome:${a1.id}`,
            senderPhoneNumberId: senderId,
            recipientWaId: contact.waId,
            templateName: "maushuu_welcome_callback_preference",
            templateLanguage: "en",
            deliveryStatus: WhatsAppMessageStatus.QUEUED,
            nextRetryAt: t1,
          },
        });
        return { consent: c, grantEvent1: ev1, conv1: a1, msg1: m1 };
      }
    );

    // Duplicate attemptNumber=1 on same (req, senderId) fails
    await assert.rejects(
      () =>
        prisma.whatsAppConversation.create({
          data: {
            customerRequirementId: req.id,
            phoneNumberId: senderId,
            waId: contact.waId,
            attemptNumber: 1,
            isActive: false,
          },
        }),
      (err) => {
        assertPrismaErrorCode(err, "P2002");
        return true;
      }
    );

    // Second active attempt on same (req, senderId) fails while Attempt 1 is active
    await assert.rejects(
      () =>
        prisma.whatsAppConversation.create({
          data: {
            customerRequirementId: req.id,
            phoneNumberId: senderId,
            waId: contact.waId,
            attemptNumber: 2,
            isActive: true,
          },
        }),
      (err) => {
        assertPrismaErrorCode(err, "P2002");
        return true;
      }
    );

    // 2. Customer opts out: revoke consent, deactivate Attempt 1, cancel M1, record suppression
    const revokeEvent = await prisma.$transaction(async (tx) => {
      await tx.whatsAppConsent.update({
        where: { id: consent.id },
        data: {
          status: WhatsAppConsentStatus.REVOKED,
          revokedAt: t2,
          revocationSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
          revocationReason: "STOP keyword received",
        },
      });
      const revEv = await tx.whatsAppConsentEvent.create({
        data: {
          whatsAppConsentId: consent.id,
          customerRequirementId: req.id,
          phoneNormalized: contact.phoneNormalized,
          waId: contact.waId,
          previousStatus: WhatsAppConsentStatus.GRANTED,
          newStatus: WhatsAppConsentStatus.REVOKED,
          eventType: WhatsAppConsentEventType.CONSENT_REVOKED,
          consentSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
          consentTextSnapshot: CONSENT_WORDING_V1,
          policyVersion: "whatsapp_contact_v1",
          eventTimestamp: t2,
          revocationReason: "STOP keyword received",
        },
      });
      await tx.whatsAppConversation.update({
        where: { id: conv1.id },
        data: {
          flowState: WhatsAppFlowState.OPTED_OUT,
          isActive: false,
          automationStoppedAt: t2,
        },
      });
      await tx.whatsAppMessage.update({
        where: { id: msg1.id },
        data: {
          deliveryStatus: WhatsAppMessageStatus.CANCELLED,
          nextRetryAt: null,
          cancelledAt: t2,
          cancellationReason: "CONVERSATION_OPTED_OUT",
        },
      });
      await tx.whatsAppSuppression.create({
        data: {
          waId: contact.waId,
          phoneNormalized: contact.phoneNormalized,
          suppressedAt: t2,
          reason: "STOP_KEYWORD",
          sourceConversationId: conv1.id,
          revocationEventId: revEv.id,
          isActive: true,
        },
      });
      return revEv;
    });

    // Attempting to schedule a retry on CANCELLED message M1 is blocked by PostgreSQL CHECK constraint
    await assert.rejects(
      () =>
        prisma.whatsAppMessage.update({
          where: { id: msg1.id },
          data: { nextRetryAt: new Date(t2.getTime() + 60_000) },
        }),
      (err) => {
        assertCheckConstraintViolation(
          err,
          "WhatsAppMessage_terminal_status_no_retry_chk"
        );
        return true;
      }
    );

    // 3. Customer re-grants fresh explicit consent later -> clear active suppression & start Attempt 2
    const { regrantEvent, conv2, msg2 } = await prisma.$transaction(
      async (tx) => {
        await tx.whatsAppConsent.update({
          where: { id: consent.id },
          data: {
            status: WhatsAppConsentStatus.GRANTED,
            consentedAt: t3,
            revokedAt: null,
            consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
            policyVersion: "whatsapp_contact_v2",
            consentTextSnapshot: CONSENT_WORDING_V2,
            revocationSource: null,
            revocationReason: null,
          },
        });
        const ev3 = await tx.whatsAppConsentEvent.create({
          data: {
            whatsAppConsentId: consent.id,
            customerRequirementId: req.id,
            phoneNormalized: contact.phoneNormalized,
            waId: contact.waId,
            previousStatus: WhatsAppConsentStatus.REVOKED,
            newStatus: WhatsAppConsentStatus.GRANTED,
            eventType: WhatsAppConsentEventType.CONSENT_REGRANTED,
            consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
            consentTextSnapshot: CONSENT_WORDING_V2,
            policyVersion: "whatsapp_contact_v2",
            eventTimestamp: t3,
          },
        });
        await tx.whatsAppSuppression.update({
          where: { waId: contact.waId },
          data: {
            isActive: false,
            reconsentedAt: t3,
            reconsentEventId: ev3.id,
          },
        });
        const a2 = await tx.whatsAppConversation.create({
          data: {
            customerRequirementId: req.id,
            phoneNumberId: senderId,
            waId: contact.waId,
            attemptNumber: 2,
            consentEventId: ev3.id,
            flowState: WhatsAppFlowState.WELCOME_PENDING,
            isActive: true,
          },
        });
        const m2 = await tx.whatsAppMessage.create({
          data: {
            conversationId: a2.id,
            customerRequirementId: req.id,
            direction: WhatsAppMessageDirection.OUTBOUND,
            messageType: WhatsAppMessageType.TEMPLATE,
            idempotencyKey: `welcome:${a2.id}`,
            senderPhoneNumberId: senderId,
            recipientWaId: contact.waId,
            templateName: "maushuu_welcome_callback_preference",
            templateLanguage: "en",
            deliveryStatus: WhatsAppMessageStatus.QUEUED,
            nextRetryAt: t3,
          },
        });
        return { regrantEvent: ev3, conv2: a2, msg2: m2 };
      }
    );

    // Suppression row retains full revocation history alongside re-consent metadata
    const suppression = await prisma.whatsAppSuppression.findUniqueOrThrow({
      where: { waId: contact.waId },
    });
    assert.equal(suppression.isActive, false);
    assert.equal(suppression.suppressedAt.toISOString(), t2.toISOString());
    assert.equal(suppression.reason, "STOP_KEYWORD");
    assert.equal(suppression.sourceConversationId, conv1.id);
    assert.equal(suppression.revocationEventId, revokeEvent.id);
    assert.equal(suppression.reconsentedAt?.toISOString(), t3.toISOString());
    assert.equal(suppression.reconsentEventId, regrantEvent.id);

    // Both Attempt 1 and Attempt 2 exist on the same (requirement, senderId) with distinct consentEventIds
    const allAttempts = await prisma.whatsAppConversation.findMany({
      where: { customerRequirementId: req.id, phoneNumberId: senderId },
      orderBy: { attemptNumber: "asc" },
    });
    assert.equal(allAttempts.length, 2);
    assert.equal(allAttempts[0]!.attemptNumber, 1);
    assert.equal(allAttempts[0]!.consentEventId, grantEvent1.id);
    assert.equal(allAttempts[0]!.isActive, false);
    assert.equal(allAttempts[0]!.flowState, WhatsAppFlowState.OPTED_OUT);
    assert.equal(allAttempts[1]!.attemptNumber, 2);
    assert.equal(allAttempts[1]!.consentEventId, regrantEvent.id);
    assert.equal(allAttempts[1]!.isActive, true);
    assert.equal(allAttempts[1]!.flowState, WhatsAppFlowState.WELCOME_PENDING);

    // Reusing the same consentEventId on the same senderId is blocked (@@unique([consentEventId, phoneNumberId]))
    await assert.rejects(
      () =>
        prisma.whatsAppConversation.create({
          data: {
            customerRequirementId: req.id,
            phoneNumberId: senderId,
            waId: contact.waId,
            attemptNumber: 3,
            consentEventId: regrantEvent.id,
            isActive: false,
          },
        }),
      (err) => {
        assertPrismaErrorCode(err, "P2002");
        return true;
      }
    );

    // Even if an old FAILED message on inactive Attempt 1 had nextRetryAt set, active retry discovery excludes it
    await prisma.whatsAppMessage.create({
      data: {
        conversationId: conv1.id,
        customerRequirementId: req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        idempotencyKey: `stale_failed:${conv1.id}`,
        senderPhoneNumberId: senderId,
        recipientWaId: contact.waId,
        bodyText: "Simulated stale transient failure on old attempt",
        deliveryStatus: WhatsAppMessageStatus.FAILED,
        failedAt: t2,
        nextRetryAt: t2,
      },
    });

    const retryCandidates = await prisma.whatsAppMessage.findMany({
      where: {
        customerRequirementId: req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        deliveryStatus: {
          in: [WhatsAppMessageStatus.QUEUED, WhatsAppMessageStatus.FAILED],
        },
        nextRetryAt: { lte: new Date(t3.getTime() + 1000) },
        conversation: {
          isActive: true,
          flowState: {
            notIn: [
              WhatsAppFlowState.OPTED_OUT,
              WhatsAppFlowState.MANUAL_HANDOFF,
              WhatsAppFlowState.FAILED,
            ],
          },
        },
      },
    });

    assert.equal(retryCandidates.length, 1);
    assert.equal(retryCandidates[0]!.id, msg2.id);
    assert.equal(retryCandidates[0]!.conversationId, conv2.id);
  });

  it("enforces partial unique active index across different requirements for the same (phoneNumberId, waId), sender switching, and User linking", async () => {
    const contact = uniquePhone("1003");
    const senderA = `pn_a_${TEST_RUN_TAG}`;
    const senderB = `pn_b_${TEST_RUN_TAG}`;

    const req1 = await createTestRequirement({
      fullName: `Conv Lead 1 ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
    });
    const req2 = await createTestRequirement({
      fullName: `Conv Lead 2 ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
    });

    const conv1 = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: req1.id,
        userId: null,
        phoneNumberId: senderA,
        waId: contact.waId,
        flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
        isActive: true,
      },
    });

    // Partial unique index rejects a second active conversation for (senderA, waId)
    await assert.rejects(
      () =>
        prisma.whatsAppConversation.create({
          data: {
            customerRequirementId: req2.id,
            phoneNumberId: senderA,
            waId: contact.waId,
            isActive: true,
          },
        }),
      (err) => {
        assertPrismaErrorCode(err, "P2002");
        return true;
      }
    );

    // Closing conv1 allows a new active conversation for req2 while preserving conv1 history
    await prisma.whatsAppConversation.update({
      where: { id: conv1.id },
      data: {
        flowState: WhatsAppFlowState.MANUAL_HANDOFF,
        preferredTimeChoice: WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME,
        preferredContactTimeText: "Weekdays 6 PM - 7 PM IST",
        preferredTimeRespondedAt: new Date(),
        finalThankYouSentAt: new Date(),
        automationStoppedAt: new Date(),
        isActive: false,
      },
    });

    const conv2 = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: req2.id,
        phoneNumberId: senderA,
        waId: contact.waId,
        flowState: WhatsAppFlowState.WELCOME_PENDING,
        isActive: true,
      },
    });
    assert.equal(conv2.isActive, true);

    // Changing Meta sender number (senderB) works for existing requirement without schema changes
    const convSenderB = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: req1.id,
        phoneNumberId: senderB,
        waId: contact.waId,
        flowState: WhatsAppFlowState.COMPLETED_ANYTIME,
        preferredTimeChoice: WhatsAppTimePreferenceChoice.ANYTIME,
        isActive: true,
      },
    });
    assert.equal(convSenderB.phoneNumberId, senderB);

    // Future anonymous-to-registered account linking sets userId on WhatsAppConversation
    const user = await prisma.user.create({
      data: {
        email: `wa_user_${TEST_RUN_TAG}@example.com`,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(user.id);

    const linkedConv = await prisma.whatsAppConversation.update({
      where: { id: conv2.id },
      data: { userId: user.id },
    });
    assert.equal(linkedConv.userId, user.id);

    const userWithConvs = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { whatsappConversations: true },
    });
    assert.equal(userWithConvs.whatsappConversations.length, 1);
  });

  it("handles nullable unique columns, delivery/failure metadata, and deduplication on WhatsAppMessage", async () => {
    const contact = uniquePhone("1004");
    const senderId = `pn_msg_${TEST_RUN_TAG}`;
    const req = await createTestRequirement({
      fullName: `Msg Lead ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
    });

    const conv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: req.id,
        phoneNumberId: senderId,
        waId: contact.waId,
        flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
      },
    });

    // Multiple NULL metaMessageId and NULL idempotencyKey rows must be allowed
    const msgNull1 = await prisma.whatsAppMessage.create({
      data: {
        conversationId: conv.id,
        customerRequirementId: req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        metaMessageId: null,
        idempotencyKey: null,
        senderPhoneNumberId: senderId,
        recipientWaId: contact.waId,
        bodyText: "Queued outbound message 1",
        deliveryStatus: WhatsAppMessageStatus.QUEUED,
      },
    });

    const msgNull2 = await prisma.whatsAppMessage.create({
      data: {
        conversationId: conv.id,
        customerRequirementId: req.id,
        direction: WhatsAppMessageDirection.INBOUND,
        messageType: WhatsAppMessageType.TEXT,
        metaMessageId: null,
        idempotencyKey: null,
        senderPhoneNumberId: senderId,
        recipientWaId: contact.waId,
        bodyText: "Inbound fallback message 2",
        deliveryStatus: WhatsAppMessageStatus.RECEIVED,
      },
    });

    assert.notEqual(msgNull1.id, msgNull2.id);

    const wamid = `wamid.${TEST_RUN_TAG}.1`;
    const idemKey = `welcome:${req.id}:${TEST_RUN_TAG}`;
    const trackedMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: conv.id,
        customerRequirementId: req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEMPLATE,
        metaMessageId: wamid,
        idempotencyKey: idemKey,
        senderPhoneNumberId: senderId,
        recipientWaId: contact.waId,
        templateName: "maushuu_welcome_callback_preference",
        templateLanguage: "en",
        deliveryStatus: WhatsAppMessageStatus.READ,
        sentAt: new Date("2026-11-29T05:10:00.000Z"),
        deliveredAt: new Date("2026-11-29T05:10:02.000Z"),
        readAt: new Date("2026-11-29T05:10:15.000Z"),
        metaTimestamp: new Date("2026-11-29T05:10:00.000Z"),
        retryCount: 1,
        maxAttempts: 3,
      },
    });

    assert.equal(trackedMsg.metaMessageId, wamid);
    assert.equal(trackedMsg.deliveryStatus, WhatsAppMessageStatus.READ);

    // Duplicate non-null metaMessageId fails
    await assert.rejects(
      () =>
        prisma.whatsAppMessage.create({
          data: {
            conversationId: conv.id,
            customerRequirementId: req.id,
            direction: WhatsAppMessageDirection.INBOUND,
            messageType: WhatsAppMessageType.BUTTON_REPLY,
            metaMessageId: wamid,
            senderPhoneNumberId: senderId,
            recipientWaId: contact.waId,
            deliveryStatus: WhatsAppMessageStatus.RECEIVED,
          },
        }),
      (err) => {
        assertPrismaErrorCode(err, "P2002");
        return true;
      }
    );

    // Duplicate non-null idempotencyKey fails
    await assert.rejects(
      () =>
        prisma.whatsAppMessage.create({
          data: {
            conversationId: conv.id,
            customerRequirementId: req.id,
            direction: WhatsAppMessageDirection.OUTBOUND,
            messageType: WhatsAppMessageType.TEMPLATE,
            idempotencyKey: idemKey,
            senderPhoneNumberId: senderId,
            recipientWaId: contact.waId,
            deliveryStatus: WhatsAppMessageStatus.FAILED,
            failedAt: new Date(),
            metaErrorCode: 131030,
            metaErrorTitle: "Recipient phone number not in allowed list",
            metaErrorMessage: "Test allowlist check",
          },
        }),
      (err) => {
        assertPrismaErrorCode(err, "P2002");
        return true;
      }
    );
  });

  it("enforces WhatsAppWebhookEvent deduplication", async () => {
    const dedupeKey = `MSG:wamid.${TEST_RUN_TAG}.webhook1`;
    const event = await prisma.whatsAppWebhookEvent.create({
      data: {
        dedupeKey,
        eventType: WhatsAppWebhookEventType.INBOUND_MESSAGE,
        phoneNumberId: `pn_${TEST_RUN_TAG}`,
        metaMessageId: `wamid.${TEST_RUN_TAG}.webhook1`,
        waId: "919876543210",
        processingStatus: WhatsAppWebhookProcessingStatus.PROCESSED,
        payload: { sample: true },
        processedAt: new Date(),
      },
    });
    createdWebhookEventIds.push(event.id);

    const statusEvent = await prisma.whatsAppWebhookEvent.create({
      data: {
        dedupeKey: `STATUS:wamid.${TEST_RUN_TAG}.webhook1:delivered:1732857600`,
        eventType: WhatsAppWebhookEventType.MESSAGE_STATUS,
        processingStatus: WhatsAppWebhookProcessingStatus.RECEIVED,
      },
    });
    createdWebhookEventIds.push(statusEvent.id);

    const unknownEvent = await prisma.whatsAppWebhookEvent.create({
      data: {
        dedupeKey: `UNKNOWN:${TEST_RUN_TAG}`,
        eventType: WhatsAppWebhookEventType.UNKNOWN,
        processingStatus: WhatsAppWebhookProcessingStatus.IGNORED,
      },
    });
    createdWebhookEventIds.push(unknownEvent.id);

    await assert.rejects(
      () =>
        prisma.whatsAppWebhookEvent.create({
          data: {
            dedupeKey,
            eventType: WhatsAppWebhookEventType.INBOUND_MESSAGE,
          },
        }),
      (err) => {
        assertPrismaErrorCode(err, "P2002");
        return true;
      }
    );

    const inserted = await prisma.whatsAppWebhookEvent.createMany({
      data: [
        {
          dedupeKey,
          eventType: WhatsAppWebhookEventType.INBOUND_MESSAGE,
        },
      ],
      skipDuplicates: true,
    });
    assert.equal(inserted.count, 0);
  });

  it("protects historical WhatsApp records with RESTRICT FKs and preserves conversation on User delete (SetNull)", async () => {
    const contact = uniquePhone("1005");
    const senderId = `pn_fk_${TEST_RUN_TAG}`;
    const req = await createTestRequirement({
      fullName: `FK Guard Lead ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
    });

    const user = await prisma.user.create({
      data: {
        email: `wa_fk_user_${TEST_RUN_TAG}@example.com`,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(user.id);

    const consent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: req.id,
        phoneNormalized: contact.phoneNormalized,
        waId: contact.waId,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: CONSENT_WORDING_V1,
      },
    });

    const consentEvent = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: consent.id,
        customerRequirementId: req.id,
        phoneNormalized: contact.phoneNormalized,
        waId: contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: CONSENT_WORDING_V1,
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });

    const conv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: req.id,
        userId: user.id,
        phoneNumberId: senderId,
        waId: contact.waId,
        consentEventId: consentEvent.id,
        flowState: WhatsAppFlowState.COMPLETED_ANYTIME,
        preferredTimeChoice: WhatsAppTimePreferenceChoice.ANYTIME,
      },
    });

    await prisma.whatsAppMessage.create({
      data: {
        conversationId: conv.id,
        customerRequirementId: req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.INTERACTIVE_BUTTON,
        senderPhoneNumberId: senderId,
        recipientWaId: contact.waId,
        bodyText: "Quick reply prompt",
        deliveryStatus: WhatsAppMessageStatus.SENT,
      },
    });

    // Deleting CustomerRequirement fails with P2003 (onDelete: Restrict)
    await assert.rejects(
      () => prisma.customerRequirement.delete({ where: { id: req.id } }),
      (err) => {
        assertPrismaErrorCode(err, "P2003");
        return true;
      }
    );

    // Deleting WhatsAppConsentEvent is blocked at BEFORE DELETE trigger level
    await assert.rejects(
      () =>
        prisma.whatsAppConsentEvent.delete({ where: { id: consentEvent.id } }),
      (err) => {
        assertImmutabilityTriggerViolation(err, "deleted");
        return true;
      }
    );

    // Deleting WhatsAppConversation with messages fails with P2003 (onDelete: Restrict)
    await assert.rejects(
      () => prisma.whatsAppConversation.delete({ where: { id: conv.id } }),
      (err) => {
        assertPrismaErrorCode(err, "P2003");
        return true;
      }
    );

    // Deleting linked User sets WhatsAppConversation.userId = null while preserving history
    await prisma.user.delete({ where: { id: user.id } });
    const convAfterUserDelete =
      await prisma.whatsAppConversation.findUniqueOrThrow({
        where: { id: conv.id },
      });
    assert.equal(convAfterUserDelete.userId, null);
    assert.equal(convAfterUserDelete.customerRequirementId, req.id);
  });

  it("enforces database-level immutability on WhatsAppConsentEvent while allowing INSERT and updates to WhatsAppConsent and WhatsAppSuppression", async () => {
    const triggers = await prisma.$queryRaw<
      Array<{ tgname: string; tgenabled: string }>
    >`
      SELECT t.tgname, t.tgenabled::text AS tgenabled
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'WhatsAppConsentEvent'
        AND NOT t.tgisinternal
      ORDER BY t.tgname ASC
    `;

    assert.deepEqual(triggers, [
      { tgname: "trg_whatsapp_consent_event_immutable", tgenabled: "O" },
      { tgname: "trg_whatsapp_consent_event_no_truncate", tgenabled: "O" },
    ]);

    const contact = uniquePhone("1006");
    const req = await createTestRequirement({
      fullName: `Immutability Lead ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
    });

    const t1 = new Date("2026-11-29T06:00:00.000Z");
    const t2 = new Date("2026-11-29T06:05:00.000Z");
    const t3 = new Date("2026-11-29T06:10:00.000Z");

    // 1. INSERT succeeds normally for initial consent and subsequent revocation
    const consent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: req.id,
        phoneNormalized: contact.phoneNormalized,
        waId: contact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: t1,
        consentSource: WhatsAppConsentSource.WEB_POST_INTEREST_FORM,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: CONSENT_WORDING_V1,
        ipAddress: "203.0.113.55",
        userAgent: "ImmutabilityTest/1.0",
      },
    });

    const event1 = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: consent.id,
        customerRequirementId: req.id,
        phoneNormalized: contact.phoneNormalized,
        waId: contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_POST_INTEREST_FORM,
        consentTextSnapshot: CONSENT_WORDING_V1,
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: t1,
        ipAddress: "203.0.113.55",
        userAgent: "ImmutabilityTest/1.0",
      },
    });

    const event2 = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: consent.id,
        customerRequirementId: req.id,
        phoneNormalized: contact.phoneNormalized,
        waId: contact.waId,
        previousStatus: WhatsAppConsentStatus.GRANTED,
        newStatus: WhatsAppConsentStatus.REVOKED,
        eventType: WhatsAppConsentEventType.CONSENT_REVOKED,
        consentSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
        consentTextSnapshot: CONSENT_WORDING_V1,
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: t2,
        revocationReason: "Visitor replied STOP",
      },
    });

    // 2. UPDATE of an existing WhatsAppConsentEvent fails (Prisma & raw SQL)
    await assert.rejects(
      () =>
        prisma.whatsAppConsentEvent.update({
          where: { id: event1.id },
          data: { policyVersion: "tampered_v99" },
        }),
      (err) => {
        assertImmutabilityTriggerViolation(err, "updated");
        return true;
      }
    );

    await assert.rejects(
      () =>
        prisma.$executeRaw`
          UPDATE public."WhatsAppConsentEvent"
          SET "consentTextSnapshot" = 'tampered wording'
          WHERE "id" = ${event1.id}
        `,
      (err) => {
        assertImmutabilityTriggerViolation(err, "updated");
        return true;
      }
    );

    // 3. DELETE of an unreferenced existing WhatsAppConsentEvent fails (Prisma delete, deleteMany & raw SQL)
    await assert.rejects(
      () => prisma.whatsAppConsentEvent.delete({ where: { id: event1.id } }),
      (err) => {
        assertImmutabilityTriggerViolation(err, "deleted");
        return true;
      }
    );

    await assert.rejects(
      () =>
        prisma.whatsAppConsentEvent.deleteMany({
          where: { customerRequirementId: req.id },
        }),
      (err) => {
        assertImmutabilityTriggerViolation(err, "deleted");
        return true;
      }
    );

    await assert.rejects(
      () =>
        prisma.$executeRaw`
          DELETE FROM public."WhatsAppConsentEvent"
          WHERE "id" = ${event2.id}
        `,
      (err) => {
        assertImmutabilityTriggerViolation(err, "deleted");
        return true;
      }
    );

    // Verify stored events remain completely untouched
    const storedEvents = await prisma.whatsAppConsentEvent.findMany({
      where: { customerRequirementId: req.id },
      orderBy: { eventTimestamp: "asc" },
    });
    assert.equal(storedEvents.length, 2);
    assert.equal(storedEvents[0]!.policyVersion, "whatsapp_contact_v1");
    assert.equal(storedEvents[0]!.consentTextSnapshot, CONSENT_WORDING_V1);
    assert.equal(storedEvents[1]!.revocationReason, "Visitor replied STOP");

    // 4. Normal WhatsAppConsent projection updates still work
    const revokedConsent = await prisma.whatsAppConsent.update({
      where: { id: consent.id },
      data: {
        status: WhatsAppConsentStatus.REVOKED,
        revokedAt: t2,
        revocationSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
        revocationReason: "Visitor replied STOP",
      },
    });
    assert.equal(revokedConsent.status, WhatsAppConsentStatus.REVOKED);

    const regrantedEvent = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: consent.id,
        customerRequirementId: req.id,
        phoneNormalized: contact.phoneNormalized,
        waId: contact.waId,
        previousStatus: WhatsAppConsentStatus.REVOKED,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_REGRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: CONSENT_WORDING_V2,
        policyVersion: "whatsapp_contact_v2",
        eventTimestamp: t3,
      },
    });

    const regrantedConsent = await prisma.whatsAppConsent.update({
      where: { id: consent.id },
      data: {
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: t3,
        revokedAt: null,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v2",
        consentTextSnapshot: CONSENT_WORDING_V2,
        revocationSource: null,
        revocationReason: null,
      },
    });
    assert.equal(regrantedConsent.status, WhatsAppConsentStatus.GRANTED);
    assert.equal(regrantedConsent.policyVersion, "whatsapp_contact_v2");

    // 5. Normal WhatsAppSuppression updates still work
    await prisma.whatsAppSuppression.create({
      data: {
        waId: contact.waId,
        phoneNormalized: contact.phoneNormalized,
        suppressedAt: t2,
        reason: "STOP_KEYWORD",
        revocationEventId: event2.id,
        isActive: true,
      },
    });

    const clearedSuppression = await prisma.whatsAppSuppression.update({
      where: { waId: contact.waId },
      data: {
        isActive: false,
        reconsentedAt: t3,
        reconsentEventId: regrantedEvent.id,
      },
    });
    assert.equal(clearedSuppression.isActive, false);
    assert.equal(clearedSuppression.revocationEventId, event2.id);
    assert.equal(clearedSuppression.reconsentEventId, regrantedEvent.id);
  });
});

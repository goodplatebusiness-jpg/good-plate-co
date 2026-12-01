import "dotenv/config";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ActivityLevel,
  FitnessGoal,
  Gender,
  InterestStatus,
  NutritionCalculationStatus,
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
} from "../app/generated/prisma/client.ts";
import {
  DEFAULT_WHATSAPP_MESSAGE_CONFIG,
  WHATSAPP_BUTTON_PAYLOADS,
  computeMetaWebhookSignature,
  computeNextWhatsAppRetryAt,
  type EnvRecord,
} from "../lib/whatsapp/index.ts";
import { submitWhatsAppConsent } from "../lib/whatsapp/consent-dispatch.ts";
import {
  DEFAULT_STALE_QUEUED_MS,
  DEFAULT_UNCERTAIN_EXPIRY_MS,
  runWhatsAppRecoveryCycle,
} from "../lib/whatsapp/recovery-worker.ts";
import { handleWhatsAppWebhookPostRequest } from "../lib/whatsapp/webhook-processor.ts";
import { createTestPrismaClient } from "./helpers/test-db.ts";

const TEST_RUN_TAG = `wa_4e_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const TEST_PHONE_NUMBER_ID = "123456789012345";
const TEST_APP_SECRET = "mock_phase4e_app_secret_9876543210";
const TEST_VERIFY_TOKEN = "mock_phase4e_verify_token_123456";
const TEST_ACCESS_TOKEN = "mock_phase4e_access_token_secret_xyz123456";

const prisma = createTestPrismaClient();

const createdRequirementIds: string[] = [];
const createdWaIds: string[] = [];
const createdDedupeKeys: string[] = [];

function createMockEnabledEnv(overrides: EnvRecord = {}): EnvRecord {
  return {
    WHATSAPP_ENABLED: "true",
    WHATSAPP_API_VERSION: "v22.0",
    WHATSAPP_PHONE_NUMBER_ID: TEST_PHONE_NUMBER_ID,
    WHATSAPP_BUSINESS_ACCOUNT_ID: "987654321098765",
    WHATSAPP_SENDER_DISPLAY_NUMBER: "+919876543210",
    WHATSAPP_ACCESS_TOKEN: TEST_ACCESS_TOKEN,
    WHATSAPP_WELCOME_TEMPLATE_NAME: "maushuu_welcome_callback_preference",
    WHATSAPP_WELCOME_TEMPLATE_LANG: "en",
    WHATSAPP_CONSENT_POLICY_VERSION: "whatsapp_contact_v1",
    WHATSAPP_API_TIMEOUT_MS: "5000",
    WHATSAPP_APP_SECRET: TEST_APP_SECRET,
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: TEST_VERIFY_TOKEN,
    ...overrides,
  };
}

let phoneSeq = 1;
function uniqueContact(): {
  phone: string;
  phoneNormalized: string;
  waId: string;
} {
  phoneSeq += 1;
  const tail = String(2000000 + phoneSeq).slice(-7);
  const rand = String(Math.floor(10 + Math.random() * 89));
  const tenDigits = `8${rand}${tail}`;
  const waId = `91${tenDigits}`;
  createdWaIds.push(waId);
  return {
    phone: tenDigits,
    phoneNormalized: `+${waId}`,
    waId,
  };
}

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function buildWebhookPayload(params: {
  messages?: Array<Record<string, unknown>>;
  statuses?: Array<Record<string, unknown>>;
}): Record<string, unknown> {
  const value: Record<string, unknown> = {
    messaging_product: "whatsapp",
    metadata: {
      display_phone_number: "+919876543210",
      phone_number_id: TEST_PHONE_NUMBER_ID,
    },
  };
  if (params.messages) value.messages = params.messages;
  if (params.statuses) value.statuses = params.statuses;

  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "987654321098765",
        changes: [{ field: "messages", value }],
      },
    ],
  };
}

function makeSignedPostRequest(payloadObj: Record<string, unknown>): Request {
  const raw = JSON.stringify(payloadObj);
  const buf = Buffer.from(raw, "utf8");
  const signature = computeMetaWebhookSignature(buf, TEST_APP_SECRET);
  return new Request("http://127.0.0.1:3099/api/webhooks/whatsapp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Hub-Signature-256": signature,
    },
    body: new Uint8Array(buf),
  });
}

async function createConsentedInterestedLead(fullName?: string) {
  const contact = uniqueContact();
  const rawClaimToken = crypto.randomBytes(32).toString("hex");
  const req = await prisma.customerRequirement.create({
    data: {
      fullName: fullName ?? `Recovery Lead ${TEST_RUN_TAG}`,
      claimTokenHash: hashToken(rawClaimToken),
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
      age: 29,
      gender: Gender.MALE,
      heightCm: new Prisma.Decimal("174.00"),
      currentWeightKg: new Prisma.Decimal("72.00"),
      fitnessGoal: FitnessGoal.MAINTENANCE,
      activityLevel: ActivityLevel.MODERATELY_ACTIVE,
      nutritionCalculationStatus: NutritionCalculationStatus.CALCULATED,
      bmrCalculationMethod: "MIFFLIN_ST_JEOR",
      estimatedBmr: 1650,
      estimatedTdee: 2557,
      estimatedDailyCalories: 2557,
      estimatedProteinGrams: 140,
      estimatedCarbsGrams: 310,
      estimatedFatGrams: 80,
      macroFormulaVersion: "MAUSHUU_MACRO_V1",
      interestStatus: InterestStatus.INTERESTED,
      interestedAt: new Date(),
      consentAcceptedAt: new Date(),
    },
  });
  createdRequirementIds.push(req.id);
  return { req, rawClaimToken, contact };
}

describe("Phase 4E WhatsApp Reliability, Recovery & Retry Management", () => {
  after(async () => {
    try {
      if (createdDedupeKeys.length > 0) {
        await prisma.whatsAppWebhookEvent.deleteMany({
          where: { dedupeKey: { in: createdDedupeKeys } },
        });
      }
      if (createdRequirementIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            entityType: "CustomerRequirement",
            entityId: { in: createdRequirementIds },
          },
        });
        await prisma.whatsAppMessage.deleteMany({
          where: { customerRequirementId: { in: createdRequirementIds } },
        });
      }
      if (createdWaIds.length > 0) {
        await prisma.whatsAppWebhookEvent.deleteMany({
          where: { waId: { in: createdWaIds } },
        });
        await prisma.whatsAppSuppression.deleteMany({
          where: { waId: { in: createdWaIds } },
        });
      }
      if (createdRequirementIds.length > 0) {
        await prisma.whatsAppConversation.deleteMany({
          where: { customerRequirementId: { in: createdRequirementIds } },
        });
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
    } finally {
      await prisma.$disconnect();
    }
  });

  it("handles timeout after Meta acceptance, prevents blind retries, and reconciles via delayed status & out-of-order statuses", async () => {
    const env = createMockEnabledEnv();
    const { req, rawClaimToken, contact } = await createConsentedInterestedLead(
      "Aarav Sen"
    );

    // 1. Timeout during welcome dispatch -> WELCOME_PENDING, uncertain FAILED, nextRetryAt = null
    let welcomeSendCalls = 0;
    const timeoutRes = await submitWhatsAppConsent({
      requirementId: req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () => {
        welcomeSendCalls += 1;
        const err = new Error("Request aborted after Meta accepted payload");
        err.name = "AbortError";
        throw err;
      },
    });
    assert.equal(timeoutRes.body.dispatch.status, "UNCERTAIN_TIMEOUT");
    assert.equal(welcomeSendCalls, 1);

    const welcomeMsgBefore = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: timeoutRes.body.dispatch.messageId! },
    });
    assert.equal(welcomeMsgBefore.metaMessageId, null);
    assert.equal(welcomeMsgBefore.nextRetryAt, null);

    // 2. Recovery cycle must NEVER blindly retry the uncertain welcome message
    let recoveryCalls = 0;
    const cycle1 = await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        recoveryCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(recoveryCalls, 0);
    assert.equal(cycle1.claimedRetryCount, 0);
    assert.equal(cycle1.welcomeAdvancedCount, 0);

    // 3. Delayed READ status arrives BEFORE DELIVERED -> reconciles metaMessageId, clears uncertainty, advances WELCOME_PENDING
    const acceptedWamid = `wamid.${TEST_RUN_TAG}.delayed_read_1`;
    const readWebhook = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        buildWebhookPayload({
          statuses: [
            {
              id: acceptedWamid,
              status: "read",
              timestamp: String(Math.floor(Date.now() / 1000)),
              recipient_id: contact.waId,
            },
          ],
        })
      ),
      { db: prisma, env }
    );
    assert.equal(readWebhook.status, 200);

    const convAfterRead = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: timeoutRes.body.dispatch.conversationId! },
    });
    assert.equal(
      convAfterRead.flowState,
      WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE
    );

    const msgAfterRead = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: welcomeMsgBefore.id },
    });
    assert.equal(msgAfterRead.metaMessageId, acceptedWamid);
    assert.equal(msgAfterRead.deliveryStatus, WhatsAppMessageStatus.READ);
    assert.equal(
      (msgAfterRead.metadataJson as { deliveryOutcomeUncertain?: boolean })
        ?.deliveryOutcomeUncertain,
      false
    );

    // Late DELIVERED for same WAMID does NOT downgrade READ, and backfills deliveredAt
    const lateDeliveredRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        buildWebhookPayload({
          statuses: [
            {
              id: acceptedWamid,
              status: "delivered",
              timestamp: String(Math.floor(Date.now() / 1000) - 5),
              recipient_id: contact.waId,
            },
          ],
        })
      ),
      { db: prisma, env }
    );
    assert.equal(lateDeliveredRes.status, 200);
    const msgAfterLateDelivered =
      await prisma.whatsAppMessage.findUniqueOrThrow({
        where: { id: welcomeMsgBefore.id },
      });
    assert.equal(msgAfterLateDelivered.deliveryStatus, WhatsAppMessageStatus.READ);
    assert.ok(msgAfterLateDelivered.deliveredAt instanceof Date);

    // 4. Ambiguity safety: if 2 uncertain metaMessageId=null outbound messages exist for same waId, status webhook does NOT guess
    const ambLead = await createConsentedInterestedLead("Ambiguous Lead");
    const ambContact = ambLead.contact;
    const ambConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: ambLead.req.id,
        phoneNormalized: ambContact.phoneNormalized,
        waId: ambContact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: "consent",
      },
    });
    const ambEv = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: ambConsent.id,
        customerRequirementId: ambLead.req.id,
        phoneNormalized: ambContact.phoneNormalized,
        waId: ambContact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: "consent",
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    const ambConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: ambLead.req.id,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        waId: ambContact.waId,
        consentEventId: ambEv.id,
        flowState: WhatsAppFlowState.WELCOME_PENDING,
        isActive: true,
      },
    });
    await prisma.whatsAppMessage.createMany({
      data: [
        {
          conversationId: ambConv.id,
          customerRequirementId: ambLead.req.id,
          direction: WhatsAppMessageDirection.OUTBOUND,
          messageType: WhatsAppMessageType.TEMPLATE,
          idempotencyKey: `welcome:${ambConv.id}`,
          senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
          recipientWaId: ambContact.waId,
          deliveryStatus: WhatsAppMessageStatus.FAILED,
          metadataJson: { deliveryOutcomeUncertain: true },
        },
        {
          conversationId: ambConv.id,
          customerRequirementId: ambLead.req.id,
          direction: WhatsAppMessageDirection.OUTBOUND,
          messageType: WhatsAppMessageType.TEXT,
          idempotencyKey: `other:${ambConv.id}`,
          senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
          recipientWaId: ambContact.waId,
          deliveryStatus: WhatsAppMessageStatus.FAILED,
          metadataJson: { deliveryOutcomeUncertain: true },
        },
      ],
    });
    const ambWamid = `wamid.${TEST_RUN_TAG}.ambiguous_status`;
    const ambRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        buildWebhookPayload({
          statuses: [
            {
              id: ambWamid,
              status: "delivered",
              timestamp: String(Math.floor(Date.now() / 1000)),
              recipient_id: ambContact.waId,
            },
          ],
        })
      ),
      { db: prisma, env }
    );
    assert.equal(ambRes.status, 200);
    const ambDedupeKey = `status:${TEST_PHONE_NUMBER_ID}:${ambWamid}:delivered:${Math.floor(Date.now() / 1000)}`;
    const ambWebhookRow = await prisma.whatsAppWebhookEvent.findFirstOrThrow({
      where: { metaMessageId: ambWamid },
    });
    createdDedupeKeys.push(ambDedupeKey, ambWebhookRow.dedupeKey);
    assert.equal(
      ambWebhookRow.processingStatus,
      WhatsAppWebhookProcessingStatus.IGNORED
    );
    assert.equal(ambWebhookRow.errorMessage, "AMBIGUOUS_OUTBOUND_CANDIDATES");
  });

  it("reconciles customer YES/NO button reply during uncertain WELCOME_PENDING delivery and expires old uncertain welcome attempts", async () => {
    const env = createMockEnabledEnv();
    const { req, rawClaimToken, contact } = await createConsentedInterestedLead(
      "Diya Kapoor"
    );

    // 1. Timeout on welcome send leaves WELCOME_PENDING with metaMessageId=null
    const timeoutRes = await submitWhatsAppConsent({
      requirementId: req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () => {
        const err = new Error("Network drop");
        err.name = "AbortError";
        throw err;
      },
    });
    assert.equal(timeoutRes.body.dispatch.status, "UNCERTAIN_TIMEOUT");

    // 2. Customer clicks YES button before any status webhook reconciled WELCOME_PENDING
    const sentFollowUps: string[] = [];
    const contextWelcomeWamid = `wamid.${TEST_RUN_TAG}.customer_reconciled_welcome`;
    const btnRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        buildWebhookPayload({
          messages: [
            {
              from: contact.waId,
              id: `wamid.${TEST_RUN_TAG}.yes_during_uncertain`,
              timestamp: String(Math.floor(Date.now() / 1000)),
              context: { id: contextWelcomeWamid },
              type: "button",
              button: {
                payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES,
                text: "Yes, set a time",
              },
            },
          ],
        })
      ),
      {
        db: prisma,
        env,
        fetchImpl: async (_url, init) => {
          sentFollowUps.push(String(init?.body));
          return new Response(
            JSON.stringify({
              messages: [{ id: `wamid.${TEST_RUN_TAG}.followup_ok` }],
            }),
            { status: 200 }
          );
        },
      }
    );
    assert.equal(btnRes.status, 200);
    assert.equal(sentFollowUps.length, 1);

    const welcomeReconciled = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: timeoutRes.body.dispatch.messageId! },
    });
    assert.equal(
      welcomeReconciled.deliveryStatus,
      WhatsAppMessageStatus.DELIVERED
    );
    assert.equal(welcomeReconciled.metaMessageId, contextWelcomeWamid);
    assert.equal(
      (welcomeReconciled.metadataJson as { reconciledVia?: string })
        ?.reconciledVia,
      "INBOUND_BUTTON_REPLY"
    );

    const convAfterBtn = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: timeoutRes.body.dispatch.conversationId! },
    });
    assert.equal(
      convAfterBtn.flowState,
      WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT
    );
    assert.equal(
      convAfterBtn.preferredTimeChoice,
      WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME
    );

    // 3. Old uncertain WELCOME_PENDING past uncertainExpiryMs expires safely to FAILED without resending
    const expLead = await createConsentedInterestedLead("Expiring Lead");
    const expRes = await submitWhatsAppConsent({
      requirementId: expLead.req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: expLead.rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () => {
        const err = new Error("Timed out");
        err.name = "AbortError";
        throw err;
      },
    });
    const oldCreatedAt = new Date(Date.now() - DEFAULT_UNCERTAIN_EXPIRY_MS - 60_000);
    await prisma.$executeRaw`
      UPDATE "WhatsAppMessage"
      SET "createdAt" = ${oldCreatedAt}
      WHERE id = ${expRes.body.dispatch.messageId!}
    `;

    let expFetchCalls = 0;
    const expReport = await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        expFetchCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(expFetchCalls, 0);
    assert.ok(expReport.uncertainExpiredCount >= 1);
    const expiredConv = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: expRes.body.dispatch.conversationId! },
    });
    assert.equal(expiredConv.flowState, WhatsAppFlowState.FAILED);
    const expiredMsg = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: expRes.body.dispatch.messageId! },
    });
    assert.equal(
      (expiredMsg.metadataJson as { reconciliationExpired?: boolean })
        ?.reconciliationExpired,
      true
    );
  });

  it("handles stale QUEUED server interruption and WELCOME_PENDING recovery for ACCEPTED welcome messages", async () => {
    const env = createMockEnabledEnv();

    // 1. Orphaned QUEUED message (simulated server crash during Phase 2 HTTP call) -> marked uncertain FAILED, NEVER resent
    const crashLead = await createConsentedInterestedLead("Crash Interrupted");
    const crashConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: crashLead.req.id,
        phoneNormalized: crashLead.contact.phoneNormalized,
        waId: crashLead.contact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: "consent",
      },
    });
    const crashEv = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: crashConsent.id,
        customerRequirementId: crashLead.req.id,
        phoneNormalized: crashLead.contact.phoneNormalized,
        waId: crashLead.contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: "consent",
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    const crashConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: crashLead.req.id,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        waId: crashLead.contact.waId,
        consentEventId: crashEv.id,
        flowState: WhatsAppFlowState.WELCOME_PENDING,
        isActive: true,
      },
    });
    const crashMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: crashConv.id,
        customerRequirementId: crashLead.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEMPLATE,
        idempotencyKey: `welcome:${crashConv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: crashLead.contact.waId,
        deliveryStatus: WhatsAppMessageStatus.QUEUED,
      },
    });
    const staleAt = new Date(Date.now() - DEFAULT_STALE_QUEUED_MS - 30_000);
    await prisma.$executeRaw`
      UPDATE "WhatsAppMessage"
      SET "updatedAt" = ${staleAt}
      WHERE id = ${crashMsg.id}
    `;

    // 2. Partial crash after ACCEPTED saved on WhatsAppMessage while conversation is still WELCOME_PENDING
    const acceptedLead = await createConsentedInterestedLead("Accepted Pending");
    const accConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: acceptedLead.req.id,
        phoneNormalized: acceptedLead.contact.phoneNormalized,
        waId: acceptedLead.contact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: "consent",
      },
    });
    const accEv = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: accConsent.id,
        customerRequirementId: acceptedLead.req.id,
        phoneNormalized: acceptedLead.contact.phoneNormalized,
        waId: acceptedLead.contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: "consent",
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    const accConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: acceptedLead.req.id,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        waId: acceptedLead.contact.waId,
        consentEventId: accEv.id,
        flowState: WhatsAppFlowState.WELCOME_PENDING,
        isActive: true,
      },
    });
    await prisma.whatsAppMessage.create({
      data: {
        conversationId: accConv.id,
        customerRequirementId: acceptedLead.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEMPLATE,
        metaMessageId: `wamid.${TEST_RUN_TAG}.acc_pending`,
        idempotencyKey: `welcome:${accConv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: acceptedLead.contact.waId,
        deliveryStatus: WhatsAppMessageStatus.ACCEPTED,
        sentAt: new Date(),
      },
    });

    let metaCalls = 0;
    const cycle = await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        metaCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(metaCalls, 0);
    assert.ok(cycle.orphanedQueuedCount >= 1);
    assert.ok(cycle.welcomeAdvancedCount >= 1);

    const crashMsgAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: crashMsg.id },
    });
    assert.equal(crashMsgAfter.deliveryStatus, WhatsAppMessageStatus.FAILED);
    assert.equal(crashMsgAfter.metaErrorTitle, "INTERRUPTED_IN_FLIGHT");
    assert.equal(crashMsgAfter.nextRetryAt, null);
    assert.equal(
      (crashMsgAfter.metadataJson as { deliveryOutcomeUncertain?: boolean })
        ?.deliveryOutcomeUncertain,
      true
    );

    const accConvAfter = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: accConv.id },
    });
    assert.equal(
      accConvAfter.flowState,
      WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE
    );
  });

  it("schedules and retries HTTP 429 & JSON 5xx, blocks non-JSON 502/503/504, handles retry exhaustion, permanent errors, expired 24h windows, and concurrent workers", async () => {
    const env = createMockEnabledEnv();

    // Pure unit check on exponential backoff, jitter, and Retry-After cap
    const t0 = new Date("2026-11-29T10:00:00.000Z");
    const r1 = computeNextWhatsAppRetryAt({
      retryable: true,
      deliveryOutcomeUncertain: false,
      nextRetryCount: 1,
      maxAttempts: 3,
      now: t0,
      randomFn: () => 0.5, // floor(0.5 * 16) = +8s jitter -> 68s
    });
    assert.equal(r1?.toISOString(), "2026-11-29T10:01:08.000Z");
    const r2 = computeNextWhatsAppRetryAt({
      retryable: true,
      deliveryOutcomeUncertain: false,
      nextRetryCount: 2,
      maxAttempts: 3,
      retryAfterSeconds: 400,
      now: t0,
      randomFn: () => 0,
    });
    assert.equal(r2?.toISOString(), "2026-11-29T10:06:40.000Z");
    assert.equal(
      computeNextWhatsAppRetryAt({
        retryable: true,
        deliveryOutcomeUncertain: false,
        nextRetryCount: 3,
        maxAttempts: 3,
        now: t0,
      }),
      null
    );

    // 1. HTTP 429 -> schedules Retry-After; concurrent recovery workers retry exactly ONCE and advance conversation
    const rlLead = await createConsentedInterestedLead("Rate Limited Lead");
    await submitWhatsAppConsent({
      requirementId: rlLead.req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: rlLead.rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ error: { message: "Rate limited", code: 130429 } }),
          { status: 429, headers: { "Retry-After": "120" } }
        ),
    });

    const rlMsg = await prisma.whatsAppMessage.findFirstOrThrow({
      where: { customerRequirementId: rlLead.req.id },
    });
    assert.equal(rlMsg.deliveryStatus, WhatsAppMessageStatus.FAILED);
    assert.ok(rlMsg.nextRetryAt && rlMsg.nextRetryAt.getTime() > Date.now() + 90_000);
    // Conversation remains WELCOME_PENDING while retries remain
    const rlConvBefore = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: rlMsg.conversationId },
    });
    assert.equal(rlConvBefore.flowState, WhatsAppFlowState.WELCOME_PENDING);

    // Make due now and run 3 concurrent recovery workers -> exactly 1 Meta send
    await prisma.whatsAppMessage.update({
      where: { id: rlMsg.id },
      data: { nextRetryAt: new Date(Date.now() - 5_000) },
    });

    let rlMetaCalls = 0;
    const concReports = await Promise.all([
      runWhatsAppRecoveryCycle({
        db: prisma,
        env,
        fetchImpl: async () => {
          rlMetaCalls += 1;
          await new Promise((r) => setTimeout(r, 30));
          return new Response(
            JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.rl_ok` }] }),
            { status: 200 }
          );
        },
      }),
      runWhatsAppRecoveryCycle({
        db: prisma,
        env,
        fetchImpl: async () => {
          rlMetaCalls += 1;
          return new Response(
            JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.rl_extra` }] }),
            { status: 200 }
          );
        },
      }),
      runWhatsAppRecoveryCycle({
        db: prisma,
        env,
        fetchImpl: async () => {
          rlMetaCalls += 1;
          return new Response(
            JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.rl_extra2` }] }),
            { status: 200 }
          );
        },
      }),
    ]);
    assert.equal(rlMetaCalls, 1);
    const totalSucceeded = concReports.reduce(
      (sum, r) => sum + r.retriedSucceededCount,
      0
    );
    assert.equal(totalSucceeded, 1);
    const rlConvAfter = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: rlMsg.conversationId },
    });
    assert.equal(
      rlConvAfter.flowState,
      WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE
    );

    // 2. Definitive JSON 5xx retry -> succeeds on attempt 2, AND exhausts maxAttempts=3 to FAILED when failing repeatedly
    const tempLead = await createConsentedInterestedLead("Temp 5xx Exhaust");
    await submitWhatsAppConsent({
      requirementId: tempLead.req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: tempLead.rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: { message: "Temporary outage", code: 131000 },
          }),
          { status: 500 }
        ),
    });
    const tempMsg = await prisma.whatsAppMessage.findFirstOrThrow({
      where: { customerRequirementId: tempLead.req.id },
    });
    assert.ok(tempMsg.nextRetryAt instanceof Date);

    // Attempt 2 fails with JSON 500 -> schedules Attempt 3
    await prisma.whatsAppMessage.update({
      where: { id: tempMsg.id },
      data: { nextRetryAt: new Date(Date.now() - 1000) },
    });
    await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: { message: "Temporary outage 2", code: 131016 },
          }),
          { status: 503 }
        ),
    });
    const tempAfter2 = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: tempMsg.id },
    });
    assert.equal(tempAfter2.retryCount, 2);
    assert.ok(tempAfter2.nextRetryAt instanceof Date);

    // Attempt 3 fails with JSON 500 -> retryCount reaches maxAttempts (3), nextRetryAt = null, conversation -> FAILED
    await prisma.whatsAppMessage.update({
      where: { id: tempMsg.id },
      data: { nextRetryAt: new Date(Date.now() - 1000) },
    });
    await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: { message: "Temporary outage 3", code: 131000 },
          }),
          { status: 500 }
        ),
    });
    const tempAfter3 = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: tempMsg.id },
    });
    assert.equal(tempAfter3.retryCount, 3);
    assert.equal(tempAfter3.nextRetryAt, null);
    const tempConvAfter3 = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: tempMsg.conversationId },
    });
    assert.equal(tempConvAfter3.flowState, WhatsAppFlowState.FAILED);

    // Subsequent cycle never retries exhausted message
    let exhaustedCalls = 0;
    await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        exhaustedCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(exhaustedCalls, 0);

    // 3. Non-JSON 502 / 503 / 504 gateway responses -> UNCERTAIN, never auto-retried
    for (const statusCode of [502, 503, 504] as const) {
      const gwLead = await createConsentedInterestedLead(`Gateway ${statusCode}`);
      const gwRes = await submitWhatsAppConsent({
        requirementId: gwLead.req.id,
        input: {
          whatsappConsentAccepted: true,
          consentSource: "WEB_RESULTS_PAGE",
          reconsent: false,
        },
        explicitClaimToken: gwLead.rawClaimToken,
        cookieClaim: null,
        auth: null,
        ipAddress: "127.0.0.1",
        userAgent: null,
        db: prisma,
        env,
        fetchImpl: async () =>
          new Response("<html>502 Bad Gateway</html>", {
            status: statusCode,
            headers: { "Content-Type": "text/html" },
          }),
      });
      assert.equal(gwRes.body.dispatch.deliveryOutcomeUncertain, true);
      const gwMsg = await prisma.whatsAppMessage.findUniqueOrThrow({
        where: { id: gwRes.body.dispatch.messageId! },
      });
      assert.equal(gwMsg.nextRetryAt, null);
    }

    // 4. Permanent failures (401 auth, 132001 template, 131030 recipient) -> FAILED + nextRetryAt = null
    const permLead = await createConsentedInterestedLead("Permanent Fail");
    await submitWhatsAppConsent({
      requirementId: permLead.req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: permLead.rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: { message: "Template missing", code: 132001 },
          }),
          { status: 404 }
        ),
    });
    const permConv = await prisma.whatsAppConversation.findFirstOrThrow({
      where: { customerRequirementId: permLead.req.id },
    });
    assert.equal(permConv.flowState, WhatsAppFlowState.FAILED);

    // 5. Expired 24-hour customer service window for TEXT reply -> cancelled without calling Meta
    const winLead = await createConsentedInterestedLead("Expired Window");
    const winConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: winLead.req.id,
        phoneNormalized: winLead.contact.phoneNormalized,
        waId: winLead.contact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: "consent",
      },
    });
    const winEv = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: winConsent.id,
        customerRequirementId: winLead.req.id,
        phoneNormalized: winLead.contact.phoneNormalized,
        waId: winLead.contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: "consent",
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    const winConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: winLead.req.id,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        waId: winLead.contact.waId,
        consentEventId: winEv.id,
        flowState: WhatsAppFlowState.COMPLETED_ANYTIME,
        isActive: true,
        customerWindowExpiresAt: new Date(Date.now() - 60_000),
      },
    });
    const winMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: winConv.id,
        customerRequirementId: winLead.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        idempotencyKey: `final-thank-you:${winConv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: winLead.contact.waId,
        bodyText: DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouAnytime,
        deliveryStatus: WhatsAppMessageStatus.FAILED,
        retryCount: 1,
        maxAttempts: 3,
        nextRetryAt: new Date(Date.now() - 10_000),
      },
    });
    let winCalls = 0;
    const winReport = await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        winCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(winCalls, 0);
    assert.ok(winReport.cancelledPreRetryCount >= 1);
    const winMsgAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: winMsg.id },
    });
    assert.equal(winMsgAfter.deliveryStatus, WhatsAppMessageStatus.CANCELLED);
    assert.equal(winMsgAfter.cancellationReason, "CUSTOMER_WINDOW_EXPIRED");
  });

  it("enforces STOP, STOP confirmation non-retry, MANUAL_HANDOFF cancellation, OPTED_OUT protection, and FAILED webhook event recovery", async () => {
    const env = createMockEnabledEnv();

    // 1. STOP during pending retry cancels pending message; if stop-ack itself hits 429/500 it is NEVER retried
    const stopLead = await createConsentedInterestedLead("Stop Pending Retry");
    await submitWhatsAppConsent({
      requirementId: stopLead.req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: stopLead.rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ error: { message: "Temp error", code: 131000 } }),
          { status: 500 }
        ),
    });

    let stopAckCalls = 0;
    const stopWebhookRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        buildWebhookPayload({
          messages: [
            {
              from: stopLead.contact.waId,
              id: `wamid.${TEST_RUN_TAG}.stop_pending`,
              timestamp: String(Math.floor(Date.now() / 1000)),
              type: "text",
              text: { body: "STOP" },
            },
          ],
        })
      ),
      {
        db: prisma,
        env,
        fetchImpl: async () => {
          stopAckCalls += 1;
          // Simulate initial stop-ack hitting HTTP 429 -> must STILL NEVER retry
          return new Response(
            JSON.stringify({ error: { message: "Rate limited ack", code: 130429 } }),
            { status: 429, headers: { "Retry-After": "30" } }
          );
        },
      }
    );
    assert.equal(stopWebhookRes.status, 200);
    assert.equal(stopAckCalls, 1);

    const stopMsgs = await prisma.whatsAppMessage.findMany({
      where: { customerRequirementId: stopLead.req.id },
    });
    const welcomeAfterStop = stopMsgs.find((m) =>
      m.idempotencyKey?.startsWith("welcome:")
    );
    const ackAfterStop = stopMsgs.find((m) =>
      m.idempotencyKey?.startsWith("stop-ack:")
    );
    assert.equal(welcomeAfterStop?.deliveryStatus, WhatsAppMessageStatus.CANCELLED);
    assert.equal(ackAfterStop?.deliveryStatus, WhatsAppMessageStatus.FAILED);
    assert.equal(ackAfterStop?.nextRetryAt, null);

    // Even if another STOP message arrives or recovery runs, ZERO outbound sends occur and consent/suppression never revert
    let postStopRecoveryCalls = 0;
    await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        postStopRecoveryCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(postStopRecoveryCalls, 0);
    assert.equal(
      (
        await prisma.whatsAppConsent.findUniqueOrThrow({
          where: { customerRequirementId: stopLead.req.id },
        })
      ).status,
      WhatsAppConsentStatus.REVOKED
    );
    assert.equal(
      (
        await prisma.whatsAppSuppression.findUniqueOrThrow({
          where: { waId: stopLead.contact.waId },
        })
      ).isActive,
      true
    );

    // 2. MANUAL_HANDOFF cancels pending failed/queued automated thank-you messages and recovery never resends
    const mhLead = await createConsentedInterestedLead("Manual Handoff Cancel");
    const mhConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: mhLead.req.id,
        phoneNormalized: mhLead.contact.phoneNormalized,
        waId: mhLead.contact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: "consent",
      },
    });
    const mhEv = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: mhConsent.id,
        customerRequirementId: mhLead.req.id,
        phoneNormalized: mhLead.contact.phoneNormalized,
        waId: mhLead.contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: "consent",
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    const mhConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: mhLead.req.id,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        waId: mhLead.contact.waId,
        consentEventId: mhEv.id,
        flowState: WhatsAppFlowState.COMPLETED_WITH_TIME,
        preferredTimeChoice: WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME,
        preferredContactTimeText: "Evenings",
        isActive: true,
        customerWindowExpiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const mhPendingThankYou = await prisma.whatsAppMessage.create({
      data: {
        conversationId: mhConv.id,
        customerRequirementId: mhLead.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        idempotencyKey: `final-thank-you:${mhConv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: mhLead.contact.waId,
        bodyText: DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouWithTime,
        deliveryStatus: WhatsAppMessageStatus.FAILED,
        retryCount: 1,
        maxAttempts: 3,
        nextRetryAt: new Date(Date.now() - 5000),
      },
    });

    let mhCalls = 0;
    await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        buildWebhookPayload({
          messages: [
            {
              from: mhLead.contact.waId,
              id: `wamid.${TEST_RUN_TAG}.mh_enter`,
              timestamp: String(Math.floor(Date.now() / 1000)),
              type: "text",
              text: { body: "Can I see sample menu?" },
            },
          ],
        })
      ),
      {
        db: prisma,
        env,
        fetchImpl: async () => {
          mhCalls += 1;
          return new Response("{}", { status: 200 });
        },
      }
    );
    await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        mhCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(mhCalls, 0);
    const mhThankYouAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: mhPendingThankYou.id },
    });
    assert.equal(mhThankYouAfter.deliveryStatus, WhatsAppMessageStatus.CANCELLED);
    assert.equal(mhThankYouAfter.cancellationReason, "MANUAL_HANDOFF");

    // 3. OPTED_OUT conversation pre-existing with FAILED message -> Pass 1 hygiene cancels & 0 Meta sends
    const optLead = await createConsentedInterestedLead("Opted Out Protection");
    const optConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: optLead.req.id,
        phoneNormalized: optLead.contact.phoneNormalized,
        waId: optLead.contact.waId,
        status: WhatsAppConsentStatus.REVOKED,
        consentedAt: new Date(),
        revokedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        revocationSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: "consent",
      },
    });
    const optEv = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: optConsent.id,
        customerRequirementId: optLead.req.id,
        phoneNormalized: optLead.contact.phoneNormalized,
        waId: optLead.contact.waId,
        previousStatus: WhatsAppConsentStatus.GRANTED,
        newStatus: WhatsAppConsentStatus.REVOKED,
        eventType: WhatsAppConsentEventType.CONSENT_REVOKED,
        consentSource: WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD,
        consentTextSnapshot: "consent",
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    await prisma.whatsAppSuppression.create({
      data: {
        waId: optLead.contact.waId,
        phoneNormalized: optLead.contact.phoneNormalized,
        suppressedAt: new Date(),
        reason: "WHATSAPP_STOP_KEYWORD",
        revocationEventId: optEv.id,
        isActive: true,
      },
    });
    const optConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: optLead.req.id,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        waId: optLead.contact.waId,
        consentEventId: optEv.id,
        flowState: WhatsAppFlowState.OPTED_OUT,
        isActive: false,
      },
    });
    const optFailedMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: optConv.id,
        customerRequirementId: optLead.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        idempotencyKey: `pref-time-prompt:${optConv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: optLead.contact.waId,
        bodyText: "Should never send",
        deliveryStatus: WhatsAppMessageStatus.FAILED,
        nextRetryAt: new Date(Date.now() - 5000),
      },
    });
    let optCalls = 0;
    await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        optCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(optCalls, 0);
    assert.equal(
      (
        await prisma.whatsAppMessage.findUniqueOrThrow({
          where: { id: optFailedMsg.id },
        })
      ).deliveryStatus,
      WhatsAppMessageStatus.CANCELLED
    );

    // 4. Failed WhatsAppWebhookEvent recovery -> reclaimed cleanly with incremented retryCount
    const failedWhWamid = `wamid.${TEST_RUN_TAG}.failed_wh_retry`;
    const failedDedupeKey = `msg:${TEST_PHONE_NUMBER_ID}:${failedWhWamid}`;
    createdDedupeKeys.push(failedDedupeKey);
    await prisma.whatsAppWebhookEvent.create({
      data: {
        dedupeKey: failedDedupeKey,
        eventType: WhatsAppWebhookEventType.INBOUND_MESSAGE,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        metaMessageId: failedWhWamid,
        waId: mhLead.contact.waId,
        processingStatus: WhatsAppWebhookProcessingStatus.FAILED,
        errorMessage: "Simulated transient DB error",
        retryCount: 0,
      },
    });

    const reclaimRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        buildWebhookPayload({
          messages: [
            {
              from: mhLead.contact.waId,
              id: failedWhWamid,
              timestamp: String(Math.floor(Date.now() / 1000)),
              type: "text",
              text: { body: "Following up on manual chat" },
            },
          ],
        })
      ),
      { db: prisma, env }
    );
    assert.equal(reclaimRes.status, 200);
    const reclaimedWh = await prisma.whatsAppWebhookEvent.findUniqueOrThrow({
      where: { dedupeKey: failedDedupeKey },
    });
    assert.equal(
      reclaimedWh.processingStatus,
      WhatsAppWebhookProcessingStatus.PROCESSED
    );
    assert.equal(reclaimedWh.retryCount, 1);
    assert.equal(reclaimedWh.errorMessage, null);
  });

  it("handles NO button during uncertain welcome, TEXT retry backfilling finalThankYouSentAt, and permanent 401/131030 errors", async () => {
    const env = createMockEnabledEnv();

    // 1. NO button tap during uncertain WELCOME_PENDING -> reconciles welcome DELIVERED, completes anytime, sends thank-you once
    const noUncertainLead = await createConsentedInterestedLead("Rhea Roy");
    const noTimeoutRes = await submitWhatsAppConsent({
      requirementId: noUncertainLead.req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: noUncertainLead.rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () => {
        const err = new Error("Socket hang up");
        err.name = "AbortError";
        throw err;
      },
    });
    assert.equal(noTimeoutRes.body.dispatch.status, "UNCERTAIN_TIMEOUT");

    const noBtnRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        buildWebhookPayload({
          messages: [
            {
              from: noUncertainLead.contact.waId,
              id: `wamid.${TEST_RUN_TAG}.no_uncertain`,
              timestamp: String(Math.floor(Date.now() / 1000)),
              type: "interactive",
              interactive: {
                type: "button_reply",
                button_reply: {
                  id: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO,
                  title: "No, anytime is fine",
                },
              },
            },
          ],
        })
      ),
      {
        db: prisma,
        env,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              messages: [{ id: `wamid.${TEST_RUN_TAG}.thankyou_no_ok` }],
            }),
            { status: 200 }
          ),
      }
    );
    assert.equal(noBtnRes.status, 200);
    const convNoUncertain = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: noTimeoutRes.body.dispatch.conversationId! },
    });
    assert.equal(convNoUncertain.flowState, WhatsAppFlowState.COMPLETED_ANYTIME);
    assert.ok(convNoUncertain.finalThankYouSentAt instanceof Date);

    // 2. Definitively failed final-thank-you TEXT retry within 24h window -> succeeds and sets finalThankYouSentAt
    const txtLead = await createConsentedInterestedLead("Text Retry Lead");
    const txtConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: txtLead.req.id,
        phoneNormalized: txtLead.contact.phoneNormalized,
        waId: txtLead.contact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: "consent",
      },
    });
    const txtEv = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: txtConsent.id,
        customerRequirementId: txtLead.req.id,
        phoneNormalized: txtLead.contact.phoneNormalized,
        waId: txtLead.contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: "consent",
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    const txtConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: txtLead.req.id,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        waId: txtLead.contact.waId,
        consentEventId: txtEv.id,
        flowState: WhatsAppFlowState.COMPLETED_WITH_TIME,
        preferredTimeChoice: WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME,
        preferredContactTimeText: "Weekends 11 AM",
        isActive: true,
        customerWindowExpiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const txtMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: txtConv.id,
        customerRequirementId: txtLead.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        idempotencyKey: `final-thank-you:${txtConv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: txtLead.contact.waId,
        bodyText: DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouWithTime,
        deliveryStatus: WhatsAppMessageStatus.FAILED,
        retryCount: 1,
        maxAttempts: 3,
        nextRetryAt: new Date(Date.now() - 5_000),
      },
    });

    const txtReport = await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            messages: [{ id: `wamid.${TEST_RUN_TAG}.txt_retry_ok` }],
          }),
          { status: 200 }
        ),
    });
    assert.ok(txtReport.retriedSucceededCount >= 1);
    const txtMsgAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: txtMsg.id },
    });
    assert.equal(txtMsgAfter.deliveryStatus, WhatsAppMessageStatus.ACCEPTED);
    const txtConvAfter = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: txtConv.id },
    });
    assert.ok(txtConvAfter.finalThankYouSentAt instanceof Date);

    // 3. Permanent 401 auth and 131030 recipient errors set nextRetryAt=null & FAILED conversation
    for (const perm of [
      { status: 401, code: 190, msg: "Invalid OAuth access token" },
      { status: 400, code: 131030, msg: "Recipient phone not in allowed list" },
    ]) {
      const pLead = await createConsentedInterestedLead(`Perm ${perm.code}`);
      await submitWhatsAppConsent({
        requirementId: pLead.req.id,
        input: {
          whatsappConsentAccepted: true,
          consentSource: "WEB_RESULTS_PAGE",
          reconsent: false,
        },
        explicitClaimToken: pLead.rawClaimToken,
        cookieClaim: null,
        auth: null,
        ipAddress: "127.0.0.1",
        userAgent: null,
        db: prisma,
        env,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              error: { message: perm.msg, code: perm.code },
            }),
            { status: perm.status }
          ),
      });
      const pMsg = await prisma.whatsAppMessage.findFirstOrThrow({
        where: { customerRequirementId: pLead.req.id },
      });
      assert.equal(pMsg.nextRetryAt, null);
      const pConv = await prisma.whatsAppConversation.findUniqueOrThrow({
        where: { id: pMsg.conversationId },
      });
      assert.equal(pConv.flowState, WhatsAppFlowState.FAILED);
    }
  });

  it("verifies NETWORK_ERROR uncertainty, concurrent workers on due final-thank-you, and mid-batch STOP pre-flight gate abort", async () => {
    const env = createMockEnabledEnv();

    // 1. Network failure (TypeError: fetch failed) -> NETWORK_ERROR, uncertain=true, retryable=false, nextRetryAt=null, 0 retries
    const netLead = await createConsentedInterestedLead("Network Error Lead");
    const netConsentRes = await submitWhatsAppConsent({
      requirementId: netLead.req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: netLead.rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: async () => {
        throw new TypeError("fetch failed: ECONNRESET");
      },
    });
    assert.equal(netConsentRes.httpStatus, 201);
    assert.equal(netConsentRes.body.dispatch.status, "UNCERTAIN_TIMEOUT");
    assert.equal(netConsentRes.body.dispatch.deliveryOutcomeUncertain, true);

    const netMsg = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: netConsentRes.body.dispatch.messageId! },
    });
    assert.equal(netMsg.deliveryStatus, WhatsAppMessageStatus.FAILED);
    assert.equal(netMsg.metaErrorTitle, "NETWORK_ERROR");
    assert.equal(netMsg.nextRetryAt, null);
    assert.equal(
      (netMsg.metadataJson as { deliveryOutcomeUncertain?: boolean })
        ?.deliveryOutcomeUncertain,
      true
    );

    let netRetryCalls = 0;
    await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async () => {
        netRetryCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(netRetryCalls, 0);

    // 2. Two concurrent workers racing on the same due final-thank-you message -> 1 Meta call, no duplicate final thank-you
    const ftyLead = await createConsentedInterestedLead("Concurrent Final ThankYou");
    const ftyConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: ftyLead.req.id,
        phoneNormalized: ftyLead.contact.phoneNormalized,
        waId: ftyLead.contact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: "consent",
      },
    });
    const ftyEv = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: ftyConsent.id,
        customerRequirementId: ftyLead.req.id,
        phoneNormalized: ftyLead.contact.phoneNormalized,
        waId: ftyLead.contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: "consent",
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    const ftyConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: ftyLead.req.id,
        phoneNumberId: TEST_PHONE_NUMBER_ID,
        waId: ftyLead.contact.waId,
        consentEventId: ftyEv.id,
        flowState: WhatsAppFlowState.COMPLETED_WITH_TIME,
        preferredTimeChoice: WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME,
        preferredContactTimeText: "Weekdays 7 PM",
        isActive: true,
        customerWindowExpiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const ftyMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: ftyConv.id,
        customerRequirementId: ftyLead.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        idempotencyKey: `final-thank-you:${ftyConv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: ftyLead.contact.waId,
        bodyText: DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouWithTime,
        deliveryStatus: WhatsAppMessageStatus.FAILED,
        retryCount: 1,
        maxAttempts: 3,
        nextRetryAt: new Date(Date.now() - 5_000),
      },
    });

    let ftyMetaCalls = 0;
    const ftyCycles = await Promise.all([
      runWhatsAppRecoveryCycle({
        db: prisma,
        env,
        fetchImpl: async () => {
          ftyMetaCalls += 1;
          await new Promise((r) => setTimeout(r, 30));
          return new Response(
            JSON.stringify({
              messages: [{ id: `wamid.${TEST_RUN_TAG}.fty_conc_1` }],
            }),
            { status: 200 }
          );
        },
      }),
      runWhatsAppRecoveryCycle({
        db: prisma,
        env,
        fetchImpl: async () => {
          ftyMetaCalls += 1;
          return new Response(
            JSON.stringify({
              messages: [{ id: `wamid.${TEST_RUN_TAG}.fty_conc_2` }],
            }),
            { status: 200 }
          );
        },
      }),
    ]);
    assert.equal(ftyMetaCalls, 1);
    assert.equal(
      ftyCycles.reduce((sum, r) => sum + r.retriedSucceededCount, 0),
      1
    );
    const ftyRows = await prisma.whatsAppMessage.findMany({
      where: { conversationId: ftyConv.id },
    });
    assert.equal(ftyRows.length, 1);
    assert.equal(ftyRows[0]!.id, ftyMsg.id);
    assert.equal(ftyRows[0]!.deliveryStatus, WhatsAppMessageStatus.ACCEPTED);
    const ftyConvAfter = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: ftyConv.id },
    });
    assert.ok(ftyConvAfter.finalThankYouSentAt instanceof Date);

    // 3. Deterministic mid-batch STOP pre-flight gate abort + concurrent worker STOP race
    const batchLeadA = await createConsentedInterestedLead("Batch Lead A");
    const batchLeadB = await createConsentedInterestedLead("Batch Lead B");
    for (const [idx, lead] of [batchLeadA, batchLeadB].entries()) {
      await submitWhatsAppConsent({
        requirementId: lead.req.id,
        input: {
          whatsappConsentAccepted: true,
          consentSource: "WEB_RESULTS_PAGE",
          reconsent: false,
        },
        explicitClaimToken: lead.rawClaimToken,
        cookieClaim: null,
        auth: null,
        ipAddress: "127.0.0.1",
        userAgent: null,
        db: prisma,
        env,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({ error: { message: "Temp 500", code: 131000 } }),
            { status: 500 }
          ),
      });
      await prisma.whatsAppMessage.updateMany({
        where: { customerRequirementId: lead.req.id },
        data: {
          // Ensure Lead A is ordered strictly before Lead B in Phase 1 batch claim
          nextRetryAt: new Date(Date.now() - (20_000 - idx * 5_000)),
        },
      });
    }

    let leadAMetaCalls = 0;
    let leadBMetaCalls = 0;
    let leadBStopAckCalls = 0;

    // Phase 1 claims BOTH Lead A and Lead B as QUEUED. During Lead A's send, Lead B sends STOP (and a second STOP),
    // committing revocation + suppression BEFORE Lead B reaches its final pre-flight authorization gate!
    const preFlightRaceReport = await runWhatsAppRecoveryCycle({
      db: prisma,
      env,
      fetchImpl: async (_input, init) => {
        const parsedBody = JSON.parse(String(init?.body ?? "{}")) as {
          to?: string;
        };
        if (parsedBody.to === batchLeadA.contact.waId) {
          leadAMetaCalls += 1;
          // Commit STOP for Lead B while Lead B's retry is already claimed as QUEUED in memory
          const stopRes1 = await handleWhatsAppWebhookPostRequest(
            makeSignedPostRequest(
              buildWebhookPayload({
                messages: [
                  {
                    from: batchLeadB.contact.waId,
                    id: `wamid.${TEST_RUN_TAG}.midbatch_stop_1`,
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: "text",
                    text: { body: "STOP" },
                  },
                ],
              })
            ),
            {
              db: prisma,
              env,
              fetchImpl: async () => {
                leadBStopAckCalls += 1;
                return new Response(
                  JSON.stringify({
                    messages: [{ id: `wamid.${TEST_RUN_TAG}.stop_ack_b1` }],
                  }),
                  { status: 200 }
                );
              },
            }
          );
          assert.equal(stopRes1.status, 200);

          // A second STOP from Lead B must NOT send a second STOP confirmation
          const stopRes2 = await handleWhatsAppWebhookPostRequest(
            makeSignedPostRequest(
              buildWebhookPayload({
                messages: [
                  {
                    from: batchLeadB.contact.waId,
                    id: `wamid.${TEST_RUN_TAG}.midbatch_stop_2`,
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: "text",
                    text: { body: "unsubscribe" },
                  },
                ],
              })
            ),
            {
              db: prisma,
              env,
              fetchImpl: async () => {
                leadBStopAckCalls += 1;
                return new Response("{}", { status: 200 });
              },
            }
          );
          assert.equal(stopRes2.status, 200);

          return new Response(
            JSON.stringify({
              messages: [{ id: `wamid.${TEST_RUN_TAG}.lead_a_ok` }],
            }),
            { status: 200 }
          );
        }

        if (parsedBody.to === batchLeadB.contact.waId) {
          leadBMetaCalls += 1;
        }
        return new Response(
          JSON.stringify({
            messages: [{ id: `wamid.${TEST_RUN_TAG}.unexpected` }],
          }),
          { status: 200 }
        );
      },
    });

    assert.equal(leadAMetaCalls, 1);
    assert.equal(leadBMetaCalls, 0);
    assert.equal(leadBStopAckCalls, 1);
    assert.equal(preFlightRaceReport.abortedAtPreFlightCount, 1);

    const leadBWelcomeAfter = await prisma.whatsAppMessage.findFirstOrThrow({
      where: {
        customerRequirementId: batchLeadB.req.id,
        idempotencyKey: { startsWith: "welcome:" },
      },
    });
    assert.equal(leadBWelcomeAfter.deliveryStatus, WhatsAppMessageStatus.CANCELLED);
    assert.equal(leadBWelcomeAfter.cancellationReason, "CUSTOMER_OPTED_OUT");
    assert.equal(leadBWelcomeAfter.nextRetryAt, null);

    const leadBConvAfter = await prisma.whatsAppConversation.findFirstOrThrow({
      where: { customerRequirementId: batchLeadB.req.id },
    });
    assert.equal(leadBConvAfter.flowState, WhatsAppFlowState.OPTED_OUT);
    assert.equal(leadBConvAfter.isActive, false);

    const leadBConsentAfter = await prisma.whatsAppConsent.findUniqueOrThrow({
      where: { customerRequirementId: batchLeadB.req.id },
    });
    assert.equal(leadBConsentAfter.status, WhatsAppConsentStatus.REVOKED);

    const leadBSuppAfter = await prisma.whatsAppSuppression.findUniqueOrThrow({
      where: { waId: batchLeadB.contact.waId },
    });
    assert.equal(leadBSuppAfter.isActive, true);
  });
});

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
  WhatsAppWebhookProcessingStatus,
} from "../app/generated/prisma/client.ts";
import {
  DEFAULT_WHATSAPP_MESSAGE_CONFIG,
  MAX_PREFERRED_CONTACT_TIME_LENGTH,
  MAX_WHATSAPP_WEBHOOK_BODY_BYTES,
  WHATSAPP_BUTTON_PAYLOADS,
  computeMetaWebhookSignature,
  isExactOptOutKeyword,
  type EnvRecord,
} from "../lib/whatsapp/index.ts";
import { PREFERRED_TIME_TOO_LONG_PROMPT } from "../lib/whatsapp/webhook-security.ts";
import {
  handleWhatsAppWebhookGetRequest,
  handleWhatsAppWebhookPostRequest,
} from "../lib/whatsapp/webhook-processor.ts";
import { createTestPrismaClient } from "./helpers/test-db.ts";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3099";
const TEST_RUN_TAG = `wa_4d_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

// Test credentials match HTTP server env vars ONLY when webhook integration server is enabled
const TEST_PHONE_NUMBER_ID = "123456789012345";
const TEST_APP_SECRET =
  process.env.WHATSAPP_APP_SECRET ?? "mock_phase4d_app_secret_9876543210";
const TEST_VERIFY_TOKEN =
  process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "mock_phase4d_verify_token_123456";
const TEST_ACCESS_TOKEN = "mock_phase4d_access_token_secret_xyz123456";

const prisma = createTestPrismaClient();

const createdRequirementIds: string[] = [];
const createdWaIds: string[] = [];
const createdDedupeKeys: string[] = [];

function createMockWebhookEnv(overrides: EnvRecord = {}): EnvRecord {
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
  const tail = String(1000000 + phoneSeq).slice(-7);
  const rand = String(Math.floor(10 + Math.random() * 89));
  const tenDigits = `9${rand}${tail}`;
  const waId = `91${tenDigits}`;
  createdWaIds.push(waId);
  return {
    phone: tenDigits,
    phoneNormalized: `+${waId}`,
    waId,
  };
}

function buildWebhookPayload(params: {
  phoneNumberId?: string;
  messages?: Array<Record<string, unknown>>;
  statuses?: Array<Record<string, unknown>>;
}): Record<string, unknown> {
  const value: Record<string, unknown> = {
    messaging_product: "whatsapp",
    metadata: {
      display_phone_number: "+919876543210",
      phone_number_id: params.phoneNumberId ?? TEST_PHONE_NUMBER_ID,
    },
  };
  if (params.messages) {
    value.messages = params.messages;
  }
  if (params.statuses) {
    value.statuses = params.statuses;
  }

  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "987654321098765",
        changes: [
          {
            field: "messages",
            value,
          },
        ],
      },
    ],
  };
}

function makeSignedPostRequest(
  rawBody: string | Buffer,
  options?: {
    appSecret?: string;
    signatureOverride?: string | null;
    extraHeaders?: Record<string, string>;
  }
): Request {
  const buf = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(rawBody, "utf8");
  const signature: string | null =
    options?.signatureOverride !== undefined
      ? options.signatureOverride
      : computeMetaWebhookSignature(buf, options?.appSecret ?? TEST_APP_SECRET);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.extraHeaders ?? {}),
  };
  if (typeof signature === "string") {
    headers["X-Hub-Signature-256"] = signature;
  }

  return new Request(`${BASE_URL}/api/webhooks/whatsapp`, {
    method: "POST",
    headers,
    body: new Uint8Array(buf),
  });
}

async function seedConversationFixture(params: {
  flowState: WhatsAppFlowState;
  isActive?: boolean;
  fullName?: string;
  withGrantedConsent?: boolean;
  withWelcomeMessage?: boolean;
  attemptNumber?: number;
  contact?: { phone: string; phoneNormalized: string; waId: string };
  preferredTimeChoice?: WhatsAppTimePreferenceChoice | null;
  preferredContactTimeText?: string | null;
  finalThankYouSentAt?: Date | null;
  automationStoppedAt?: Date | null;
}) {
  const contact = params.contact ?? uniqueContact();
  const now = new Date();
  const req = await prisma.customerRequirement.create({
    data: {
      fullName: params.fullName ?? `Webhook Visitor ${TEST_RUN_TAG}`,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
      age: 30,
      gender: Gender.FEMALE,
      heightCm: new Prisma.Decimal("164.00"),
      currentWeightKg: new Prisma.Decimal("62.00"),
      fitnessGoal: FitnessGoal.GENERAL_WELLNESS,
      activityLevel: ActivityLevel.MODERATELY_ACTIVE,
      nutritionCalculationStatus: NutritionCalculationStatus.CALCULATED,
      bmrCalculationMethod: "MIFFLIN_ST_JEOR",
      estimatedBmr: 1340,
      estimatedTdee: 2077,
      estimatedDailyCalories: 2077,
      estimatedProteinGrams: 115,
      estimatedCarbsGrams: 245,
      estimatedFatGrams: 64,
      macroFormulaVersion: "MAUSHUU_MACRO_V1",
      interestStatus: InterestStatus.INTERESTED,
      interestedAt: now,
      consentAcceptedAt: now,
    },
  });
  createdRequirementIds.push(req.id);

  let consentEventId: string | null = null;
  if (params.withGrantedConsent !== false) {
    const consent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: req.id,
        phoneNormalized: contact.phoneNormalized,
        waId: contact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: now,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot:
          "Yes, send me WhatsApp updates from Maushuu regarding my meal consultation.",
      },
    });
    const ev = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: consent.id,
        customerRequirementId: req.id,
        phoneNormalized: contact.phoneNormalized,
        waId: contact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: consent.consentTextSnapshot,
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: now,
      },
    });
    consentEventId = ev.id;
  }

  const isActive =
    params.isActive ??
    (params.flowState === WhatsAppFlowState.OPTED_OUT ? false : true);

  const conv = await prisma.whatsAppConversation.create({
    data: {
      customerRequirementId: req.id,
      phoneNumberId: TEST_PHONE_NUMBER_ID,
      waId: contact.waId,
      attemptNumber: params.attemptNumber ?? 1,
      consentEventId,
      flowState: params.flowState,
      isActive,
      preferredTimeChoice: params.preferredTimeChoice ?? null,
      preferredContactTimeText: params.preferredContactTimeText ?? null,
      finalThankYouSentAt: params.finalThankYouSentAt ?? null,
      automationStoppedAt: params.automationStoppedAt ?? null,
      lastOutboundAt: now,
    },
  });

  let welcomeMetaMessageId: string | null = null;
  if (params.withWelcomeMessage !== false) {
    welcomeMetaMessageId = `wamid.${TEST_RUN_TAG}.welcome.${crypto.randomUUID()}`;
    await prisma.whatsAppMessage.create({
      data: {
        conversationId: conv.id,
        customerRequirementId: req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEMPLATE,
        metaMessageId: welcomeMetaMessageId,
        idempotencyKey: `welcome:${conv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: contact.waId,
        templateName: "maushuu_welcome_callback_preference",
        templateLanguage: "en",
        bodyText: "Welcome!",
        deliveryStatus: WhatsAppMessageStatus.ACCEPTED,
        sentAt: now,
      },
    });
  }

  return { req, conv, contact, welcomeMetaMessageId };
}

describe("Phase 4D WhatsApp Inbound Webhooks & Conversation State Machine", () => {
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

  it("handles GET webhook verification, fails closed when disabled, and enforces raw-body HMAC signature, size limit, and Phone Number ID checks", async () => {
    const env = createMockWebhookEnv();

    // 1. Disabled mode fails closed (503) for GET & POST
    const disabledEnv = createMockWebhookEnv({ WHATSAPP_ENABLED: "false" });
    const getDisabled = handleWhatsAppWebhookGetRequest(
      new Request(
        `${BASE_URL}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=chal_123`
      ),
      { env: disabledEnv }
    );
    assert.equal(getDisabled.status, 503);

    const postDisabled = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(JSON.stringify(buildWebhookPayload({}))),
      { db: prisma, env: disabledEnv }
    );
    assert.equal(postDisabled.status, 503);

    // 2. Valid GET verification returns 200 text/plain exact challenge
    const challenge = "meta_challenge_987654321_abc";
    const getValid = handleWhatsAppWebhookGetRequest(
      new Request(
        `${BASE_URL}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=${challenge}`
      ),
      { env }
    );
    assert.equal(getValid.status, 200);
    assert.equal(getValid.headers.get("cache-control"), "no-store");
    assert.equal(getValid.headers.get("x-content-type-options"), "nosniff");
    assert.ok(getValid.headers.get("content-type")?.startsWith("text/plain"));
    assert.equal(await getValid.text(), challenge);

    // 3. Invalid verify token -> 403; missing params -> 400
    const getWrongToken = handleWhatsAppWebhookGetRequest(
      new Request(
        `${BASE_URL}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong_token_value&hub.challenge=${challenge}`
      ),
      { env }
    );
    assert.equal(getWrongToken.status, 403);

    const getMissingParams = handleWhatsAppWebhookGetRequest(
      new Request(`${BASE_URL}/api/webhooks/whatsapp?hub.mode=unsubscribe`),
      { env }
    );
    assert.equal(getMissingParams.status, 400);

    // 4. POST signature verification: missing, malformed, and wrong secret -> 401 before DB access
    const sampleBody = JSON.stringify(
      buildWebhookPayload({
        messages: [
          {
            from: "919876500001",
            id: `wamid.${TEST_RUN_TAG}.nosig`,
            timestamp: "1732876000",
            type: "text",
            text: { body: "hello" },
          },
        ],
      })
    );
    assert.equal(
      (
        await handleWhatsAppWebhookPostRequest(
          makeSignedPostRequest(sampleBody, { signatureOverride: null }),
          { db: prisma, env }
        )
      ).status,
      401
    );
    assert.equal(
      (
        await handleWhatsAppWebhookPostRequest(
          makeSignedPostRequest(sampleBody, {
            signatureOverride: "sha256=not-hex",
          }),
          { db: prisma, env }
        )
      ).status,
      401
    );
    assert.equal(
      (
        await handleWhatsAppWebhookPostRequest(
          makeSignedPostRequest(sampleBody, {
            appSecret: "wrong_app_secret_000000000000",
          }),
          { db: prisma, env }
        )
      ).status,
      401
    );
    assert.equal(
      await prisma.whatsAppWebhookEvent.count({
        where: { metaMessageId: `wamid.${TEST_RUN_TAG}.nosig` },
      }),
      0
    );

    // 5. Raw-body verification with non-canonical JSON formatting and UTF-8 Unicode preserves exact wire signature match
    const formattedUnicodeBody =
      '{\n  "object" : "whatsapp_business_account",\n  "note"   : "नमस्ते 🙏 Maushuu",\n  "entry"  : []\n}';
    const rawWsRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(formattedUnicodeBody),
      { db: prisma, env }
    );
    assert.equal(rawWsRes.status, 200);

    // 6. Oversized payload > 256 KB -> 413
    const oversizePayload = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [],
      padding: "x".repeat(MAX_WHATSAPP_WEBHOOK_BODY_BYTES + 64),
    });
    const oversizeRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(oversizePayload),
      { db: prisma, env }
    );
    assert.equal(oversizeRes.status, 413);

    // 7. Invalid destination phone_number_id -> 200 with IGNORED webhook event and 0 outbound sends
    const badPhoneWamid = `wamid.${TEST_RUN_TAG}.badphone`;
    let metaCalls = 0;
    const badPhoneRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            phoneNumberId: "999999999999999",
            messages: [
              {
                from: "919811110000",
                id: badPhoneWamid,
                timestamp: "1732876005",
                type: "text",
                text: { body: "Hi" },
              },
            ],
          })
        )
      ),
      {
        db: prisma,
        env,
        fetchImpl: async () => {
          metaCalls += 1;
          return new Response("{}", { status: 200 });
        },
      }
    );
    assert.equal(badPhoneRes.status, 200);
    assert.equal(metaCalls, 0);
    const badPhoneDedupeKey = `msg:999999999999999:${badPhoneWamid}`;
    createdDedupeKeys.push(badPhoneDedupeKey);
    const badPhoneEv = await prisma.whatsAppWebhookEvent.findUniqueOrThrow({
      where: { dedupeKey: badPhoneDedupeKey },
    });
    assert.equal(
      badPhoneEv.processingStatus,
      WhatsAppWebhookProcessingStatus.IGNORED
    );
    assert.equal(badPhoneEv.errorMessage, "UNRECOGNIZED_PHONE_NUMBER_ID");
  });

  it("supports both button formats (button & interactive), YES/NO transitions, duplicate/repeated replies, preferred time, blank/oversized text, and substring STOP safety", async () => {
    const env = createMockWebhookEnv();
    const sentMessages: Array<{ to: string; body: string }> = [];
    let wamidSeq = 0;
    const mockFetch: typeof fetch = async (_url, init) => {
      wamidSeq += 1;
      const parsed = JSON.parse(String(init?.body)) as {
        to: string;
        text?: { body: string };
      };
      sentMessages.push({
        to: parsed.to,
        body: parsed.text?.body ?? "",
      });
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.out.${wamidSeq}` }] }),
        { status: 200 }
      );
    };

    // --- Flow A: YES (message.type="button") -> Preferred Time (whitespace + "stop" substring) -> Oversized check on another conv ---
    const flowA = await seedConversationFixture({
      flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
      fullName: "Meera Nair",
    });

    const yesWamid = `wamid.${TEST_RUN_TAG}.yes.1`;
    const yesPayload = JSON.stringify(
      buildWebhookPayload({
        messages: [
          {
            from: flowA.contact.waId,
            id: yesWamid,
            timestamp: "1732876100",
            context: { id: flowA.welcomeMetaMessageId },
            type: "button",
            button: {
              payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES,
              text: "Yes, set a time",
            },
          },
        ],
      })
    );

    const yesRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(yesPayload),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(yesRes.status, 200);
    assert.equal(sentMessages.length, 1);
    assert.equal(
      sentMessages[0]?.body,
      DEFAULT_WHATSAPP_MESSAGE_CONFIG.preferredTimeFollowUpPrompt
    );

    const convAAfterYes = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: flowA.conv.id },
    });
    assert.equal(
      convAAfterYes.flowState,
      WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT
    );
    assert.equal(
      convAAfterYes.preferredTimeChoice,
      WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME
    );
    assert.ok(convAAfterYes.preferredTimeRespondedAt instanceof Date);

    // Duplicate YES webhook delivery -> ignored cleanly, zero duplicate sends
    const dupYesRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(yesPayload),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(dupYesRes.status, 200);
    assert.equal(sentMessages.length, 1);

    // Repeated new YES/NO button click after state moved -> inbound stored, NO duplicate prompt, NO state corruption
    const repeatYesWamid = `wamid.${TEST_RUN_TAG}.yes.repeat`;
    const repeatYesRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: flowA.contact.waId,
                id: repeatYesWamid,
                timestamp: "1732876120",
                context: { id: flowA.welcomeMetaMessageId },
                type: "button",
                button: {
                  payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO,
                  text: "No, anytime is fine",
                },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(repeatYesRes.status, 200);
    assert.equal(sentMessages.length, 1);
    assert.equal(
      (
        await prisma.whatsAppConversation.findUniqueOrThrow({
          where: { id: flowA.conv.id },
        })
      ).flowState,
      WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT
    );

    // Blank preferred time text -> rejected as completed preference, stays AWAITING_PREFERRED_TIME_TEXT
    const blankRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: flowA.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.blank`,
                timestamp: "1732876130",
                type: "text",
                text: { body: "   \n\t   " },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(blankRes.status, 200);
    assert.equal(sentMessages.length, 1);
    const convAfterBlank = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: flowA.conv.id },
    });
    assert.equal(
      convAfterBlank.flowState,
      WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT
    );
    assert.equal(convAfterBlank.preferredContactTimeText, null);

    // Valid preferred time containing "stop" substring -> NOT treated as STOP! Saves trimmed text + sends final thank-you
    const timeTextRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: flowA.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.time`,
                timestamp: "1732876140",
                type: "text",
                text: { body: "   Weekdays after I stop work around 6:30 PM   " },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(timeTextRes.status, 200);
    assert.equal(sentMessages.length, 2);
    assert.equal(
      sentMessages[1]?.body,
      DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouWithTime
    );

    const convAfterTime = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: flowA.conv.id },
    });
    assert.equal(convAfterTime.flowState, WhatsAppFlowState.COMPLETED_WITH_TIME);
    assert.equal(
      convAfterTime.preferredContactTimeText,
      "Weekdays after I stop work around 6:30 PM"
    );
    assert.ok(convAfterTime.finalThankYouSentAt instanceof Date);
    assert.ok(convAfterTime.automationStoppedAt instanceof Date);

    // --- Flow B: NO via interactive.button_reply + repeated NO button ---
    const flowB = await seedConversationFixture({
      flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
      fullName: "Kabir Verma",
    });

    const noRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: flowB.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.no.1`,
                timestamp: "1732876200",
                type: "interactive",
                interactive: {
                  type: "button_reply",
                  button_reply: {
                    id: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO,
                    title: "Different Label Ignore Text",
                  },
                },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(noRes.status, 200);
    assert.equal(sentMessages.length, 3);
    assert.equal(
      sentMessages[2]?.body,
      DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouAnytime
    );

    const convBAfterNo = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: flowB.conv.id },
    });
    assert.equal(convBAfterNo.flowState, WhatsAppFlowState.COMPLETED_ANYTIME);
    assert.equal(
      convBAfterNo.preferredTimeChoice,
      WhatsAppTimePreferenceChoice.ANYTIME
    );
    assert.ok(convBAfterNo.finalThankYouSentAt instanceof Date);

    // Repeated NO click does NOT send second thank-you
    await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: flowB.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.no.repeat`,
                timestamp: "1732876210",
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
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(sentMessages.length, 3);

    // --- Flow C: Preferred-time boundary (1000 chars accepted; 1001+ rejected cleanly without truncation) ---
    // C1. Exactly 1000 characters -> accepted & moves to COMPLETED_WITH_TIME
    const flowExact1000 = await seedConversationFixture({
      flowState: WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT,
      preferredTimeChoice: WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME,
    });
    const exact1000Body = `  ${"A".repeat(MAX_PREFERRED_CONTACT_TIME_LENGTH)}  `;
    const exact1000Res = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: flowExact1000.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.exact_1000`,
                timestamp: "1732876240",
                type: "text",
                text: { body: exact1000Body },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(exact1000Res.status, 200);
    assert.equal(sentMessages.length, 4);
    assert.equal(
      sentMessages[3]?.body,
      DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouWithTime
    );
    const convExact1000 = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: flowExact1000.conv.id },
    });
    assert.equal(convExact1000.flowState, WhatsAppFlowState.COMPLETED_WITH_TIME);
    assert.equal(
      convExact1000.preferredContactTimeText,
      "A".repeat(MAX_PREFERRED_CONTACT_TIME_LENGTH)
    );
    assert.ok(convExact1000.finalThankYouSentAt instanceof Date);

    // C2. 1001 characters -> preserved in inbound WhatsAppMessage, NOT saved on conversation, stays AWAITING_PREFERRED_TIME_TEXT, sends shorter-response prompt
    const flowOversize = await seedConversationFixture({
      flowState: WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT,
      preferredTimeChoice: WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME,
    });
    const over1001Wamid = `wamid.${TEST_RUN_TAG}.over_1001`;
    const over1001Text = "B".repeat(MAX_PREFERRED_CONTACT_TIME_LENGTH + 1);
    const over1001RawPayload = JSON.stringify(
      buildWebhookPayload({
        messages: [
          {
            from: flowOversize.contact.waId,
            id: over1001Wamid,
            timestamp: "1732876250",
            type: "text",
            text: { body: over1001Text },
          },
        ],
      })
    );
    const over1001Res = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(over1001RawPayload),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(over1001Res.status, 200);
    assert.equal(sentMessages.length, 5);
    assert.equal(sentMessages[4]?.body, PREFERRED_TIME_TOO_LONG_PROMPT);

    const convAfter1001 = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: flowOversize.conv.id },
    });
    assert.equal(
      convAfter1001.flowState,
      WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT
    );
    assert.equal(convAfter1001.preferredContactTimeText, null);
    assert.equal(convAfter1001.finalThankYouSentAt, null);

    const inbound1001 = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { metaMessageId: over1001Wamid },
    });
    assert.equal(inbound1001.bodyText, over1001Text);

    const prompt1001Outbound = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: {
        idempotencyKey: `pref-time-too-long:${flowOversize.conv.id}:${over1001Wamid}`,
      },
    });
    assert.equal(
      prompt1001Outbound.deliveryStatus,
      WhatsAppMessageStatus.ACCEPTED
    );

    // C3. Duplicate webhook delivery of same 1001-char message -> ZERO duplicate prompt
    const dup1001Res = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(over1001RawPayload),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(dup1001Res.status, 200);
    assert.equal(sentMessages.length, 5);

    // C4. Separate, second oversized response (1250 chars) -> preserved, triggers a new shorter-response prompt with distinct per-message idempotency key
    const over1250Wamid = `wamid.${TEST_RUN_TAG}.over_1250`;
    const over1250Text = "C".repeat(1250);
    const over1250Res = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: flowOversize.contact.waId,
                id: over1250Wamid,
                timestamp: "1732876260",
                type: "text",
                text: { body: over1250Text },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(over1250Res.status, 200);
    assert.equal(sentMessages.length, 6);
    assert.equal(sentMessages[5]?.body, PREFERRED_TIME_TOO_LONG_PROMPT);

    const inbound1250 = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { metaMessageId: over1250Wamid },
    });
    assert.equal(inbound1250.bodyText, over1250Text);

    const convAfter1250 = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: flowOversize.conv.id },
    });
    assert.equal(
      convAfter1250.flowState,
      WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT
    );
    assert.equal(convAfter1250.preferredContactTimeText, null);
    assert.equal(convAfter1250.finalThankYouSentAt, null);

    // C5. Subsequent shorter valid response -> completes flow, stores trimmed time, sends final thank-you once
    const shorterValidWamid = `wamid.${TEST_RUN_TAG}.shorter_ok`;
    const shorterValidRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: flowOversize.contact.waId,
                id: shorterValidWamid,
                timestamp: "1732876270",
                type: "text",
                text: { body: "  Tomorrow between 5 PM and 7 PM  " },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(shorterValidRes.status, 200);
    assert.equal(sentMessages.length, 7);
    assert.equal(
      sentMessages[6]?.body,
      DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouWithTime
    );
    const convAfterShorter = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: flowOversize.conv.id },
    });
    assert.equal(
      convAfterShorter.flowState,
      WhatsAppFlowState.COMPLETED_WITH_TIME
    );
    assert.equal(
      convAfterShorter.preferredContactTimeText,
      "Tomorrow between 5 PM and 7 PM"
    );
    assert.ok(convAfterShorter.finalThankYouSentAt instanceof Date);
  });

  it("handles STOP from every conversation state, revokes consents, suppresses sender, cancels queued messages, avoids duplicate acks, and silently suppresses unknown senders", async () => {
    const env = createMockWebhookEnv();

    // Quick pure keyword sanity check
    for (const kw of [
      "STOP",
      "stopall",
      "  unsubscribe! ",
      "CANCEL",
      "end.",
      "Quit?",
      "opt out",
      "opt-out",
      "OPTOUT",
    ]) {
      assert.equal(isExactOptOutKeyword(kw), true, `Expected keyword ${kw}`);
    }
    assert.equal(
      isExactOptOutKeyword("Please call after I stop work at 6pm"),
      false
    );

    const statesAndKeywords: Array<{
      state: WhatsAppFlowState;
      keyword: string;
    }> = [
      { state: WhatsAppFlowState.WELCOME_PENDING, keyword: "STOP" },
      {
        state: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
        keyword: "unsubscribe!",
      },
      {
        state: WhatsAppFlowState.AWAITING_PREFERRED_TIME_TEXT,
        keyword: "OPT-OUT",
      },
      { state: WhatsAppFlowState.COMPLETED_WITH_TIME, keyword: "opt out" },
      { state: WhatsAppFlowState.COMPLETED_ANYTIME, keyword: "quit." },
      { state: WhatsAppFlowState.MANUAL_HANDOFF, keyword: "CANCEL" },
      { state: WhatsAppFlowState.FAILED, keyword: "end" },
    ];

    let ackSeq = 0;
    const ackBodies: Array<{ to: string; body: string }> = [];
    const mockFetch: typeof fetch = async (_url, init) => {
      ackSeq += 1;
      const body = JSON.parse(String(init?.body)) as {
        to: string;
        text?: { body: string };
      };
      ackBodies.push({ to: body.to, body: body.text?.body ?? "" });
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.stopack.${ackSeq}` }] }),
        { status: 200 }
      );
    };

    for (const entry of statesAndKeywords) {
      const fx = await seedConversationFixture({
        flowState: entry.state,
        isActive: entry.state === WhatsAppFlowState.OPTED_OUT ? false : true,
      });

      // Seed an extra QUEUED and FAILED outbound message to verify cancellation
      const queuedMsg = await prisma.whatsAppMessage.create({
        data: {
          conversationId: fx.conv.id,
          customerRequirementId: fx.req.id,
          direction: WhatsAppMessageDirection.OUTBOUND,
          messageType: WhatsAppMessageType.TEXT,
          idempotencyKey: `pending_q:${fx.conv.id}`,
          senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
          recipientWaId: fx.contact.waId,
          bodyText: "Queued reminder",
          deliveryStatus: WhatsAppMessageStatus.QUEUED,
        },
      });
      const failedMsg = await prisma.whatsAppMessage.create({
        data: {
          conversationId: fx.conv.id,
          customerRequirementId: fx.req.id,
          direction: WhatsAppMessageDirection.OUTBOUND,
          messageType: WhatsAppMessageType.TEXT,
          idempotencyKey: `pending_f:${fx.conv.id}`,
          senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
          recipientWaId: fx.contact.waId,
          bodyText: "Failed retryable",
          deliveryStatus: WhatsAppMessageStatus.FAILED,
          nextRetryAt: new Date(),
        },
      });

      const ackCountBefore = ackBodies.length;
      const stopWamid1 = `wamid.${TEST_RUN_TAG}.stop.${entry.state}.1`;
      const stopPayload1 = JSON.stringify(
        buildWebhookPayload({
          messages: [
            {
              from: fx.contact.waId,
              id: stopWamid1,
              timestamp: "1732877000",
              type: "text",
              text: { body: entry.keyword },
            },
          ],
        })
      );

      const res1 = await handleWhatsAppWebhookPostRequest(
        makeSignedPostRequest(stopPayload1),
        { db: prisma, env, fetchImpl: mockFetch }
      );
      assert.equal(res1.status, 200);
      assert.equal(ackBodies.length, ackCountBefore + 1);
      assert.equal(
        ackBodies[ackBodies.length - 1]?.body,
        DEFAULT_WHATSAPP_MESSAGE_CONFIG.optOutAck
      );

      // Consent revoked + immutable event appended
      const consent = await prisma.whatsAppConsent.findUniqueOrThrow({
        where: { customerRequirementId: fx.req.id },
      });
      assert.equal(consent.status, WhatsAppConsentStatus.REVOKED);
      assert.equal(
        consent.revocationSource,
        WhatsAppConsentSource.WHATSAPP_STOP_KEYWORD
      );
      const events = await prisma.whatsAppConsentEvent.findMany({
        where: { customerRequirementId: fx.req.id },
        orderBy: { createdAt: "asc" },
      });
      assert.equal(events.length, 2);
      assert.equal(events[1]?.eventType, WhatsAppConsentEventType.CONSENT_REVOKED);
      assert.equal(events[1]?.previousStatus, WhatsAppConsentStatus.GRANTED);
      assert.equal(events[1]?.newStatus, WhatsAppConsentStatus.REVOKED);

      // Suppression active
      const sup = await prisma.whatsAppSuppression.findUniqueOrThrow({
        where: { waId: fx.contact.waId },
      });
      assert.equal(sup.isActive, true);
      assert.equal(sup.revocationEventId, events[1]?.id);

      // Conversation opted out & inactive
      const updatedConv = await prisma.whatsAppConversation.findUniqueOrThrow({
        where: { id: fx.conv.id },
      });
      assert.equal(updatedConv.flowState, WhatsAppFlowState.OPTED_OUT);
      assert.equal(updatedConv.isActive, false);

      // Pending QUEUED & FAILED outbound messages cancelled with nextRetryAt = null
      const qAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
        where: { id: queuedMsg.id },
      });
      const fAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
        where: { id: failedMsg.id },
      });
      assert.equal(qAfter.deliveryStatus, WhatsAppMessageStatus.CANCELLED);
      assert.equal(qAfter.nextRetryAt, null);
      assert.equal(fAfter.deliveryStatus, WhatsAppMessageStatus.CANCELLED);
      assert.equal(fAfter.nextRetryAt, null);

      // Duplicate STOP webhook (same wamid) AND separate second STOP message -> ZERO duplicate acks
      await handleWhatsAppWebhookPostRequest(
        makeSignedPostRequest(stopPayload1),
        { db: prisma, env, fetchImpl: mockFetch }
      );
      await handleWhatsAppWebhookPostRequest(
        makeSignedPostRequest(
          JSON.stringify(
            buildWebhookPayload({
              messages: [
                {
                  from: fx.contact.waId,
                  id: `wamid.${TEST_RUN_TAG}.stop.${entry.state}.2`,
                  timestamp: "1732877010",
                  type: "text",
                  text: { body: "STOPALL" },
                },
              ],
            })
          )
        ),
        { db: prisma, env, fetchImpl: mockFetch }
      );
      assert.equal(ackBodies.length, ackCountBefore + 1);
    }

    // Unknown sender STOP -> silent suppression, 0 fake leads/conversations/acks
    const unknownContact = uniqueContact();
    const ackCountBeforeUnknown = ackBodies.length;
    const reqCountBefore = await prisma.customerRequirement.count();
    const convCountBefore = await prisma.whatsAppConversation.count();

    const unknownStopRes = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: unknownContact.waId,
                id: `wamid.${TEST_RUN_TAG}.unknown.stop`,
                timestamp: "1732877100",
                type: "text",
                text: { body: "STOP" },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(unknownStopRes.status, 200);
    assert.equal(ackBodies.length, ackCountBeforeUnknown);
    assert.equal(await prisma.customerRequirement.count(), reqCountBefore);
    assert.equal(await prisma.whatsAppConversation.count(), convCountBefore);
    const unknownSup = await prisma.whatsAppSuppression.findUniqueOrThrow({
      where: { waId: unknownContact.waId },
    });
    assert.equal(unknownSup.isActive, true);
  });

  it("handles manual handover after completion with zero auto-replies while keeping STOP active", async () => {
    const env = createMockWebhookEnv();
    const sentMessages: string[] = [];
    const mockFetch: typeof fetch = async (_url, init) => {
      sentMessages.push(String(init?.body));
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.mh.${sentMessages.length}` }] }),
        { status: 200 }
      );
    };

    const mhWithTime = await seedConversationFixture({
      flowState: WhatsAppFlowState.COMPLETED_WITH_TIME,
      preferredTimeChoice: WhatsAppTimePreferenceChoice.HAS_PREFERRED_TIME,
      preferredContactTimeText: "Weekdays 6 PM",
      finalThankYouSentAt: new Date(),
      automationStoppedAt: new Date(),
    });

    const mhAnytime = await seedConversationFixture({
      flowState: WhatsAppFlowState.COMPLETED_ANYTIME,
      preferredTimeChoice: WhatsAppTimePreferenceChoice.ANYTIME,
      finalThankYouSentAt: new Date(),
      automationStoppedAt: new Date(),
    });

    // Customer asks follow-up question after COMPLETED_WITH_TIME -> moves to MANUAL_HANDOFF, 0 auto-replies
    await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: mhWithTime.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.mh.q1`,
                timestamp: "1732878000",
                type: "text",
                text: { body: "Do you offer Jain tiffin plans?" },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(sentMessages.length, 0);

    // Subsequent media message during MANUAL_HANDOFF -> saved cleanly, stays MANUAL_HANDOFF, 0 auto-replies
    await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: mhWithTime.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.mh.q2`,
                timestamp: "1732878010",
                type: "image",
                image: { id: "img_123", caption: "Sample meal photo" },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(sentMessages.length, 0);

    const convAfterQuestions =
      await prisma.whatsAppConversation.findUniqueOrThrow({
        where: { id: mhWithTime.conv.id },
      });
    assert.equal(
      convAfterQuestions.flowState,
      WhatsAppFlowState.MANUAL_HANDOFF
    );
    assert.equal(
      convAfterQuestions.preferredContactTimeText,
      "Weekdays 6 PM"
    );
    const savedInbound = await prisma.whatsAppMessage.findMany({
      where: {
        conversationId: mhWithTime.conv.id,
        direction: WhatsAppMessageDirection.INBOUND,
      },
      orderBy: { createdAt: "asc" },
    });
    assert.equal(savedInbound.length, 2);
    assert.equal(savedInbound[0]?.bodyText, "Do you offer Jain tiffin plans?");
    assert.equal(savedInbound[1]?.messageType, WhatsAppMessageType.MEDIA);

    // Customer question after COMPLETED_ANYTIME -> MANUAL_HANDOFF, 0 auto-replies
    await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: mhAnytime.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.mh.anytime.q1`,
                timestamp: "1732878020",
                type: "text",
                text: { body: "What are monthly prices?" },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(sentMessages.length, 0);
    assert.equal(
      (
        await prisma.whatsAppConversation.findUniqueOrThrow({
          where: { id: mhAnytime.conv.id },
        })
      ).flowState,
      WhatsAppFlowState.MANUAL_HANDOFF
    );

    // STOP during MANUAL_HANDOFF -> still revokes consent, sets OPTED_OUT, sends single optOutAck
    await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(
        JSON.stringify(
          buildWebhookPayload({
            messages: [
              {
                from: mhAnytime.contact.waId,
                id: `wamid.${TEST_RUN_TAG}.mh.anytime.stop`,
                timestamp: "1732878030",
                type: "text",
                text: { body: "STOP" },
              },
            ],
          })
        )
      ),
      { db: prisma, env, fetchImpl: mockFetch }
    );
    assert.equal(sentMessages.length, 1);
    assert.equal(
      (
        await prisma.whatsAppConversation.findUniqueOrThrow({
          where: { id: mhAnytime.conv.id },
        })
      ).flowState,
      WhatsAppFlowState.OPTED_OUT
    );
    assert.equal(
      (
        await prisma.whatsAppConsent.findUniqueOrThrow({
          where: { customerRequirementId: mhAnytime.req.id },
        })
      ).status,
      WhatsAppConsentStatus.REVOKED
    );
  });

  it("processes SENT, DELIVERED, READ, FAILED status webhooks monotonically, preserves CANCELLED, and handles multi-event batches & out-of-order jumps", async () => {
    const env = createMockWebhookEnv();
    const fx = await seedConversationFixture({
      flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
    });

    const welcomeId = fx.welcomeMetaMessageId!;
    const cancelledWamid = `wamid.${TEST_RUN_TAG}.cancelled`;
    const cancelledMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: fx.conv.id,
        customerRequirementId: fx.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        metaMessageId: cancelledWamid,
        idempotencyKey: `cancelled_status:${fx.conv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: fx.contact.waId,
        bodyText: "Cancelled message",
        deliveryStatus: WhatsAppMessageStatus.CANCELLED,
        cancelledAt: new Date(),
        nextRetryAt: null,
      },
    });

    const failedTargetWamid = `wamid.${TEST_RUN_TAG}.failtarget`;
    const failedTargetMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: fx.conv.id,
        customerRequirementId: fx.req.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEXT,
        metaMessageId: failedTargetWamid,
        idempotencyKey: `fail_target:${fx.conv.id}`,
        senderPhoneNumberId: TEST_PHONE_NUMBER_ID,
        recipientWaId: fx.contact.waId,
        bodyText: "Outbox text",
        deliveryStatus: WhatsAppMessageStatus.SENT,
      },
    });

    const inboundCountBefore = await prisma.whatsAppMessage.count({
      where: {
        conversationId: fx.conv.id,
        direction: WhatsAppMessageDirection.INBOUND,
      },
    });

    // Multi-event batch: jump welcome directly to READ, try updating CANCELLED to DELIVERED, fail failedTargetMsg
    const batch1 = buildWebhookPayload({
      statuses: [
        {
          id: welcomeId,
          status: "read",
          timestamp: "1732879030",
          recipient_id: fx.contact.waId,
        },
        {
          id: cancelledWamid,
          status: "delivered",
          timestamp: "1732879020",
          recipient_id: fx.contact.waId,
        },
        {
          id: failedTargetWamid,
          status: "failed",
          timestamp: "1732879010",
          recipient_id: fx.contact.waId,
          errors: [
            {
              code: 131026,
              title: "Message undeliverable",
              error_data: {
                details: `Recipient +${fx.contact.waId} undeliverable with token Bearer ${TEST_ACCESS_TOKEN}`,
              },
            },
          ],
        },
      ],
    });

    const res1 = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(JSON.stringify(batch1)),
      { db: prisma, env }
    );
    assert.equal(res1.status, 200);

    // Out-of-order late DELIVERED arriving AFTER READ must NOT downgrade READ, and must backfill deliveredAt
    const lateDelivered = buildWebhookPayload({
      statuses: [
        {
          id: welcomeId,
          status: "delivered",
          timestamp: "1732879020",
          recipient_id: fx.contact.waId,
        },
      ],
    });
    const res2 = await handleWhatsAppWebhookPostRequest(
      makeSignedPostRequest(JSON.stringify(lateDelivered)),
      { db: prisma, env }
    );
    assert.equal(res2.status, 200);

    const welcomeAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { metaMessageId: welcomeId },
    });
    assert.equal(welcomeAfter.deliveryStatus, WhatsAppMessageStatus.READ);
    assert.ok(welcomeAfter.readAt instanceof Date);
    assert.ok(welcomeAfter.deliveredAt instanceof Date);
    assert.equal(welcomeAfter.nextRetryAt, null);

    // CANCELLED untouched
    const cancelledAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: cancelledMsg.id },
    });
    assert.equal(cancelledAfter.deliveryStatus, WhatsAppMessageStatus.CANCELLED);

    // FAILED sanitized without leaking token or full phone
    const failedAfter = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: failedTargetMsg.id },
    });
    assert.equal(failedAfter.deliveryStatus, WhatsAppMessageStatus.FAILED);
    assert.equal(failedAfter.metaErrorCode, 131026);
    assert.equal(failedAfter.metaErrorMessage?.includes(TEST_ACCESS_TOKEN), false);
    assert.equal(failedAfter.metaErrorMessage?.includes(fx.contact.waId), false);

    // Delivery statuses must NOT create inbound customer messages
    const inboundCountAfter = await prisma.whatsAppMessage.count({
      where: {
        conversationId: fx.conv.id,
        direction: WhatsAppMessageDirection.INBOUND,
      },
    });
    assert.equal(inboundCountAfter, inboundCountBefore);
  });

  it("serializes concurrent duplicate webhooks, records Meta failure & timeout safely, returns 500 on DB failure, and sanitizes logs", async () => {
    const env = createMockWebhookEnv();

    // 1. Concurrent duplicate webhook requests -> 1 inbound message, 1 outbound Meta send
    const concFx = await seedConversationFixture({
      flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
    });
    let concMetaCalls = 0;
    const concFetch: typeof fetch = async () => {
      concMetaCalls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.conc.${concMetaCalls}` }] }),
        { status: 200 }
      );
    };
    const concBody = JSON.stringify(
      buildWebhookPayload({
        messages: [
          {
            from: concFx.contact.waId,
            id: `wamid.${TEST_RUN_TAG}.conc.in`,
            timestamp: "1732880000",
            type: "button",
            button: {
              payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES,
              text: "Yes, set a time",
            },
          },
        ],
      })
    );
    const concResponses = await Promise.all([
      handleWhatsAppWebhookPostRequest(makeSignedPostRequest(concBody), {
        db: prisma,
        env,
        fetchImpl: concFetch,
      }),
      handleWhatsAppWebhookPostRequest(makeSignedPostRequest(concBody), {
        db: prisma,
        env,
        fetchImpl: concFetch,
      }),
      handleWhatsAppWebhookPostRequest(makeSignedPostRequest(concBody), {
        db: prisma,
        env,
        fetchImpl: concFetch,
      }),
    ]);
    assert.ok(concResponses.every((r) => r.status === 200));
    assert.equal(concMetaCalls, 1);
    assert.equal(
      await prisma.whatsAppMessage.count({
        where: {
          conversationId: concFx.conv.id,
          direction: WhatsAppMessageDirection.INBOUND,
        },
      }),
      1
    );

    // 2. Capture console.error across Meta 500 failure, AbortError timeout, and DB failure
    const capturedLogs: string[] = [];
    const origConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      capturedLogs.push(args.map((a) => String(a)).join(" "));
    };

    try {
      // Meta 500 error during YES reply -> HTTP 200 (inbound persisted), outbound FAILED, 0 auto-retries
      const errFx = await seedConversationFixture({
        flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
      });
      let errMetaCalls = 0;
      const errRes = await handleWhatsAppWebhookPostRequest(
        makeSignedPostRequest(
          JSON.stringify(
            buildWebhookPayload({
              messages: [
                {
                  from: errFx.contact.waId,
                  id: `wamid.${TEST_RUN_TAG}.meta500`,
                  timestamp: "1732880100",
                  type: "button",
                  button: {
                    payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES,
                    text: "Yes",
                  },
                },
              ],
            })
          )
        ),
        {
          db: prisma,
          env,
          fetchImpl: async () => {
            errMetaCalls += 1;
            return new Response(
              JSON.stringify({
                error: {
                  message: `Temp Meta failure for ${errFx.contact.waId} token ${TEST_ACCESS_TOKEN} secret ${TEST_APP_SECRET}`,
                  type: "OAuthException",
                  code: 131000,
                },
              }),
              { status: 500 }
            );
          },
        }
      );
      assert.equal(errRes.status, 200);
      assert.equal(errMetaCalls, 1);

      const errOutbound = await prisma.whatsAppMessage.findFirstOrThrow({
        where: {
          conversationId: errFx.conv.id,
          direction: WhatsAppMessageDirection.OUTBOUND,
          messageType: WhatsAppMessageType.TEXT,
        },
      });
      assert.equal(errOutbound.deliveryStatus, WhatsAppMessageStatus.FAILED);
      assert.ok(errOutbound.nextRetryAt instanceof Date);

      // Meta AbortError timeout -> HTTP 200, outbound FAILED with deliveryOutcomeUncertain=true, 0 retries
      const toFx = await seedConversationFixture({
        flowState: WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE,
      });
      let timeoutCalls = 0;
      const toRes = await handleWhatsAppWebhookPostRequest(
        makeSignedPostRequest(
          JSON.stringify(
            buildWebhookPayload({
              messages: [
                {
                  from: toFx.contact.waId,
                  id: `wamid.${TEST_RUN_TAG}.timeout`,
                  timestamp: "1732880200",
                  type: "button",
                  button: {
                    payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO,
                    text: "No",
                  },
                },
              ],
            })
          )
        ),
        {
          db: prisma,
          env,
          fetchImpl: async () => {
            timeoutCalls += 1;
            const abortErr = new Error("The operation was aborted.");
            abortErr.name = "AbortError";
            throw abortErr;
          },
        }
      );
      assert.equal(toRes.status, 200);
      assert.equal(timeoutCalls, 1);
      const toOutbound = await prisma.whatsAppMessage.findFirstOrThrow({
        where: {
          conversationId: toFx.conv.id,
          direction: WhatsAppMessageDirection.OUTBOUND,
          messageType: WhatsAppMessageType.TEXT,
        },
      });
      assert.equal(toOutbound.deliveryStatus, WhatsAppMessageStatus.FAILED);
      assert.equal(
        (toOutbound.metadataJson as { deliveryOutcomeUncertain?: boolean })
          ?.deliveryOutcomeUncertain,
        true
      );

      // Database persistence failure -> HTTP 500 so Meta retries
      const fakeBrokenDb = {
        $transaction: async () => {
          throw new Error(
            `Simulated DB connection error with ${TEST_ACCESS_TOKEN} and +${concFx.contact.waId}`
          );
        },
      } as unknown as typeof prisma;

      const dbFailRes = await handleWhatsAppWebhookPostRequest(
        makeSignedPostRequest(
          JSON.stringify(
            buildWebhookPayload({
              messages: [
                {
                  from: concFx.contact.waId,
                  id: `wamid.${TEST_RUN_TAG}.dbfail`,
                  timestamp: "1732880300",
                  type: "text",
                  text: { body: "Hi" },
                },
              ],
            })
          )
        ),
        { db: fakeBrokenDb, env }
      );
      assert.equal(dbFailRes.status, 500);

      // Verify zero leaked secrets, verify tokens, or full customer phones in logs
      const allLogs = capturedLogs.join("\n");
      assert.equal(allLogs.includes(TEST_ACCESS_TOKEN), false);
      assert.equal(allLogs.includes(TEST_APP_SECRET), false);
      assert.equal(allLogs.includes(TEST_VERIFY_TOKEN), false);
      assert.equal(allLogs.includes(errFx.contact.waId), false);
      assert.equal(allLogs.includes(concFx.contact.waId), false);
    } finally {
      console.error = origConsoleError;
    }
  });

  it("exercises live HTTP GET and POST /api/webhooks/whatsapp route against meal_service_test", async () => {
    // 1. Live GET verification -> 200 exact challenge (or 503 if server configured disabled)
    const getOkRes = await fetch(
      `${BASE_URL}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(TEST_VERIFY_TOKEN)}&hub.challenge=http_chal_4d`
    );
    assert.equal(getOkRes.status, 200);
    assert.equal(await getOkRes.text(), "http_chal_4d");

    const getBadRes = await fetch(
      `${BASE_URL}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=bad_token&hub.challenge=http_chal_4d`
    );
    assert.equal(getBadRes.status, 403);

    // 2. Live POST without signature -> 401
    const noSigHttpRes = await fetch(`${BASE_URL}/api/webhooks/whatsapp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildWebhookPayload({})),
    });
    assert.equal(noSigHttpRes.status, 401);

    // 3. Live POST with valid HMAC signature for manual handover & status update (0 outbound Meta sends)
    const liveFx = await seedConversationFixture({
      flowState: WhatsAppFlowState.COMPLETED_ANYTIME,
      preferredTimeChoice: WhatsAppTimePreferenceChoice.ANYTIME,
      finalThankYouSentAt: new Date(),
      automationStoppedAt: new Date(),
    });

    const liveBody = JSON.stringify(
      buildWebhookPayload({
        messages: [
          {
            from: liveFx.contact.waId,
            id: `wamid.${TEST_RUN_TAG}.live.mh`,
            timestamp: "1732881000",
            type: "text",
            text: { body: "Can I pause meals on Sundays?" },
          },
        ],
        statuses: [
          {
            id: liveFx.welcomeMetaMessageId!,
            status: "delivered",
            timestamp: "1732881001",
            recipient_id: liveFx.contact.waId,
          },
        ],
      })
    );
    const liveSig = computeMetaWebhookSignature(
      Buffer.from(liveBody, "utf8"),
      TEST_APP_SECRET
    );

    const livePostRes = await fetch(`${BASE_URL}/api/webhooks/whatsapp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": liveSig,
      },
      body: liveBody,
    });
    assert.equal(livePostRes.status, 200);
    assert.equal(livePostRes.headers.get("cache-control"), "no-store");

    const convAfterLive = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: liveFx.conv.id },
    });
    assert.equal(convAfterLive.flowState, WhatsAppFlowState.MANUAL_HANDOFF);
    const welcomeAfterLive = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { metaMessageId: liveFx.welcomeMetaMessageId! },
    });
    assert.equal(
      welcomeAfterLive.deliveryStatus,
      WhatsAppMessageStatus.DELIVERED
    );
  });
});

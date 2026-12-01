import "dotenv/config";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ActivityLevel,
  DietaryPreference,
  FitnessGoal,
  Gender,
  InterestStatus,
  NutritionCalculationStatus,
  Prisma,
} from "../app/generated/prisma/client.ts";
import {
  BUSINESS_LEAD_EMAIL_TYPE,
  EmailConfigError,
  buildBusinessLeadEmailNotificationId,
  buildBusinessLeadNotificationEmail,
  dispatchBusinessLeadEmailForRequirement,
  escapeHtml,
  loadBusinessEmailConfig,
  runBusinessEmailRecoveryCycle,
  type BusinessEmailMessage,
  type BusinessEmailTransport,
} from "../lib/email/index.ts";
import type { EnvRecord } from "../lib/whatsapp/config.ts";
import { submitWhatsAppConsent } from "../lib/whatsapp/consent-dispatch.ts";
import { hashRequirementClaimToken } from "../lib/auth/requirement-actor.ts";
import { createTestPrismaClient } from "./helpers/test-db.ts";

const TEST_RUN_TAG = `email_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3099";

const prisma = createTestPrismaClient();
const createdRequirementIds: string[] = [];
const createdNotificationIds: string[] = [];

function createMockEmailEnv(overrides: EnvRecord = {}): EnvRecord {
  return {
    EMAIL_ENABLED: "true",
    SMTP_HOST: "smtp.mock.invalid",
    SMTP_PORT: "587",
    SMTP_SECURE: "false",
    SMTP_USER: "mock_smtp_user_12345",
    SMTP_PASSWORD: "mock_smtp_super_secret_password_99999",
    EMAIL_FROM: "notifications@mock-goodplate.invalid",
    BUSINESS_NOTIFICATION_TO: "team@mock-goodplate.invalid",
    EMAIL_SMTP_TIMEOUT_MS: "5000",
    ...overrides,
  };
}

async function seedRequirement(params: {
  fullName?: string;
  email?: string | null;
  age?: number;
  dateOfBirth?: Date | null;
  under18?: boolean;
  additionalNotes?: string | null;
  customAllergyName?: string;
  interestStatus?: InterestStatus;
} = {}) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const claimTokenHash = hashRequirementClaimToken(rawToken);
  const isUnder18 = params.under18 === true;
  const age = params.age ?? (isUnder18 ? 15 : 29);

  const req = await prisma.customerRequirement.create({
    data: {
      claimTokenHash,
      fullName: params.fullName ?? `Test Lead ${TEST_RUN_TAG}`,
      email:
        params.email !== undefined
          ? params.email
          : `lead.${createdRequirementIds.length}.${TEST_RUN_TAG}@mock.invalid`,
      phone: "9820199999",
      phoneNormalized: "+919820199999",
      age,
      dateOfBirth: params.dateOfBirth ?? null,
      gender: Gender.FEMALE,
      genderIdentity: "Woman",
      heightCm: new Prisma.Decimal(isUnder18 ? "158.00" : "165.00"),
      currentWeightKg: new Prisma.Decimal(isUnder18 ? "50.00" : "60.00"),
      deliveryArea: "Indiranagar",
      city: "Bengaluru",
      fitnessGoal: FitnessGoal.FAT_LOSS,
      activityLevel: ActivityLevel.MODERATELY_ACTIVE,
      activityTimeRange: "1-2 hours/day",
      dietaryPreference: DietaryPreference.VEGETARIAN,
      hasAllergies: Boolean(params.customAllergyName),
      allergiesDetail: params.customAllergyName ? "Peanuts and shellfish" : null,
      hasMedicalConditions: false,
      medicalConditionsDetail: null,
      prescribedDiet: false,
      pregnantOrBreastfeeding: "Not Applicable",
      additionalNotes: params.additionalNotes ?? "Prefers afternoon calls.",
      nutritionCalculationStatus: isUnder18
        ? NutritionCalculationStatus.UNAVAILABLE_UNDER_18
        : NutritionCalculationStatus.CALCULATED,
      bmrCalculationMethod: isUnder18 ? null : "MIFFLIN_ST_JEOR",
      estimatedBmi: new Prisma.Decimal(isUnder18 ? "20.0" : "22.0"),
      bmiCategory: "Normal Weight",
      estimatedBmr: isUnder18 ? null : 1345,
      estimatedTdee: isUnder18 ? null : 2085,
      estimatedDailyCalories: isUnder18 ? null : 1685,
      estimatedProteinGrams: isUnder18 ? null : 114,
      estimatedCarbsGrams: isUnder18 ? null : 194,
      estimatedFatGrams: isUnder18 ? null : 50,
      macroFormulaVersion: isUnder18 ? null : "MAUSHUU_MACRO_V1",
      interestStatus: params.interestStatus ?? InterestStatus.PENDING,
      interestedAt:
        params.interestStatus === InterestStatus.INTERESTED ? new Date() : null,
      consentAcceptedAt: new Date(),
      nutritionGoals: {
        create: [{ goalName: "Getting Better Nutrition" }],
      },
      physicalActivities: {
        create: [{ activityName: "Walking", otherDetail: null }],
      },
      specialMealPreferences: {
        create: [{ preferenceName: "Traditional Indian favourites" }],
      },
      allergies: params.customAllergyName
        ? {
            create: {
              allergenId: null,
              allergenName: params.customAllergyName,
              severity: "SEVERE",
              notes: "Strict avoidance <script>alert(1)</script>",
            },
          }
        : undefined,
    },
    include: {
      allergies: {
        select: { allergenName: true, severity: true, notes: true },
      },
    },
  });

  createdRequirementIds.push(req.id);
  createdNotificationIds.push(buildBusinessLeadEmailNotificationId(req.id));
  return { req, rawClaimToken: rawToken };
}

describe("Business Lead Email Notification (Mocked Transport Only)", () => {
  after(async () => {
    try {
      if (createdNotificationIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { id: { in: createdNotificationIds } },
        });
      }
      if (createdRequirementIds.length > 0) {
        await prisma.customerRequirementAllergy.deleteMany({
          where: {
            customerRequirementId: { in: createdRequirementIds },
            customerRequirement: { whatsappConsentEvents: { none: {} } },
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

  it("validates configuration cleanly, fails closed when disabled, and never exposes SMTP secrets in errors", () => {
    const disabled = loadBusinessEmailConfig({});
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.smtpPassword, null);

    const secret = "ultra_secret_smtp_password_xyz123";
    assert.throws(
      () =>
        loadBusinessEmailConfig({
          EMAIL_ENABLED: "true",
          SMTP_HOST: "smtp.mock.invalid",
          SMTP_PORT: "not-a-number",
          SMTP_USER: "user@mock.invalid",
          SMTP_PASSWORD: secret,
        }),
      (err: unknown) => {
        assert.ok(err instanceof EmailConfigError);
        assert.equal(err.code, "INVALID_EMAIL_CONFIG");
        assert.ok(!err.message.includes(secret));
        assert.ok(!JSON.stringify(err.toJSON()).includes(secret));
        return true;
      }
    );
  });

  it("1-5. triggers once for INTERESTED and NOT_INTERESTED, blocks PENDING/consent-only, prevents duplicates/concurrency, and includes all assessment details", async () => {
    const env = createMockEmailEnv();
    const sentMessages: BusinessEmailMessage[] = [];
    const transport: BusinessEmailTransport = {
      async sendMail(msg) {
        sentMessages.push(msg);
        await new Promise((r) => setTimeout(r, 25));
        return { messageId: `<mock.${sentMessages.length}@mock.invalid>` };
      },
    };

    // Questionnaire submission alone (PENDING) creates 0 notifications
    const leadA = await seedRequirement({ fullName: "Lead A Eligible" });
    const pendingAttempt = await dispatchBusinessLeadEmailForRequirement({
      requirementId: leadA.req.id,
      db: prisma,
      env,
      transport,
    });
    assert.equal(pendingAttempt.status, "NOT_ELIGIBLE");
    const preNotif = await prisma.notification.findUnique({
      where: { id: buildBusinessLeadEmailNotificationId(leadA.req.id) },
    });
    assert.equal(preNotif, null);

    // WhatsApp consent alone (while PENDING) triggers 0 business emails
    await submitWhatsAppConsent({
      requirementId: leadA.req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: leadA.rawClaimToken,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env: { WHATSAPP_ENABLED: "false" },
    });
    assert.equal(sentMessages.length, 0);

    // NOT_INTERESTED via HTTP PATCH /interest saves decision without WhatsApp dispatch, and triggers 1 admin email
    const notInterestedHttpRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${leadA.req.id}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "NOT_INTERESTED",
          claimToken: leadA.rawClaimToken,
        }),
      }
    );
    assert.equal(notInterestedHttpRes.status, 200);
    const notInterestedHttpBody = (await notInterestedHttpRes.json()) as {
      interestStatus: string;
      whatsappDispatch?: unknown;
    };
    assert.equal(notInterestedHttpBody.interestStatus, "NOT_INTERESTED");
    assert.equal(notInterestedHttpBody.whatsappDispatch, undefined);

    const notInterestedRes = await dispatchBusinessLeadEmailForRequirement({
      requirementId: leadA.req.id,
      db: prisma,
      env,
      transport,
    });
    assert.equal(notInterestedRes.status, "SENT");
    assert.equal(sentMessages.length, 1);
    assert.equal(
      sentMessages[0]!.subject,
      "New Customer – Maybe Later – Good Plate Co."
    );
    assert.deepEqual(sentMessages[0]!.to, ["team@mock-goodplate.invalid"]);
    assert.ok(!sentMessages[0]!.to.includes(leadA.req.email!));
    assert.match(sentMessages[0]!.text, /NOT_INTERESTED \(No, Maybe Later\)/);
    assert.match(sentMessages[0]!.text, /Indiranagar/);
    assert.match(sentMessages[0]!.text, /Bengaluru/);
    assert.match(sentMessages[0]!.text, /Normal Weight/);
    assert.match(sentMessages[0]!.text, /Getting Better Nutrition/);
    assert.match(sentMessages[0]!.text, /Walking/);
    assert.match(sentMessages[0]!.text, /Traditional Indian favourites/);
    assert.match(sentMessages[0]!.text, /WhatsApp Consent Status: GRANTED/);

    // Repeat NOT_INTERESTED dispatch creates 0 duplicates
    const repeatNotInterested = await dispatchBusinessLeadEmailForRequirement({
      requirementId: leadA.req.id,
      db: prisma,
      env,
      transport,
    });
    assert.equal(repeatNotInterested.status, "ALREADY_EXISTS");
    assert.equal(sentMessages.length, 1);

    // Lead B WITHOUT WhatsApp consent: concurrent INTERESTED triggers -> exactly 1 DB notification & 1 email!
    const leadB = await seedRequirement({
      fullName: "Lead B Concurrent No WhatsApp",
      interestStatus: InterestStatus.INTERESTED,
    });
    // Ensure zero WhatsAppConsent exists for leadB
    const waConsentB = await prisma.whatsAppConsent.findUnique({
      where: { customerRequirementId: leadB.req.id },
    });
    assert.equal(waConsentB, null);

    const [c1, c2, c3] = await Promise.all([
      dispatchBusinessLeadEmailForRequirement({
        requirementId: leadB.req.id,
        db: prisma,
        env,
        transport,
      }),
      dispatchBusinessLeadEmailForRequirement({
        requirementId: leadB.req.id,
        db: prisma,
        env,
        transport,
      }),
      dispatchBusinessLeadEmailForRequirement({
        requirementId: leadB.req.id,
        db: prisma,
        env,
        transport,
      }),
    ]);

    const sentStatuses = [c1.status, c2.status, c3.status].filter(
      (s) => s === "SENT"
    );
    const dupStatuses = [c1.status, c2.status, c3.status].filter(
      (s) => s === "ALREADY_EXISTS"
    );
    assert.equal(sentStatuses.length, 1);
    assert.equal(dupStatuses.length, 2);
    assert.equal(sentMessages.length, 2);
    assert.equal(
      sentMessages[1]!.subject,
      "New Interested Customer – Good Plate Co."
    );
    assert.match(sentMessages[1]!.text, /INTERESTED \(I'm Interested\)/);
    assert.match(sentMessages[1]!.text, /WhatsApp Consent Status: NOT_PROVIDED/);

    // Repeat INTERESTED request later still produces 0 duplicates
    const repeatRes = await dispatchBusinessLeadEmailForRequirement({
      requirementId: leadB.req.id,
      db: prisma,
      env,
      transport,
    });
    assert.equal(repeatRes.status, "ALREADY_EXISTS");
    assert.equal(sentMessages.length, 2);

    const dbRows = await prisma.notification.findMany({
      where: {
        recipientId: leadB.req.id,
        type: BUSINESS_LEAD_EMAIL_TYPE,
      },
    });
    assert.equal(dbRows.length, 1);
    assert.equal(dbRows[0]!.status, "SENT");
    assert.ok(dbRows[0]!.sentAt instanceof Date);
  });

  it("6. keeps interest API successful when email sending fails and handles EMAIL_ENABLED=false over live HTTP", async () => {
    const leadHttp = await seedRequirement({ fullName: "HTTP Non-Blocking Lead" });

    // Live HTTP PATCH /interest with server EMAIL_ENABLED="false" -> 200 OK and zero emails sent
    const httpRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${leadHttp.req.id}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "INTERESTED",
          claimToken: leadHttp.rawClaimToken,
        }),
      }
    );
    assert.equal(httpRes.status, 200);
    const httpBody = (await httpRes.json()) as {
      success: boolean;
      interestStatus: string;
    };
    assert.equal(httpBody.success, true);
    assert.equal(httpBody.interestStatus, "INTERESTED");

    // Disabled config sends 0 messages
    let disabledCalls = 0;
    const disabledRes = await dispatchBusinessLeadEmailForRequirement({
      requirementId: leadHttp.req.id,
      db: prisma,
      env: { EMAIL_ENABLED: "false" },
      transport: {
        async sendMail() {
          disabledCalls += 1;
          return { messageId: "never" };
        },
      },
    });
    assert.equal(disabledRes.status, "DISABLED");
    assert.equal(disabledCalls, 0);

    // Simulate transport throwing inside enabled mode: Notification records FAILED with redacted secret
    const leadFail = await seedRequirement({
      fullName: "Transport Fail Lead",
      interestStatus: InterestStatus.INTERESTED,
    });
    const env = createMockEmailEnv();
    const failRes = await dispatchBusinessLeadEmailForRequirement({
      requirementId: leadFail.req.id,
      db: prisma,
      env,
      transport: {
        async sendMail() {
          const err = Object.assign(
            new Error(
              `421 Temporary failure with secret ${env.SMTP_PASSWORD}`
            ),
            { responseCode: 421 }
          );
          throw err;
        },
      },
    });
    assert.equal(failRes.status, "FAILED");
    const failedRow = await prisma.notification.findUniqueOrThrow({
      where: { id: failRes.notificationId! },
    });
    assert.equal(failedRow.status, "FAILED");
    const payloadJson = JSON.stringify(failedRow.payload);
    assert.ok(!payloadJson.includes(String(env.SMTP_PASSWORD)));
  });

  it("7-8. escapes customer HTML payloads and omits adult nutrition metrics for under-18 leads", async () => {
    const xssPayload = '<img src=x onerror="alert(\'xss\')"> & "Evil"';
    assert.equal(
      escapeHtml(xssPayload),
      "&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt; &amp; &quot;Evil&quot;"
    );

    const minor = await seedRequirement({
      fullName: xssPayload,
      under18: true,
      additionalNotes: "<script>stealCookies()</script>",
      customAllergyName: "<svg onload=alert(1)>",
      interestStatus: InterestStatus.INTERESTED,
    });

    const built = buildBusinessLeadNotificationEmail(minor.req);
    assert.equal(built.isPediatricUnder18, true);
    assert.ok(built.text.includes("Unavailable"));
    assert.ok(!built.html.includes("<script>"));
    assert.ok(!built.html.includes("<img "));
    assert.ok(!built.html.includes("<svg "));
    assert.ok(!built.html.includes("Estimated BMR"));
    assert.ok(!built.html.includes("kcal/day"));
    assert.ok(built.html.includes("&lt;script&gt;stealCookies()&lt;&#x2F;script&gt;"));
    assert.ok(!built.html.includes("PLACEHOLDER"));
    assert.ok(built.html.includes("New Interested Customer"));

    // Under-18 customer with CALCULATED nutrition metrics must include metrics consistently with adults
    const calculatedMinorEmail = buildBusinessLeadNotificationEmail({
      ...minor.req,
      age: 12,
      nutritionCalculationStatus: NutritionCalculationStatus.CALCULATED,
      bmrCalculationMethod: "MIFFLIN_ST_JEOR",
      estimatedBmr: 1250,
      estimatedTdee: 1938,
      estimatedDailyCalories: 1938,
      estimatedProteinGrams: 38,
      estimatedCarbsGrams: null,
      estimatedFatGrams: null,
      macroFormulaVersion: "MAUSHUU_MACRO_V1",
    });
    assert.equal(calculatedMinorEmail.isPediatricUnder18, false);
    assert.ok(calculatedMinorEmail.text.includes("- BMR: 1250 kcal/day"));
    assert.ok(calculatedMinorEmail.text.includes("- TDEE: 1938 kcal/day"));
    assert.ok(calculatedMinorEmail.text.includes("- Estimated Daily Calories: 1938 kcal/day"));
    assert.ok(calculatedMinorEmail.text.includes("- Protein Requirement: 38 g/day"));
    assert.ok(calculatedMinorEmail.html.includes(">BMR<"));
    assert.ok(calculatedMinorEmail.html.includes("1250 kcal&#x2F;day"));
    assert.ok(calculatedMinorEmail.html.includes("1938 kcal&#x2F;day"));
    assert.ok(calculatedMinorEmail.html.includes("38 g&#x2F;day"));
    assert.ok(calculatedMinorEmail.html.includes("MIFFLIN_ST_JEOR (MAUSHUU_MACRO_V1)"));

    // Adult customer with CALCULATED nutrition metrics renders the exact same structure
    const adultLead = await seedRequirement({
      fullName: "Adult Lead",
      under18: false,
      interestStatus: InterestStatus.INTERESTED,
    });
    const calculatedAdultEmail = buildBusinessLeadNotificationEmail(adultLead.req);
    assert.equal(calculatedAdultEmail.isPediatricUnder18, false);
    assert.ok(calculatedAdultEmail.text.includes("- BMR: 1345 kcal/day"));
    assert.ok(calculatedAdultEmail.text.includes("- TDEE: 2085 kcal/day"));
    assert.ok(calculatedAdultEmail.text.includes("- Estimated Daily Calories: 1685 kcal/day"));
    assert.ok(calculatedAdultEmail.text.includes("- Protein Requirement: 114 g/day"));
    assert.ok(calculatedAdultEmail.html.includes(">BMR<"));
    assert.ok(calculatedAdultEmail.html.includes("1345 kcal&#x2F;day"));
    assert.ok(calculatedAdultEmail.html.includes("MIFFLIN_ST_JEOR (MAUSHUU_MACRO_V1)"));
  });

  it("9. safely retries transient FAILED and unstarted PENDING notifications while blocking uncertain timeouts & exhausted attempts", async () => {
    const env = createMockEmailEnv();

    // A. Transient 421 failure -> scheduled & retried by worker -> SENT on attempt 2
    const retryLead = await seedRequirement({
      fullName: "Retry Success Lead",
      interestStatus: InterestStatus.INTERESTED,
    });
    await dispatchBusinessLeadEmailForRequirement({
      requirementId: retryLead.req.id,
      db: prisma,
      env,
      transport: {
        async sendMail() {
          throw Object.assign(new Error("Temporary 421"), { responseCode: 421 });
        },
      },
    });

    const retryNotifId = buildBusinessLeadEmailNotificationId(retryLead.req.id);
    const beforeRetry = await prisma.notification.findUniqueOrThrow({
      where: { id: retryNotifId },
    });
    const beforePayload = beforeRetry.payload as Record<string, unknown>;
    assert.ok(typeof beforePayload.nextRetryAt === "string");

    // Make retry due immediately and execute 2 concurrent worker cycles -> exactly 1 resend!
    await prisma.notification.update({
      where: { id: retryNotifId },
      data: {
        payload: {
          ...beforePayload,
          nextRetryAt: new Date(Date.now() - 5_000).toISOString(),
        } as Prisma.InputJsonValue,
      },
    });

    let retryCalls = 0;
    const [w1, w2] = await Promise.all([
      runBusinessEmailRecoveryCycle({
        db: prisma,
        env,
        transport: {
          async sendMail() {
            retryCalls += 1;
            await new Promise((r) => setTimeout(r, 25));
            return { messageId: "<retry.ok@mock.invalid>" };
          },
        },
      }),
      runBusinessEmailRecoveryCycle({
        db: prisma,
        env,
        transport: {
          async sendMail() {
            retryCalls += 1;
            return { messageId: "<retry.dup@mock.invalid>" };
          },
        },
      }),
    ]);
    assert.equal(retryCalls, 1);
    assert.equal(w1.retriedSucceededCount + w2.retriedSucceededCount, 1);

    const afterRetry = await prisma.notification.findUniqueOrThrow({
      where: { id: retryNotifId },
    });
    assert.equal(afterRetry.status, "SENT");
    assert.ok(afterRetry.sentAt instanceof Date);

    // B. Timeout failure -> deliveryOutcomeUncertain = true, nextRetryAt = null, 0 auto-retries
    const timeoutLead = await seedRequirement({
      fullName: "Timeout Uncertain Lead",
      interestStatus: InterestStatus.INTERESTED,
    });
    const timeoutDispatch = await dispatchBusinessLeadEmailForRequirement({
      requirementId: timeoutLead.req.id,
      db: prisma,
      env,
      transport: {
        async sendMail() {
          throw Object.assign(new Error("Connection timeout"), { code: "ETIMEDOUT" });
        },
      },
    });
    assert.equal(timeoutDispatch.status, "UNCERTAIN");
    assert.equal(timeoutDispatch.deliveryOutcomeUncertain, true);

    // C. Interrupted mid-flight PENDING vs Unstarted PENDING
    const unstartedLead = await seedRequirement({
      fullName: "Unstarted Pending Lead",
      interestStatus: InterestStatus.INTERESTED,
    });
    const interruptedLead = await seedRequirement({
      fullName: "Interrupted Pending Lead",
      interestStatus: InterestStatus.INTERESTED,
    });
    const unstartedId = buildBusinessLeadEmailNotificationId(unstartedLead.req.id);
    const interruptedId = buildBusinessLeadEmailNotificationId(interruptedLead.req.id);

    await prisma.notification.create({
      data: {
        id: unstartedId,
        recipientId: unstartedLead.req.id,
        recipientType: "BUSINESS_LEAD",
        type: BUSINESS_LEAD_EMAIL_TYPE,
        channel: "EMAIL",
        status: "PENDING",
        createdAt: new Date(Date.now() - 120_000),
        payload: {
          version: 1,
          requirementId: unstartedLead.req.id,
          to: ["team@mock-goodplate.invalid"],
          subject: "pending",
          attemptCount: 0,
          maxAttempts: 3,
          nextRetryAt: null,
          deliveryOutcomeUncertain: false,
          sendInFlightAt: null,
        },
      },
    });

    await prisma.notification.create({
      data: {
        id: interruptedId,
        recipientId: interruptedLead.req.id,
        recipientType: "BUSINESS_LEAD",
        type: BUSINESS_LEAD_EMAIL_TYPE,
        channel: "EMAIL",
        status: "PENDING",
        createdAt: new Date(Date.now() - 600_000),
        payload: {
          version: 1,
          requirementId: interruptedLead.req.id,
          to: ["team@mock-goodplate.invalid"],
          subject: "pending",
          attemptCount: 0,
          maxAttempts: 3,
          nextRetryAt: null,
          deliveryOutcomeUncertain: false,
          sendInFlightAt: new Date(Date.now() - 300_000).toISOString(),
        },
      },
    });

    let pendingRecoveryCalls = 0;
    const pendingCycle = await runBusinessEmailRecoveryCycle({
      db: prisma,
      env,
      transport: {
        async sendMail() {
          pendingRecoveryCalls += 1;
          return { messageId: "<pending.recovered@mock.invalid>" };
        },
      },
    });
    assert.equal(pendingRecoveryCalls, 1);
    assert.equal(pendingCycle.retriedSucceededCount, 1);
    assert.equal(pendingCycle.interruptedPendingMarkedUncertainCount, 1);

    const unstartedAfter = await prisma.notification.findUniqueOrThrow({
      where: { id: unstartedId },
    });
    assert.equal(unstartedAfter.status, "SENT");

    const interruptedAfter = await prisma.notification.findUniqueOrThrow({
      where: { id: interruptedId },
    });
    assert.equal(interruptedAfter.status, "FAILED");
    assert.equal(
      (interruptedAfter.payload as { deliveryOutcomeUncertain?: boolean })
        .deliveryOutcomeUncertain,
      true
    );
  });
});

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
  RoleName,
  UserStatus,
  WhatsAppConsentEventType,
  WhatsAppConsentSource,
  WhatsAppConsentStatus,
  WhatsAppFlowState,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
  WhatsAppMessageType,
} from "../app/generated/prisma/client.ts";
import { hashPassword } from "../lib/auth/password.ts";
import type { AuthenticatedContext } from "../lib/auth/session.ts";
import {
  ALLOWED_VISITOR_CONSENT_SOURCES,
  WHATSAPP_CONSENT_WORDING,
  validateWhatsAppConsentInput,
} from "../lib/validation/whatsapp-consent.ts";
import {
  WHATSAPP_BUTTON_PAYLOADS,
  type EnvRecord,
} from "../lib/whatsapp/index.ts";
import {
  WhatsAppConsentServiceError,
  submitWhatsAppConsent,
  tryDispatchWhatsAppWelcomeForRequirement,
  tryDispatchWhatsAppWelcomeIfConsented,
} from "../lib/whatsapp/consent-dispatch.ts";
import { createTestPrismaClient } from "./helpers/test-db.ts";

function generateTestClaimToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function hashTestClaimToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3099";
const TEST_RUN_TAG = `wa_4c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const MOCK_ACCESS_TOKEN = "mock_phase4c_access_token_secret_9876543210";

const prisma = createTestPrismaClient();

const createdRequirementIds: string[] = [];
const createdUserIds: string[] = [];
const createdWaIds: string[] = [];

function createMockEnabledEnv(overrides: EnvRecord = {}): EnvRecord {
  return {
    WHATSAPP_ENABLED: "true",
    WHATSAPP_API_VERSION: "v22.0",
    WHATSAPP_PHONE_NUMBER_ID: "123456789012345",
    WHATSAPP_BUSINESS_ACCOUNT_ID: "987654321098765",
    WHATSAPP_SENDER_DISPLAY_NUMBER: "+919876543210",
    WHATSAPP_ACCESS_TOKEN: MOCK_ACCESS_TOKEN,
    WHATSAPP_WELCOME_TEMPLATE_NAME: "maushuu_welcome_callback_preference",
    WHATSAPP_WELCOME_TEMPLATE_LANG: "en",
    WHATSAPP_CONSENT_POLICY_VERSION: "whatsapp_contact_v1",
    WHATSAPP_API_TIMEOUT_MS: "5000",
    ...overrides,
  };
}

function uniqueContact(suffix: string): {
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

async function createRequirementFixture(params?: {
  fullName?: string;
  interestStatus?: InterestStatus;
  userId?: string | null;
  withClaimToken?: boolean;
  email?: string | null;
}) {
  const contact = uniqueContact(String(createdRequirementIds.length + 1));
  const rawClaimToken =
    params?.withClaimToken === false ? null : generateTestClaimToken();
  const claimTokenHash = rawClaimToken
    ? hashTestClaimToken(rawClaimToken)
    : null;

  const req = await prisma.customerRequirement.create({
    data: {
      userId: params?.userId ?? null,
      claimTokenHash,
      fullName: params?.fullName ?? `Visitor ${TEST_RUN_TAG}`,
      email: params?.email ?? null,
      phone: contact.phone,
      phoneNormalized: contact.phoneNormalized,
      age: 30,
      gender: Gender.FEMALE,
      heightCm: new Prisma.Decimal("162.00"),
      currentWeightKg: new Prisma.Decimal("60.00"),
      fitnessGoal: FitnessGoal.GENERAL_WELLNESS,
      activityLevel: ActivityLevel.MODERATELY_ACTIVE,
      nutritionCalculationStatus: NutritionCalculationStatus.CALCULATED,
      bmrCalculationMethod: "MIFFLIN_ST_JEOR",
      estimatedBmr: 1320,
      estimatedTdee: 2046,
      estimatedDailyCalories: 2046,
      estimatedProteinGrams: 112,
      estimatedCarbsGrams: 240,
      estimatedFatGrams: 64,
      macroFormulaVersion: "MAUSHUU_MACRO_V1",
      interestStatus: params?.interestStatus ?? InterestStatus.PENDING,
      interestedAt:
        params?.interestStatus === InterestStatus.INTERESTED
          ? new Date()
          : null,
      consentAcceptedAt: new Date(),
    },
  });

  createdRequirementIds.push(req.id);
  return { req, rawClaimToken, contact };
}

async function createUserFixture(params: {
  role: RoleName;
  extraRoles?: RoleName[];
  emailVerifiedAt?: Date | null;
  phoneVerifiedAt?: Date | null;
  status?: UserStatus;
}) {
  const email = `wa4c_${params.role.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`;
  const passwordHash = await hashPassword("MaushuuTest#2026");

  const allRoleNames = Array.from(
    new Set([params.role, ...(params.extraRoles ?? [])])
  );
  const roleRows = await prisma.role.findMany({
    where: { name: { in: allRoleNames } },
    include: {
      rolePermissions: {
        include: { permission: true },
      },
    },
  });
  assert.equal(roleRows.length, allRoleNames.length);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      status: params.status ?? UserStatus.ACTIVE,
      emailVerifiedAt: params.emailVerifiedAt ?? null,
      phoneVerifiedAt: params.phoneVerifiedAt ?? null,
      userRoles: {
        create: roleRows.map((r) => ({ roleId: r.id })),
      },
      ...(params.role === RoleName.CUSTOMER
        ? {
            profile: {
              create: {
                firstName: "Verified",
                lastName: "Customer",
              },
            },
          }
        : {
            staffProfile: {
              create: {
                firstName: "Staff",
                lastName: params.role,
              },
            },
          }),
    },
  });

  createdUserIds.push(user.id);

  const permissions = new Set<string>(
    roleRows.flatMap((roleRow) =>
      roleRow.rolePermissions.map(
        (rp) => `${rp.permission.action}:${rp.permission.resource}`
      )
    )
  );

  const auth: AuthenticatedContext = {
    sessionId: crypto.randomUUID(),
    userId: user.id,
    email: user.email,
    phone: user.phone,
    status: user.status,
    mustChangePassword: false,
    emailVerifiedAt: user.emailVerifiedAt,
    phoneVerifiedAt: user.phoneVerifiedAt,
    lastLoginAt: null,
    createdAt: user.createdAt,
    roles: allRoleNames,
    permissions,
    profile: null,
  };

  return { user, auth };
}

async function createSessionCookieHeader(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashTestClaimToken(rawToken);
  const now = new Date();
  await prisma.userSession.create({
    data: {
      userId,
      tokenHash,
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      absoluteExpiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      lastUsedAt: now,
      ipAddress: "127.0.0.1",
      userAgent: "Phase4CHardeningTest/1.0",
    },
  });
  return formatCookieHeader({ maushuu_session: rawToken });
}

async function seedGrantedConsentFixture(
  req: { id: string },
  contact: { phoneNormalized: string; waId: string }
) {
  const now = new Date();
  const consent = await prisma.whatsAppConsent.create({
    data: {
      customerRequirementId: req.id,
      phoneNormalized: contact.phoneNormalized,
      waId: contact.waId,
      status: WhatsAppConsentStatus.GRANTED,
      consentedAt: now,
      consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
      policyVersion: "whatsapp_contact_v1",
      consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
    },
  });
  await prisma.whatsAppConsentEvent.create({
    data: {
      whatsAppConsentId: consent.id,
      customerRequirementId: req.id,
      phoneNormalized: contact.phoneNormalized,
      waId: contact.waId,
      previousStatus: null,
      newStatus: WhatsAppConsentStatus.GRANTED,
      eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
      consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
      consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
      policyVersion: "whatsapp_contact_v1",
      eventTimestamp: now,
    },
  });
}

function extractCookiePairs(response: Response): Record<string, string> {
  const headers = response.headers as unknown as {
    getSetCookie?: () => string[];
  };
  const setCookies =
    typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
  const result: Record<string, string> = {};
  for (const raw of setCookies) {
    const firstPart = raw.split(";")[0] ?? "";
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx > 0) {
      result[firstPart.slice(0, eqIdx).trim()] = firstPart
        .slice(eqIdx + 1)
        .trim();
    }
  }
  return result;
}

function formatCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .filter(([, value]) => value.length > 0)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

describe("Phase 4C WhatsApp Consent & Welcome Dispatch", () => {
  after(async () => {
    try {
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
      if (createdUserIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: { actorId: { in: createdUserIds } },
        });
        await prisma.userSession.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
        await prisma.userRole.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
        await prisma.customerProfile.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
        await prisma.staffProfile.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it("rejects unchecked checkbox values and saves zero consent or messages", () => {
    for (const badBody of [
      {},
      { whatsappConsentAccepted: false },
      { whatsappConsentAccepted: "true" },
      { whatsappConsentAccepted: 1 },
      { whatsappConsentAccepted: true, consentSource: "WHATSAPP_STOP_KEYWORD" },
      { whatsappConsentAccepted: true, consentSource: "ADMIN_MANUAL" },
      { whatsappConsentAccepted: true, reconsent: "true" },
    ]) {
      const res = validateWhatsAppConsentInput(badBody);
      assert.equal(res.ok, false);
    }

    const ok = validateWhatsAppConsentInput({
      whatsappConsentAccepted: true,
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.data.consentSource, ALLOWED_VISITOR_CONSENT_SOURCES[0]);
      assert.equal(ok.data.reconsent, false);
    }
  });

  it("defers welcome message when consent is recorded before INTERESTED, then dispatches exactly once when INTERESTED is set", async () => {
    const { req, rawClaimToken } = await createRequirementFixture({
      fullName: "Ananya Sharma",
      interestStatus: InterestStatus.PENDING,
    });

    let metaCalls = 0;
    const mockFetch: typeof fetch = async () => {
      metaCalls += 1;
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.defer` }] }),
        { status: 200 }
      );
    };
    const env = createMockEnabledEnv();

    // 1. Consent recorded BEFORE visitor clicks "I am Interested" -> ZERO Meta calls
    const consentResult = await submitWhatsAppConsent({
      requirementId: req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: rawClaimToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "203.0.113.10",
      userAgent: "Phase4CTest/1.0",
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });

    assert.equal(consentResult.httpStatus, 201);
    assert.equal(consentResult.body.duplicate, false);
    assert.equal(consentResult.body.consent.status, WhatsAppConsentStatus.GRANTED);
    assert.equal(
      consentResult.body.dispatch.status,
      "DEFERRED_AWAITING_INTEREST"
    );
    assert.equal(metaCalls, 0);

    const savedConsent = await prisma.whatsAppConsent.findUniqueOrThrow({
      where: { customerRequirementId: req.id },
    });
    assert.equal(savedConsent.consentTextSnapshot, WHATSAPP_CONSENT_WORDING);
    assert.equal(savedConsent.policyVersion, "whatsapp_contact_v1");
    assert.equal(
      await prisma.whatsAppConversation.count({
        where: { customerRequirementId: req.id },
      }),
      0
    );

    // 2. Visitor now clicks "I am Interested" -> triggers exactly ONE welcome template
    await prisma.customerRequirement.update({
      where: { id: req.id },
      data: {
        interestStatus: InterestStatus.INTERESTED,
        interestedAt: new Date(),
      },
    });

    const dispatchAfterInterest = await tryDispatchWhatsAppWelcomeIfConsented({
      requirementId: req.id,
      auth: null,
      explicitClaimToken: rawClaimToken!,
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });

    assert.ok(dispatchAfterInterest);
    assert.equal(dispatchAfterInterest.status, "DISPATCHED");
    assert.equal(dispatchAfterInterest.attemptNumber, 1);
    assert.equal(metaCalls, 1);

    // 3. Repeating interest update does NOT send a second message
    const repeatDispatch = await tryDispatchWhatsAppWelcomeIfConsented({
      requirementId: req.id,
      auth: null,
      explicitClaimToken: rawClaimToken!,
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });
    assert.equal(repeatDispatch?.status, "ALREADY_SENT");
    assert.equal(metaCalls, 1);
  });

  it("does NOT send any WhatsApp message when visitor clicks INTERESTED without WhatsApp consent, and dispatches once when consent follows", async () => {
    const { req, rawClaimToken } = await createRequirementFixture({
      fullName: "Rohan Mehta",
      interestStatus: InterestStatus.PENDING,
    });

    let metaCalls = 0;
    const capturedBodies: Array<Record<string, unknown>> = [];
    const mockFetch: typeof fetch = async (_url, init) => {
      metaCalls += 1;
      capturedBodies.push(
        JSON.parse(String(init?.body)) as Record<string, unknown>
      );
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.intfirst` }] }),
        { status: 200 }
      );
    };
    const env = createMockEnabledEnv();

    // 1. Visitor clicks INTERESTED without granting WhatsApp consent -> null, 0 Meta calls
    await prisma.customerRequirement.update({
      where: { id: req.id },
      data: {
        interestStatus: InterestStatus.INTERESTED,
        interestedAt: new Date(),
      },
    });

    const dispatchWithoutConsent = await tryDispatchWhatsAppWelcomeIfConsented({
      requirementId: req.id,
      auth: null,
      explicitClaimToken: rawClaimToken!,
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });
    assert.equal(dispatchWithoutConsent, null);
    assert.equal(metaCalls, 0);

    // 2. Visitor later grants explicit consent -> immediately dispatches once
    const consentResult = await submitWhatsAppConsent({
      requirementId: req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_POST_INTEREST_FORM",
        reconsent: false,
      },
      explicitClaimToken: rawClaimToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "203.0.113.11",
      userAgent: "Phase4CTest/1.0",
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });

    assert.equal(consentResult.httpStatus, 201);
    assert.equal(consentResult.body.dispatch.status, "DISPATCHED");
    assert.equal(metaCalls, 1);
    assert.equal(capturedBodies.length, 1);
    const capturedBody = capturedBodies[0]!;
    assert.equal(capturedBody.type, "template");
    const components = (capturedBody.template as { components: unknown[] })
      .components;
    assert.equal(
      JSON.stringify(components).includes(WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES),
      true
    );
    assert.equal(
      JSON.stringify(components).includes(WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO),
      true
    );

    const msg = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: consentResult.body.dispatch.messageId! },
    });
    assert.equal(msg.deliveryStatus, WhatsAppMessageStatus.ACCEPTED);
    assert.equal(msg.metaMessageId, `wamid.${TEST_RUN_TAG}.intfirst`);

    const conv = await prisma.whatsAppConversation.findUniqueOrThrow({
      where: { id: consentResult.body.dispatch.conversationId! },
    });
    assert.equal(
      conv.flowState,
      WhatsAppFlowState.AWAITING_TIME_PREFERENCE_CHOICE
    );
  });

  it("serializes repeated and concurrent consent/dispatch calls without duplicating conversations or Meta messages", async () => {
    const { req, rawClaimToken } = await createRequirementFixture({
      fullName: "Concurrent Lead",
      interestStatus: InterestStatus.INTERESTED,
    });

    let metaCalls = 0;
    const mockFetch: typeof fetch = async () => {
      metaCalls += 1;
      await new Promise((r) => setTimeout(r, 30));
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.conc.${metaCalls}` }] }),
        { status: 200 }
      );
    };
    const env = createMockEnabledEnv();

    const results = await Promise.all([
      submitWhatsAppConsent({
        requirementId: req.id,
        input: {
          whatsappConsentAccepted: true,
          consentSource: "WEB_RESULTS_PAGE",
          reconsent: false,
        },
        explicitClaimToken: rawClaimToken!,
        cookieClaim: null,
        auth: null,
        ipAddress: "203.0.113.12",
        userAgent: null,
        db: prisma,
        env,
        fetchImpl: mockFetch,
      }),
      submitWhatsAppConsent({
        requirementId: req.id,
        input: {
          whatsappConsentAccepted: true,
          consentSource: "WEB_RESULTS_PAGE",
          reconsent: false,
        },
        explicitClaimToken: rawClaimToken!,
        cookieClaim: null,
        auth: null,
        ipAddress: "203.0.113.12",
        userAgent: null,
        db: prisma,
        env,
        fetchImpl: mockFetch,
      }),
      submitWhatsAppConsent({
        requirementId: req.id,
        input: {
          whatsappConsentAccepted: true,
          consentSource: "WEB_RESULTS_PAGE",
          reconsent: false,
        },
        explicitClaimToken: rawClaimToken!,
        cookieClaim: null,
        auth: null,
        ipAddress: "203.0.113.12",
        userAgent: null,
        db: prisma,
        env,
        fetchImpl: mockFetch,
      }),
    ]);

    assert.equal(metaCalls, 1);
    const createdCount = results.filter((r) => r.httpStatus === 201).length;
    assert.equal(createdCount, 1);
    assert.equal(
      await prisma.whatsAppConsentEvent.count({
        where: { customerRequirementId: req.id },
      }),
      1
    );
    assert.equal(
      await prisma.whatsAppConversation.count({
        where: { customerRequirementId: req.id },
      }),
      1
    );
    assert.equal(
      await prisma.whatsAppMessage.count({
        where: { customerRequirementId: req.id },
      }),
      1
    );

    // Sequential repeat returns ALREADY_SENT with 0 additional Meta calls
    const repeat = await submitWhatsAppConsent({
      requirementId: req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: rawClaimToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "203.0.113.12",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });
    assert.equal(repeat.httpStatus, 200);
    assert.equal(repeat.body.duplicate, true);
    assert.equal(repeat.body.dispatch.status, "ALREADY_SENT");
    assert.equal(metaCalls, 1);
  });

  it("enforces strict authorization: rejects all 5 staff roles, invalid claim tokens, unverified customers, and email matching", async () => {
    const staffRoles: RoleName[] = [
      RoleName.ADMIN,
      RoleName.MANAGER,
      RoleName.CUSTOMER_SUPPORT,
      RoleName.KITCHEN,
      RoleName.DELIVERY,
    ];

    const { req: anonReq, rawClaimToken } = await createRequirementFixture({
      interestStatus: InterestStatus.INTERESTED,
    });

    let metaCalls = 0;
    const mockFetch: typeof fetch = async () => {
      metaCalls += 1;
      return new Response("{}", { status: 200 });
    };
    const env = createMockEnabledEnv();

    // 1. All 5 staff roles rejected even when supplying valid claimToken
    for (const role of staffRoles) {
      const { auth: staffAuth } = await createUserFixture({
        role,
        emailVerifiedAt: new Date(),
      });
      await assert.rejects(
        () =>
          submitWhatsAppConsent({
            requirementId: anonReq.id,
            input: {
              whatsappConsentAccepted: true,
              consentSource: "WEB_RESULTS_PAGE",
              reconsent: false,
            },
            explicitClaimToken: rawClaimToken!,
            cookieClaim: null,
            auth: staffAuth,
            ipAddress: "127.0.0.1",
            userAgent: null,
            db: prisma,
            env,
            fetchImpl: mockFetch,
          }),
        (err: unknown) =>
          err instanceof WhatsAppConsentServiceError &&
          err.status === 403 &&
          err.code === "STAFF_CONSENT_FORBIDDEN"
      );
    }

    // 2. Missing / invalid claim tokens rejected for anonymous visitor
    await assert.rejects(
      () =>
        submitWhatsAppConsent({
          requirementId: anonReq.id,
          input: {
            whatsappConsentAccepted: true,
            consentSource: "WEB_RESULTS_PAGE",
            reconsent: false,
          },
          cookieClaim: null,
          auth: null,
          ipAddress: "127.0.0.1",
          userAgent: null,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 401 &&
        err.code === "MISSING_REQUIREMENT_CLAIM"
    );

    await assert.rejects(
      () =>
        submitWhatsAppConsent({
          requirementId: anonReq.id,
          input: {
            whatsappConsentAccepted: true,
            consentSource: "WEB_RESULTS_PAGE",
            reconsent: false,
          },
          explicitClaimToken: "deadbeef".repeat(8),
          cookieClaim: null,
          auth: null,
          ipAddress: "127.0.0.1",
          userAgent: null,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "INVALID_REQUIREMENT_CLAIM"
    );

    // 3. Unverified CUSTOMER owning linked requirement is rejected
    const { user: unverifiedUser, auth: unverifiedAuth } =
      await createUserFixture({
        role: RoleName.CUSTOMER,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
      });
    const { req: unverifiedReq } = await createRequirementFixture({
      userId: unverifiedUser.id,
      withClaimToken: false,
      interestStatus: InterestStatus.INTERESTED,
    });

    await assert.rejects(
      () =>
        submitWhatsAppConsent({
          requirementId: unverifiedReq.id,
          input: {
            whatsappConsentAccepted: true,
            consentSource: "WEB_RESULTS_PAGE",
            reconsent: false,
          },
          cookieClaim: null,
          auth: unverifiedAuth,
          ipAddress: "127.0.0.1",
          userAgent: null,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "UNVERIFIED_CUSTOMER_ACCOUNT"
    );

    // 4. Verified CUSTOMER owning unlinked row ONLY by matching email (NO claimToken) is REJECTED
    const { user: verifiedUser, auth: verifiedAuth } = await createUserFixture({
      role: RoleName.CUSTOMER,
      emailVerifiedAt: new Date(),
    });
    const { req: emailOnlyReq } = await createRequirementFixture({
      userId: null,
      email: verifiedUser.email,
      interestStatus: InterestStatus.INTERESTED,
    });
    await assert.rejects(
      () =>
        submitWhatsAppConsent({
          requirementId: emailOnlyReq.id,
          input: {
            whatsappConsentAccepted: true,
            consentSource: "WEB_RESULTS_PAGE",
            reconsent: false,
          },
          cookieClaim: null,
          auth: verifiedAuth,
          ipAddress: "127.0.0.1",
          userAgent: null,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "INVALID_REQUIREMENT_CLAIM"
    );

    // 5. Verified CUSTOMER owning linked requirement succeeds (and dispatches)
    const { req: verifiedOwnedReq } = await createRequirementFixture({
      userId: verifiedUser.id,
      withClaimToken: false,
      interestStatus: InterestStatus.INTERESTED,
    });
    const verifiedRes = await submitWhatsAppConsent({
      requirementId: verifiedOwnedReq.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      cookieClaim: null,
      auth: verifiedAuth,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env: createMockEnabledEnv({ WHATSAPP_ENABLED: "false" }),
      fetchImpl: mockFetch,
    });
    assert.equal(verifiedRes.httpStatus, 201);
    assert.equal(verifiedRes.body.dispatch.status, "DISABLED");
    assert.equal(metaCalls, 0);
  });

  it("blocks active suppression until explicit reconsent=true, then starts a new attempt without reusing old idempotency keys", async () => {
    const { req, rawClaimToken, contact } = await createRequirementFixture({
      fullName: "Suppression Cycle Lead",
      interestStatus: InterestStatus.INTERESTED,
    });

    const t1 = new Date("2026-11-29T07:00:00.000Z");
    const t2 = new Date("2026-11-29T07:10:00.000Z");

    // Seed an earlier revoked consent, Attempt 1 (OPTED_OUT), CANCELLED message, and active suppression
    await prisma.$transaction(async (tx) => {
      const consent = await tx.whatsAppConsent.create({
        data: {
          customerRequirementId: req.id,
          phoneNormalized: contact.phoneNormalized,
          waId: contact.waId,
          status: WhatsAppConsentStatus.REVOKED,
          consentedAt: t1,
          revokedAt: t2,
          consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
          policyVersion: "whatsapp_contact_v1",
          consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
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
          previousStatus: null,
          newStatus: WhatsAppConsentStatus.GRANTED,
          eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
          consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
          consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
          policyVersion: "whatsapp_contact_v1",
          eventTimestamp: t1,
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
          consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
          policyVersion: "whatsapp_contact_v1",
          eventTimestamp: t2,
          revocationReason: "Visitor replied STOP",
        },
      });
      const conv1 = await tx.whatsAppConversation.create({
        data: {
          customerRequirementId: req.id,
          phoneNumberId: "123456789012345",
          waId: contact.waId,
          attemptNumber: 1,
          flowState: WhatsAppFlowState.OPTED_OUT,
          isActive: false,
          automationStoppedAt: t2,
        },
      });
      await tx.whatsAppMessage.create({
        data: {
          conversationId: conv1.id,
          customerRequirementId: req.id,
          direction: WhatsAppMessageDirection.OUTBOUND,
          messageType: WhatsAppMessageType.TEMPLATE,
          idempotencyKey: `welcome:${conv1.id}`,
          senderPhoneNumberId: "123456789012345",
          recipientWaId: contact.waId,
          deliveryStatus: WhatsAppMessageStatus.CANCELLED,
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
    });

    let metaCalls = 0;
    const mockFetch: typeof fetch = async () => {
      metaCalls += 1;
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.attempt2` }] }),
        { status: 200 }
      );
    };
    const env = createMockEnabledEnv();

    // 1. Without reconsent=true, active suppression blocks consent and sends 0 messages
    await assert.rejects(
      () =>
        submitWhatsAppConsent({
          requirementId: req.id,
          input: {
            whatsappConsentAccepted: true,
            consentSource: "WEB_RESULTS_PAGE",
            reconsent: false,
          },
          explicitClaimToken: rawClaimToken!,
          cookieClaim: null,
          auth: null,
          ipAddress: "203.0.113.15",
          userAgent: null,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 409 &&
        err.code === "WHATSAPP_RECIPIENT_SUPPRESSED"
    );
    assert.equal(metaCalls, 0);

    // 2. With explicit reconsent=true, clears suppression while preserving history & starts Attempt 2
    const regrantRes = await submitWhatsAppConsent({
      requirementId: req.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_POST_INTEREST_FORM",
        reconsent: true,
      },
      explicitClaimToken: rawClaimToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "203.0.113.15",
      userAgent: null,
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });

    assert.equal(regrantRes.httpStatus, 201);
    assert.equal(regrantRes.body.dispatch.status, "DISPATCHED");
    assert.equal(regrantRes.body.dispatch.attemptNumber, 2);
    assert.equal(metaCalls, 1);

    const events = await prisma.whatsAppConsentEvent.findMany({
      where: { customerRequirementId: req.id },
      orderBy: { eventTimestamp: "asc" },
    });
    assert.equal(events.length, 3);
    assert.equal(events[2]!.eventType, WhatsAppConsentEventType.CONSENT_REGRANTED);

    const suppression = await prisma.whatsAppSuppression.findUniqueOrThrow({
      where: { waId: contact.waId },
    });
    assert.equal(suppression.isActive, false);
    assert.equal(suppression.reason, "STOP_KEYWORD");
    assert.equal(suppression.reconsentEventId, events[2]!.id);

    const messages = await prisma.whatsAppMessage.findMany({
      where: { customerRequirementId: req.id },
      orderBy: { createdAt: "asc" },
    });
    assert.equal(messages.length, 2);
    assert.notEqual(messages[0]!.idempotencyKey, messages[1]!.idempotencyKey);
    assert.equal(messages[0]!.deliveryStatus, WhatsAppMessageStatus.CANCELLED);
    assert.equal(messages[1]!.deliveryStatus, WhatsAppMessageStatus.ACCEPTED);
  });

  it("handles disabled WhatsApp mode, definitive Meta failures, timeouts (uncertain delivery), and pre-existing QUEUED (IN_PROGRESS) safely", async () => {
    const envEnabled = createMockEnabledEnv();
    const envDisabled = createMockEnabledEnv({ WHATSAPP_ENABLED: "false" });

    // A. Disabled mode -> saves consent, 0 Meta calls
    const { req: disabledReq, rawClaimToken: disabledToken } =
      await createRequirementFixture({
        interestStatus: InterestStatus.INTERESTED,
      });
    let disabledMetaCalls = 0;
    const disabledRes = await submitWhatsAppConsent({
      requirementId: disabledReq.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: disabledToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env: envDisabled,
      fetchImpl: async () => {
        disabledMetaCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(disabledRes.httpStatus, 201);
    assert.equal(disabledRes.body.dispatch.status, "DISABLED");
    assert.equal(disabledMetaCalls, 0);

    // B. Definitive Meta API failure (HTTP 401 code 190 leaking secret + phone) -> returns 201, FAILED sanitized, 0 retries
    const { req: failReq, rawClaimToken: failToken } =
      await createRequirementFixture({
        interestStatus: InterestStatus.INTERESTED,
      });
    let failMetaCalls = 0;
    const failRes = await submitWhatsAppConsent({
      requirementId: failReq.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: failToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env: envEnabled,
      fetchImpl: async () => {
        failMetaCalls += 1;
        return new Response(
          JSON.stringify({
            error: {
              message: `Bad token ${MOCK_ACCESS_TOKEN} for +919876543210`,
              code: 190,
              type: "OAuthException",
            },
          }),
          { status: 401 }
        );
      },
    });
    assert.equal(failRes.httpStatus, 201);
    assert.equal(failRes.body.dispatch.status, "FAILED");
    assert.equal(failRes.body.dispatch.deliveryOutcomeUncertain, false);
    assert.equal(failMetaCalls, 1);

    const failedMsg = await prisma.whatsAppMessage.findUniqueOrThrow({
      where: { id: failRes.body.dispatch.messageId! },
    });
    assert.equal(failedMsg.deliveryStatus, WhatsAppMessageStatus.FAILED);
    assert.equal(failedMsg.nextRetryAt, null);
    assert.equal(failedMsg.metaErrorMessage?.includes(MOCK_ACCESS_TOKEN), false);
    assert.equal(failedMsg.metaErrorMessage?.includes("919876543210"), false);

    // C. Timeout -> returns 201 UNCERTAIN_TIMEOUT (deliveryOutcomeUncertain=true), 0 auto-retries, repeat never resends
    const { req: timeoutReq, rawClaimToken: timeoutToken } =
      await createRequirementFixture({
        interestStatus: InterestStatus.INTERESTED,
      });
    let timeoutMetaCalls = 0;
    const timeoutRes = await submitWhatsAppConsent({
      requirementId: timeoutReq.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: timeoutToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env: envEnabled,
      fetchImpl: async () => {
        timeoutMetaCalls += 1;
        const abortErr = new Error("Simulated AbortError");
        abortErr.name = "AbortError";
        throw abortErr;
      },
    });
    assert.equal(timeoutRes.httpStatus, 201);
    assert.equal(timeoutRes.body.dispatch.status, "UNCERTAIN_TIMEOUT");
    assert.equal(timeoutRes.body.dispatch.deliveryOutcomeUncertain, true);
    assert.equal(timeoutMetaCalls, 1);

    const repeatAfterTimeout = await submitWhatsAppConsent({
      requirementId: timeoutReq.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: timeoutToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env: envEnabled,
      fetchImpl: async () => {
        timeoutMetaCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(repeatAfterTimeout.httpStatus, 200);
    assert.equal(repeatAfterTimeout.body.dispatch.status, "UNCERTAIN_TIMEOUT");
    assert.equal(timeoutMetaCalls, 1);

    // D. Pre-existing QUEUED message (in-flight or post-crash) -> returns IN_PROGRESS with 0 Meta calls
    const { req: queuedReq, rawClaimToken: queuedToken, contact: queuedContact } =
      await createRequirementFixture({
        interestStatus: InterestStatus.INTERESTED,
      });
    const qConsent = await prisma.whatsAppConsent.create({
      data: {
        customerRequirementId: queuedReq.id,
        phoneNormalized: queuedContact.phoneNormalized,
        waId: queuedContact.waId,
        status: WhatsAppConsentStatus.GRANTED,
        consentedAt: new Date(),
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        policyVersion: "whatsapp_contact_v1",
        consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
      },
    });
    const qEvent = await prisma.whatsAppConsentEvent.create({
      data: {
        whatsAppConsentId: qConsent.id,
        customerRequirementId: queuedReq.id,
        phoneNormalized: queuedContact.phoneNormalized,
        waId: queuedContact.waId,
        previousStatus: null,
        newStatus: WhatsAppConsentStatus.GRANTED,
        eventType: WhatsAppConsentEventType.CONSENT_GRANTED,
        consentSource: WhatsAppConsentSource.WEB_RESULTS_PAGE,
        consentTextSnapshot: WHATSAPP_CONSENT_WORDING,
        policyVersion: "whatsapp_contact_v1",
        eventTimestamp: new Date(),
      },
    });
    const qConv = await prisma.whatsAppConversation.create({
      data: {
        customerRequirementId: queuedReq.id,
        phoneNumberId: "123456789012345",
        waId: queuedContact.waId,
        attemptNumber: 1,
        consentEventId: qEvent.id,
        flowState: WhatsAppFlowState.WELCOME_PENDING,
        isActive: true,
      },
    });
    const qMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: qConv.id,
        customerRequirementId: queuedReq.id,
        direction: WhatsAppMessageDirection.OUTBOUND,
        messageType: WhatsAppMessageType.TEMPLATE,
        idempotencyKey: `welcome:${qConv.id}`,
        senderPhoneNumberId: "123456789012345",
        recipientWaId: queuedContact.waId,
        deliveryStatus: WhatsAppMessageStatus.QUEUED,
      },
    });

    let queuedMetaCalls = 0;
    const queuedDispatch = await tryDispatchWhatsAppWelcomeForRequirement({
      requirementId: queuedReq.id,
      auth: null,
      explicitClaimToken: queuedToken!,
      db: prisma,
      env: envEnabled,
      fetchImpl: async () => {
        queuedMetaCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(queuedDispatch.summary.status, "IN_PROGRESS");
    assert.equal(queuedDispatch.summary.messageId, qMsg.id);
    assert.equal(queuedMetaCalls, 0);

    const repeatQueuedConsent = await submitWhatsAppConsent({
      requirementId: queuedReq.id,
      input: {
        whatsappConsentAccepted: true,
        consentSource: "WEB_RESULTS_PAGE",
        reconsent: false,
      },
      explicitClaimToken: queuedToken!,
      cookieClaim: null,
      auth: null,
      ipAddress: "127.0.0.1",
      userAgent: null,
      db: prisma,
      env: envEnabled,
      fetchImpl: async () => {
        queuedMetaCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(repeatQueuedConsent.httpStatus, 200);
    assert.equal(repeatQueuedConsent.body.dispatch.status, "IN_PROGRESS");
    assert.equal(queuedMetaCalls, 0);
  });

  it("exercises HTTP routes POST /whatsapp-consent and PATCH /interest end-to-end against meal_service_test with WHATSAPP_ENABLED=false", async () => {
    const contact = uniqueContact("9001");
    const submitRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: `HTTP Flow ${TEST_RUN_TAG}`,
        phone: contact.phone,
        age: 28,
        gender: "MALE",
        heightCm: 175,
        currentWeightKg: 72,
        fitnessGoal: "MAINTENANCE",
        activityLevel: "MODERATELY_ACTIVE",
        dietaryPreference: "VEGETARIAN",
        consentAccepted: true,
      }),
    });
    assert.equal(submitRes.status, 201);
    const submitCookies = extractCookiePairs(submitRes);
    const submitBody = (await submitRes.json()) as {
      submissionId: string;
      claimToken?: string;
    };
    createdRequirementIds.push(submitBody.submissionId);
    const reqCookieHeader = formatCookieHeader({
      maushuu_req_claim: submitCookies.maushuu_req_claim ?? "",
    });

    // 1. Cross-origin Origin rejected (403 INVALID_ORIGIN)
    const badOriginRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${submitBody.submissionId}/whatsapp-consent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
          Cookie: reqCookieHeader,
        },
        body: JSON.stringify({ whatsappConsentAccepted: true }),
      }
    );
    assert.equal(badOriginRes.status, 403);
    assert.equal(badOriginRes.headers.get("cache-control"), "no-store");

    // 2. Unchecked checkbox -> 400 VALIDATION_ERROR
    const uncheckedRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${submitBody.submissionId}/whatsapp-consent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: reqCookieHeader,
        },
        body: JSON.stringify({ whatsappConsentAccepted: false }),
      }
    );
    assert.equal(uncheckedRes.status, 400);

    // 3. Explicit consent before interest -> 201 DEFERRED_AWAITING_INTEREST
    const consentRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${submitBody.submissionId}/whatsapp-consent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: reqCookieHeader,
        },
        body: JSON.stringify({
          whatsappConsentAccepted: true,
          consentSource: "WEB_RESULTS_PAGE",
        }),
      }
    );
    assert.equal(consentRes.status, 201);
    assert.equal(consentRes.headers.get("cache-control"), "no-store");
    const consentJson = (await consentRes.json()) as {
      dispatch: { status: string };
      consent: { status: string };
    };
    assert.equal(consentJson.consent.status, "GRANTED");
    assert.equal(consentJson.dispatch.status, "DISABLED" === consentJson.dispatch.status ? "__unexpected__" : "DEFERRED_AWAITING_INTEREST");

    // 4. PATCH /interest -> 200 OK with whatsappDispatch.status = "DISABLED" (WHATSAPP_ENABLED=false on test server)
    const interestRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${submitBody.submissionId}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: reqCookieHeader,
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(interestRes.status, 200);
    const interestJson = (await interestRes.json()) as {
      interestStatus: string;
      whatsappDispatch?: { status: string };
    };
    assert.equal(interestJson.interestStatus, "INTERESTED");
    assert.equal(interestJson.whatsappDispatch?.status, "DISABLED");

    // 5. Rate limit enforced at >10 requests / 15 min on whatsapp-consent
    let hit429 = false;
    for (let i = 0; i < 12; i += 1) {
      const probe = await fetch(
        `${BASE_URL}/api/customer-requirements/${submitBody.submissionId}/whatsapp-consent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ whatsappConsentAccepted: false }),
        }
      );
      if (probe.status === 429) {
        hit429 = true;
        assert.ok(probe.headers.get("retry-after"));
        assert.equal(probe.headers.get("cache-control"), "no-store");
        break;
      }
    }
    assert.equal(hit429, true);
  });

  it("enforces defense-in-depth actor authorization inside WhatsApp dispatch services", async () => {
    const staffRoles: RoleName[] = [
      RoleName.ADMIN,
      RoleName.MANAGER,
      RoleName.CUSTOMER_SUPPORT,
      RoleName.KITCHEN,
      RoleName.DELIVERY,
    ];

    let metaCalls = 0;
    const mockFetch: typeof fetch = async () => {
      metaCalls += 1;
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.${TEST_RUN_TAG}.authz.${metaCalls}` }] }),
        { status: 200 }
      );
    };
    const env = createMockEnabledEnv();

    const { req: unlinkedConsentedReq, rawClaimToken, contact: unlinkedContact } =
      await createRequirementFixture({
        fullName: "Unlinked Consented Lead",
        interestStatus: InterestStatus.INTERESTED,
      });
    await seedGrantedConsentFixture(unlinkedConsentedReq, unlinkedContact);

    // 1. All 5 staff roles rejected on tryDispatchWhatsAppWelcomeIfConsented even with valid claimToken
    for (const role of staffRoles) {
      const { user: staffUser, auth: staffAuth } = await createUserFixture({
        role,
        emailVerifiedAt: new Date(),
      });

      await assert.rejects(
        () =>
          tryDispatchWhatsAppWelcomeIfConsented({
            requirementId: unlinkedConsentedReq.id,
            auth: staffAuth,
            explicitClaimToken: rawClaimToken!,
            db: prisma,
            env,
            fetchImpl: mockFetch,
          }),
        (err: unknown) =>
          err instanceof WhatsAppConsentServiceError &&
          err.status === 403 &&
          err.code === "STAFF_DISPATCH_FORBIDDEN"
      );

      // 2. All 5 staff roles rejected even when owning a linked consented+interested requirement
      const { req: staffOwnedReq, contact: staffContact } =
        await createRequirementFixture({
          userId: staffUser.id,
          withClaimToken: false,
          interestStatus: InterestStatus.INTERESTED,
        });
      await seedGrantedConsentFixture(staffOwnedReq, staffContact);

      await assert.rejects(
        () =>
          tryDispatchWhatsAppWelcomeIfConsented({
            requirementId: staffOwnedReq.id,
            auth: staffAuth,
            db: prisma,
            env,
            fetchImpl: mockFetch,
          }),
        (err: unknown) =>
          err instanceof WhatsAppConsentServiceError &&
          err.status === 403 &&
          err.code === "STAFF_DISPATCH_FORBIDDEN"
      );
    }

    // 3. Mixed-role [CUSTOMER, ADMIN] account rejected
    const { auth: mixedAuth } = await createUserFixture({
      role: RoleName.CUSTOMER,
      extraRoles: [RoleName.ADMIN],
      emailVerifiedAt: new Date(),
    });
    await assert.rejects(
      () =>
        tryDispatchWhatsAppWelcomeIfConsented({
          requirementId: unlinkedConsentedReq.id,
          auth: mixedAuth,
          explicitClaimToken: rawClaimToken!,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "STAFF_DISPATCH_FORBIDDEN"
    );

    // 4. Suspended CUSTOMER account rejected with 403 ACCOUNT_NOT_ACTIVE
    const { user: suspendedUser, auth: suspendedAuth } = await createUserFixture({
      role: RoleName.CUSTOMER,
      status: UserStatus.SUSPENDED,
      emailVerifiedAt: new Date(),
    });
    const { req: suspendedReq, contact: suspendedContact } =
      await createRequirementFixture({
        userId: suspendedUser.id,
        withClaimToken: false,
        interestStatus: InterestStatus.INTERESTED,
      });
    await seedGrantedConsentFixture(suspendedReq, suspendedContact);
    await assert.rejects(
      () =>
        tryDispatchWhatsAppWelcomeIfConsented({
          requirementId: suspendedReq.id,
          auth: suspendedAuth,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "ACCOUNT_NOT_ACTIVE"
    );

    // 5. Unverified CUSTOMER linked to consented+interested lead rejected
    const { user: unverifiedUser, auth: unverifiedAuth } =
      await createUserFixture({
        role: RoleName.CUSTOMER,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
      });
    const { req: unverifiedReq, contact: unverifiedContact } =
      await createRequirementFixture({
        userId: unverifiedUser.id,
        withClaimToken: false,
        interestStatus: InterestStatus.INTERESTED,
      });
    await seedGrantedConsentFixture(unverifiedReq, unverifiedContact);
    await assert.rejects(
      () =>
        tryDispatchWhatsAppWelcomeIfConsented({
          requirementId: unverifiedReq.id,
          auth: unverifiedAuth,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "UNVERIFIED_CUSTOMER_ACCOUNT"
    );

    // 6. Verified CUSTOMER B with User A's valid claimToken on User A's linked requirement -> 403
    //    AND Anonymous caller with User A's valid claimToken on User A's linked requirement -> 403
    const { user: verifiedUserA, auth: verifiedAuthA } = await createUserFixture({
      role: RoleName.CUSTOMER,
      emailVerifiedAt: new Date(),
    });
    const { auth: verifiedAuthB } = await createUserFixture({
      role: RoleName.CUSTOMER,
      phoneVerifiedAt: new Date(),
    });
    const {
      req: userALinkedReq,
      rawClaimToken: userALinkedToken,
      contact: userAContact,
    } = await createRequirementFixture({
      userId: verifiedUserA.id,
      withClaimToken: true,
      interestStatus: InterestStatus.INTERESTED,
    });
    await seedGrantedConsentFixture(userALinkedReq, userAContact);

    await assert.rejects(
      () =>
        tryDispatchWhatsAppWelcomeIfConsented({
          requirementId: userALinkedReq.id,
          auth: verifiedAuthB,
          explicitClaimToken: userALinkedToken!,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "INVALID_REQUIREMENT_CLAIM"
    );

    await assert.rejects(
      () =>
        tryDispatchWhatsAppWelcomeIfConsented({
          requirementId: userALinkedReq.id,
          auth: null,
          explicitClaimToken: userALinkedToken!,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "INVALID_REQUIREMENT_CLAIM"
    );

    // 7. Direct tryDispatchWhatsAppWelcomeForRequirement call also rejects unauthorized actor
    //    and returns uniform 403 INVALID_REQUIREMENT_CLAIM for nonexistent vs other-user UUIDs
    const missingUuid = "00000000-0000-4000-8000-000000000088";
    await assert.rejects(
      () =>
        tryDispatchWhatsAppWelcomeForRequirement({
          requirementId: missingUuid,
          auth: verifiedAuthB,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "INVALID_REQUIREMENT_CLAIM"
    );

    const { req: emailMatchedUnlinkedReq } = await createRequirementFixture({
      userId: null,
      email: verifiedUserA.email,
      interestStatus: InterestStatus.INTERESTED,
    });
    await assert.rejects(
      () =>
        tryDispatchWhatsAppWelcomeIfConsented({
          requirementId: emailMatchedUnlinkedReq.id,
          auth: verifiedAuthA,
          db: prisma,
          env,
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof WhatsAppConsentServiceError &&
        err.status === 403 &&
        err.code === "INVALID_REQUIREMENT_CLAIM"
    );

    assert.equal(metaCalls, 0);

    // 8. Verified CUSTOMER A (email-verified) owning linked consented+interested requirement -> dispatches once
    const dispatchedA = await tryDispatchWhatsAppWelcomeIfConsented({
      requirementId: userALinkedReq.id,
      auth: verifiedAuthA,
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });
    assert.equal(dispatchedA?.status, "DISPATCHED");
    assert.equal(metaCalls, 1);

    // Repeat call returns ALREADY_SENT with 0 extra Meta calls
    const repeatA = await tryDispatchWhatsAppWelcomeIfConsented({
      requirementId: userALinkedReq.id,
      auth: verifiedAuthA,
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });
    assert.equal(repeatA?.status, "ALREADY_SENT");
    assert.equal(metaCalls, 1);

    // 9. Phone-verified CUSTOMER B owning linked consented+interested requirement -> dispatches once
    const { user: phoneUserB } = await prisma.user.findUniqueOrThrow({
      where: { id: verifiedAuthB.userId },
      select: { id: true },
    }).then((u) => ({ user: u }));
    const { req: userBLinkedReq, contact: userBContact } =
      await createRequirementFixture({
        userId: phoneUserB.id,
        withClaimToken: false,
        interestStatus: InterestStatus.INTERESTED,
      });
    await seedGrantedConsentFixture(userBLinkedReq, userBContact);

    const dispatchedB = await tryDispatchWhatsAppWelcomeIfConsented({
      requirementId: userBLinkedReq.id,
      auth: verifiedAuthB,
      db: prisma,
      env,
      fetchImpl: mockFetch,
    });
    assert.equal(dispatchedB?.status, "DISPATCHED");
    assert.equal(metaCalls, 2);
  });

  it("enforces PATCH /interest authorization over HTTP for staff roles, unverified customers, cross-user claimTokens, and legitimate owners", async () => {
    const staffRoles: RoleName[] = [
      RoleName.ADMIN,
      RoleName.MANAGER,
      RoleName.CUSTOMER_SUPPORT,
      RoleName.KITCHEN,
      RoleName.DELIVERY,
    ];

    const { req: unlinkedConsentedReq, rawClaimToken, contact: unlinkedContact } =
      await createRequirementFixture({
        fullName: "HTTP Staff Guard Lead",
        interestStatus: InterestStatus.PENDING,
      });
    await seedGrantedConsentFixture(unlinkedConsentedReq, unlinkedContact);

    // 1. All 5 staff roles receive 403 STAFF_INTEREST_FORBIDDEN with valid claimToken AND when owning a linked row
    for (const role of staffRoles) {
      const { user: staffUser } = await createUserFixture({
        role,
        emailVerifiedAt: new Date(),
      });
      const staffCookie = await createSessionCookieHeader(staffUser.id);

      const resWithToken = await fetch(
        `${BASE_URL}/api/customer-requirements/${unlinkedConsentedReq.id}/interest`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: staffCookie,
          },
          body: JSON.stringify({
            interestStatus: "INTERESTED",
            claimToken: rawClaimToken,
          }),
        }
      );
      assert.equal(resWithToken.status, 403);
      const tokenErrBody = (await resWithToken.json()) as {
        error: { code: string };
      };
      assert.equal(tokenErrBody.error.code, "STAFF_INTEREST_FORBIDDEN");

      const { req: staffOwnedReq, contact: staffOwnedContact } =
        await createRequirementFixture({
          userId: staffUser.id,
          withClaimToken: false,
          interestStatus: InterestStatus.PENDING,
        });
      await seedGrantedConsentFixture(staffOwnedReq, staffOwnedContact);

      const resOwned = await fetch(
        `${BASE_URL}/api/customer-requirements/${staffOwnedReq.id}/interest`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: staffCookie,
          },
          body: JSON.stringify({ interestStatus: "INTERESTED" }),
        }
      );
      assert.equal(resOwned.status, 403);
      const ownedErrBody = (await resOwned.json()) as {
        error: { code: string };
      };
      assert.equal(ownedErrBody.error.code, "STAFF_INTEREST_FORBIDDEN");

      const staffOwnedDb = await prisma.customerRequirement.findUniqueOrThrow({
        where: { id: staffOwnedReq.id },
        select: { interestStatus: true },
      });
      assert.equal(staffOwnedDb.interestStatus, InterestStatus.PENDING);
      assert.equal(
        await prisma.whatsAppConversation.count({
          where: { customerRequirementId: staffOwnedReq.id },
        }),
        0
      );
      assert.equal(
        await prisma.whatsAppMessage.count({
          where: { customerRequirementId: staffOwnedReq.id },
        }),
        0
      );
    }

    const unlinkedDbAfterStaff =
      await prisma.customerRequirement.findUniqueOrThrow({
        where: { id: unlinkedConsentedReq.id },
        select: { interestStatus: true },
      });
    assert.equal(unlinkedDbAfterStaff.interestStatus, InterestStatus.PENDING);
    assert.equal(
      await prisma.whatsAppConversation.count({
        where: { customerRequirementId: unlinkedConsentedReq.id },
      }),
      0
    );

    // 2. Mixed-role [CUSTOMER, ADMIN] account receives 403 STAFF_INTEREST_FORBIDDEN
    const { user: mixedUser } = await createUserFixture({
      role: RoleName.CUSTOMER,
      extraRoles: [RoleName.ADMIN],
      emailVerifiedAt: new Date(),
    });
    const mixedCookie = await createSessionCookieHeader(mixedUser.id);
    const mixedRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${unlinkedConsentedReq.id}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: mixedCookie,
        },
        body: JSON.stringify({
          interestStatus: "INTERESTED",
          claimToken: rawClaimToken,
        }),
      }
    );
    assert.equal(mixedRes.status, 403);
    const mixedBody = (await mixedRes.json()) as { error: { code: string } };
    assert.equal(mixedBody.error.code, "STAFF_INTEREST_FORBIDDEN");

    // 3. Unverified CUSTOMER linked to consented lead receives 403 UNVERIFIED_CUSTOMER_ACCOUNT
    const { user: unverifiedUser } = await createUserFixture({
      role: RoleName.CUSTOMER,
      emailVerifiedAt: null,
      phoneVerifiedAt: null,
    });
    const unverifiedCookie = await createSessionCookieHeader(unverifiedUser.id);
    const { req: unverifiedReq, contact: unverifiedContact } =
      await createRequirementFixture({
        userId: unverifiedUser.id,
        withClaimToken: false,
        interestStatus: InterestStatus.PENDING,
      });
    await seedGrantedConsentFixture(unverifiedReq, unverifiedContact);

    const unverifiedRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${unverifiedReq.id}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: unverifiedCookie,
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(unverifiedRes.status, 403);
    const unverifiedErrBody = (await unverifiedRes.json()) as {
      error: { code: string };
    };
    assert.equal(unverifiedErrBody.error.code, "UNVERIFIED_CUSTOMER_ACCOUNT");
    assert.equal(
      (
        await prisma.customerRequirement.findUniqueOrThrow({
          where: { id: unverifiedReq.id },
          select: { interestStatus: true },
        })
      ).interestStatus,
      InterestStatus.PENDING
    );
    assert.equal(
      await prisma.whatsAppConversation.count({
        where: { customerRequirementId: unverifiedReq.id },
      }),
      0
    );

    // 4. Verified CUSTOMER B with User A's claimToken cannot override User A's linked ownership -> 403
    const { user: customerA } = await createUserFixture({
      role: RoleName.CUSTOMER,
      emailVerifiedAt: new Date(),
    });
    const { user: customerB } = await createUserFixture({
      role: RoleName.CUSTOMER,
      phoneVerifiedAt: new Date(),
    });
    const customerACookie = await createSessionCookieHeader(customerA.id);
    const customerBCookie = await createSessionCookieHeader(customerB.id);

    const {
      req: ownedReqA,
      rawClaimToken: ownedTokenA,
      contact: ownedContactA,
    } = await createRequirementFixture({
      userId: customerA.id,
      withClaimToken: true,
      interestStatus: InterestStatus.PENDING,
    });
    await seedGrantedConsentFixture(ownedReqA, ownedContactA);

    const crossOwnerTokenRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${ownedReqA.id}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: customerBCookie,
        },
        body: JSON.stringify({
          interestStatus: "INTERESTED",
          claimToken: ownedTokenA,
        }),
      }
    );
    assert.equal(crossOwnerTokenRes.status, 403);
    const crossErrBody = (await crossOwnerTokenRes.json()) as {
      error: { code: string };
    };
    assert.equal(crossErrBody.error.code, "INVALID_REQUIREMENT_CLAIM");
    assert.equal(
      (
        await prisma.customerRequirement.findUniqueOrThrow({
          where: { id: ownedReqA.id },
          select: { interestStatus: true },
        })
      ).interestStatus,
      InterestStatus.PENDING
    );
    assert.equal(
      await prisma.whatsAppConversation.count({
        where: { customerRequirementId: ownedReqA.id },
      }),
      0
    );

    // 5. Verified CUSTOMER A owning linked consented lead succeeds (200) & preserves idempotency on repeat
    const ownerSuccessRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${ownedReqA.id}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: customerACookie,
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(ownerSuccessRes.status, 200);
    const ownerSuccessBody = (await ownerSuccessRes.json()) as {
      interestStatus: string;
      interestedAt: string | null;
      whatsappDispatch?: { status: string };
    };
    assert.equal(ownerSuccessBody.interestStatus, "INTERESTED");
    assert.ok(ownerSuccessBody.interestedAt);
    assert.equal(ownerSuccessBody.whatsappDispatch?.status, "DISABLED");

    const ownerRepeatRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${ownedReqA.id}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: customerACookie,
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(ownerRepeatRes.status, 200);
    const ownerRepeatBody = (await ownerRepeatRes.json()) as {
      interestStatus: string;
      interestedAt: string | null;
      whatsappDispatch?: { status: string };
    };
    assert.equal(ownerRepeatBody.interestStatus, "INTERESTED");
    assert.equal(ownerRepeatBody.interestedAt, ownerSuccessBody.interestedAt);
    assert.equal(ownerRepeatBody.whatsappDispatch?.status, "DISABLED");
  });
});

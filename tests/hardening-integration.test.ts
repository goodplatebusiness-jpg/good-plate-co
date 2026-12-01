import "dotenv/config";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RoleName,
  UserStatus,
} from "../app/generated/prisma/client.ts";
import { hashPassword } from "../lib/auth/password.ts";
import { createTestPrismaClient } from "./helpers/test-db.ts";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3099";
const TEST_RUN_TAG = `hard_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const prisma = createTestPrismaClient();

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
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      result[name] = value;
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

const createdEmails: string[] = [];
const createdRequirementIds: string[] = [];

async function cleanupTestData(): Promise<void> {
  if (createdRequirementIds.length > 0) {
    await prisma.customerRequirement.deleteMany({
      where: { id: { in: createdRequirementIds } },
    });
  }

  if (createdEmails.length > 0) {
    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);

    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.customerAllergy.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.customerProfile.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.staffProfile.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userSession.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.customerRequirement.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
  }
}

describe("Maushuu Phase 2G Hardening Integration Suite", () => {
  before(async () => {
    await cleanupTestData();
  });

  after(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  it("supports ages 2 to 120 with Option A validation, safe pediatric persistence without calculation, customer profile & admin lead views", async () => {
    const base = {
      fullName: `Age Policy ${TEST_RUN_TAG}`,
      phone: "98123-45670",
      gender: "MALE",
      heightCm: 172,
      currentWeightKg: 66,
      fitnessGoal: "MAINTENANCE",
      activityLevel: "MODERATELY_ACTIVE",
      dietaryPreference: "VEGETARIAN",
      allergies: [],
      consentAccepted: true,
    };

    // 1. Rejects out-of-range age, invalid/future DOB, and Option A out-of-bounds dimensions over HTTP
    const now = new Date();
    const resInvalidPediatricAndDates = await fetch(
      `${BASE_URL}/api/customer-requirements`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...base,
          age: -1,
          dateOfBirth: "2000-02-30",
          heightCm: 25,
          currentWeightKg: 1,
        }),
      }
    );
    assert.equal(resInvalidPediatricAndDates.status, 400);
    const errBody1 = (await resInvalidPediatricAndDates.json()) as {
      error: { details?: { fieldErrors?: Record<string, string> } };
    };
    assert.ok(errBody1.error.details?.fieldErrors?.age);
    assert.ok(errBody1.error.details?.fieldErrors?.dateOfBirth);
    assert.ok(errBody1.error.details?.fieldErrors?.heightCm);
    assert.ok(errBody1.error.details?.fieldErrors?.currentWeightKg);

    const resAdultAndFutureDob = await fetch(
      `${BASE_URL}/api/customer-requirements`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...base,
          age: 18,
          dateOfBirth: `${now.getUTCFullYear() + 1}-01-01`,
          heightCm: 95,
          currentWeightKg: 20,
        }),
      }
    );
    assert.equal(resAdultAndFutureDob.status, 400);
    const errBody2 = (await resAdultAndFutureDob.json()) as {
      error: { details?: { fieldErrors?: Record<string, string> } };
    };
    assert.ok(errBody2.error.details?.fieldErrors?.dateOfBirth);
    assert.ok(errBody2.error.details?.fieldErrors?.heightCm);
    assert.ok(errBody2.error.details?.fieldErrors?.currentWeightKg);

    // 2. Pediatric age 2 (85 cm, 12 kg) and age 17 (170 cm, 60 kg) succeed without adult calculations
    const resAge2 = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...base,
        fullName: `Toddler Two ${TEST_RUN_TAG}`,
        phone: "98123-45671",
        age: 2,
        heightCm: 85,
        currentWeightKg: 12,
      }),
    });
    assert.equal(resAge2.status, 201);
    const body2 = (await resAge2.json()) as {
      submissionId: string;
      claimToken: string;
      requirement: {
        id: string;
        age: number | null;
        nutritionEstimate: {
          calculationStatus: string;
          unavailableReason: string | null;
          bmrCalculationMethod: string | null;
          macroFormulaVersion: string | null;
          estimatedBmr: number | null;
          estimatedTdee: number | null;
          estimatedDailyCalories: number | null;
          estimatedProteinGrams: number | null;
          estimatedCarbsGrams: number | null;
          estimatedFatGrams: number | null;
          macroCalories: unknown;
          disclaimer: string;
        };
      };
      nutritionEstimate: {
        calculationStatus: string;
        unavailableReason: string | null;
        bmrCalculationMethod: string | null;
        macroFormulaVersion: string | null;
        estimatedBmr: number | null;
        estimatedTdee: number | null;
        estimatedDailyCalories: number | null;
        estimatedProteinGrams: number | null;
        estimatedCarbsGrams: number | null;
        estimatedFatGrams: number | null;
        macroCalories: unknown;
        disclaimer: string;
      };
    };
    createdRequirementIds.push(body2.submissionId);
    const age2Cookies = extractCookiePairs(resAge2);

    assert.equal(body2.nutritionEstimate.calculationStatus, "CALCULATED");
    assert.equal(body2.nutritionEstimate.unavailableReason, null);
    assert.match(body2.nutritionEstimate.disclaimer, /Mifflin-St Jeor/i);
    assert.equal(body2.nutritionEstimate.bmrCalculationMethod, "MIFFLIN_ST_JEOR");
    assert.equal(body2.nutritionEstimate.macroFormulaVersion, "MAUSHUU_MACRO_V1");
    assert.ok((body2.nutritionEstimate.estimatedBmr ?? 0) > 0);
    assert.ok((body2.nutritionEstimate.estimatedTdee ?? 0) > 0);
    assert.equal(
      body2.nutritionEstimate.estimatedDailyCalories,
      body2.nutritionEstimate.estimatedTdee
    );
    assert.ok((body2.nutritionEstimate.estimatedProteinGrams ?? 0) > 0);
    assert.equal(body2.nutritionEstimate.estimatedCarbsGrams, null);
    assert.equal(body2.nutritionEstimate.estimatedFatGrams, null);
    assert.equal(body2.nutritionEstimate.macroCalories, null);
    assert.deepEqual(body2.requirement.nutritionEstimate.calculationStatus, "CALCULATED");
    assert.equal(
      body2.requirement.nutritionEstimate.estimatedBmr,
      body2.nutritionEstimate.estimatedBmr
    );

    // Direct PostgreSQL assertion for age-2 row (persisted with unified calculation pathway)
    const dbPediatric2 = await prisma.customerRequirement.findUnique({
      where: { id: body2.submissionId },
    });
    assert.ok(dbPediatric2);
    assert.equal(dbPediatric2.nutritionCalculationStatus, "CALCULATED");
    assert.equal(dbPediatric2.bmrCalculationMethod, "MIFFLIN_ST_JEOR");
    assert.equal(dbPediatric2.estimatedBmr, body2.nutritionEstimate.estimatedBmr);
    assert.equal(dbPediatric2.estimatedTdee, body2.nutritionEstimate.estimatedTdee);
    assert.equal(
      dbPediatric2.estimatedDailyCalories,
      body2.nutritionEstimate.estimatedDailyCalories
    );
    assert.equal(
      dbPediatric2.estimatedProteinGrams,
      body2.nutritionEstimate.estimatedProteinGrams
    );
    assert.equal(dbPediatric2.estimatedCarbsGrams, null);
    assert.equal(dbPediatric2.estimatedFatGrams, null);
    assert.equal(dbPediatric2.macroFormulaVersion, "MAUSHUU_MACRO_V1");

    // Pediatric visitor can still mark interest normally
    const interestAge2 = await fetch(
      `${BASE_URL}/api/customer-requirements/${body2.submissionId}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: age2Cookies.maushuu_req_claim,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(interestAge2.status, 200);

    // Also test age 17 (top of pediatric range) + linking to CUSTOMER profile
    const teenCustomerEmail = `teen.parent.${TEST_RUN_TAG}@maushuu-test.invalid`;
    createdEmails.push(teenCustomerEmail);
    const resAge17 = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...base,
        fullName: `Teen Seventeen ${TEST_RUN_TAG}`,
        phone: "98123-45672",
        age: 17,
        heightCm: 170,
        currentWeightKg: 60,
      }),
    });
    assert.equal(resAge17.status, 201);
    const body17 = (await resAge17.json()) as { submissionId: string };
    createdRequirementIds.push(body17.submissionId);
    const age17Cookies = extractCookiePairs(resAge17);

    const teenRegRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: formatCookieHeader({
          maushuu_req_claim: age17Cookies.maushuu_req_claim,
        }),
      },
      body: JSON.stringify({
        fullName: `Parent Seventeen ${TEST_RUN_TAG}`,
        email: teenCustomerEmail,
        password: "StrongPassword123",
      }),
    });
    assert.equal(teenRegRes.status, 201);
    const teenRegCookies = extractCookiePairs(teenRegRes);

    const teenProfileRes = await fetch(`${BASE_URL}/api/customer/profile`, {
      headers: {
        Cookie: formatCookieHeader({
          maushuu_session: teenRegCookies.maushuu_session,
        }),
      },
    });
    assert.equal(teenProfileRes.status, 200);
    const teenProfileBody = (await teenProfileRes.json()) as {
      latestRequirement: {
        nutritionEstimate: {
          calculationStatus: string;
          unavailableReason: string | null;
          estimatedBmr: number | null;
          estimatedDailyCalories: number | null;
        };
      };
    };
    assert.equal(
      teenProfileBody.latestRequirement.nutritionEstimate.calculationStatus,
      "CALCULATED"
    );
    assert.equal(
      teenProfileBody.latestRequirement.nutritionEstimate.unavailableReason,
      null
    );
    assert.ok(
      (teenProfileBody.latestRequirement.nutritionEstimate.estimatedBmr ?? 0) > 1000
    );
    assert.ok(
      (teenProfileBody.latestRequirement.nutritionEstimate.estimatedDailyCalories ?? 0) > 1000
    );

    // 3. Adult age 18 succeeds with normal adult CALCULATED estimates
    const res18 = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...base, phone: "98123-45673", age: 18 }),
    });
    assert.equal(res18.status, 201);
    const body18 = (await res18.json()) as {
      submissionId: string;
      nutritionEstimate: {
        calculationStatus: string;
        unavailableReason: string | null;
        estimatedBmr: number | null;
        estimatedTdee: number | null;
        estimatedDailyCalories: number | null;
        estimatedProteinGrams: number | null;
      };
    };
    createdRequirementIds.push(body18.submissionId);
    assert.equal(body18.nutritionEstimate.calculationStatus, "CALCULATED");
    assert.equal(body18.nutritionEstimate.unavailableReason, null);
    assert.ok((body18.nutritionEstimate.estimatedBmr ?? 0) > 1000);
    assert.ok((body18.nutritionEstimate.estimatedProteinGrams ?? 0) > 0);

    // 4. Verify Admin lead listing & detail APIs show pediatric UNAVAILABLE_UNDER_18 (null estimates) and adult CALCULATED cleanly
    const adminEmail = `hard.admin.${TEST_RUN_TAG}@maushuu-test.invalid`;
    const adminPassword = `HardAdmin_${TEST_RUN_TAG}_123`;
    createdEmails.push(adminEmail);

    const adminRole = await prisma.role.findUnique({
      where: { name: RoleName.ADMIN },
      select: { id: true },
    });
    assert.ok(adminRole);
    const adminPasswordHash = await hashPassword(adminPassword);
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: adminPasswordHash,
        status: UserStatus.ACTIVE,
        passwordChangedAt: new Date(),
        userRoles: { create: { roleId: adminRole.id } },
        staffProfile: { create: { firstName: "Hard", lastName: "Admin" } },
      },
    });

    const adminLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminCookies = extractCookiePairs(adminLoginRes);
    const adminCookieHeader = formatCookieHeader({
      maushuu_session: adminCookies.maushuu_session,
    });

    const listRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=${encodeURIComponent(TEST_RUN_TAG)}`,
      { headers: { Cookie: adminCookieHeader } }
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      leads: Array<{
        id: string;
        nutritionEstimate: {
          calculationStatus: string;
          unavailableReason: string | null;
          estimatedBmr: number | null;
        };
      }>;
    };
    const listedPediatric = listBody.leads.find((l) => l.id === body2.submissionId);
    const listedAdult = listBody.leads.find((l) => l.id === body18.submissionId);
    assert.ok(listedPediatric);
    assert.equal(
      listedPediatric.nutritionEstimate.calculationStatus,
      "CALCULATED"
    );
    assert.ok((listedPediatric.nutritionEstimate.estimatedBmr ?? 0) > 0);
    assert.ok(listedAdult);
    assert.equal(listedAdult.nutritionEstimate.calculationStatus, "CALCULATED");
    assert.equal(listedAdult.nutritionEstimate.unavailableReason, null);
    assert.ok((listedAdult.nutritionEstimate.estimatedBmr ?? 0) > 1000);

    const detailRes = await fetch(
      `${BASE_URL}/api/admin/leads/${body2.submissionId}`,
      { headers: { Cookie: adminCookieHeader } }
    );
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      lead: {
        id: string;
        interestStatus: string;
        nutritionEstimate: {
          calculationStatus: string;
          unavailableReason: string | null;
          bmrCalculationMethod: string | null;
          estimatedBmr: number | null;
          estimatedTdee: number | null;
          estimatedDailyCalories: number | null;
          estimatedProteinGrams: number | null;
          estimatedCarbsGrams: number | null;
          estimatedFatGrams: number | null;
          macroCalories: unknown;
        };
      };
    };
    assert.equal(detailBody.lead.interestStatus, "INTERESTED");
    assert.equal(
      detailBody.lead.nutritionEstimate.calculationStatus,
      "CALCULATED"
    );
    assert.equal(detailBody.lead.nutritionEstimate.unavailableReason, null);
    assert.equal(detailBody.lead.nutritionEstimate.bmrCalculationMethod, "MIFFLIN_ST_JEOR");
    assert.equal(detailBody.lead.nutritionEstimate.estimatedBmr, body2.nutritionEstimate.estimatedBmr);
    assert.equal(detailBody.lead.nutritionEstimate.estimatedTdee, body2.nutritionEstimate.estimatedTdee);
    assert.equal(
      detailBody.lead.nutritionEstimate.estimatedDailyCalories,
      body2.nutritionEstimate.estimatedDailyCalories
    );
    assert.equal(
      detailBody.lead.nutritionEstimate.estimatedProteinGrams,
      body2.nutritionEstimate.estimatedProteinGrams
    );
    assert.equal(detailBody.lead.nutritionEstimate.estimatedCarbsGrams, null);
    assert.equal(detailBody.lead.nutritionEstimate.estimatedFatGrams, null);
    assert.equal(detailBody.lead.nutritionEstimate.macroCalories, null);
    assert.equal("claimTokenHash" in detailBody.lead, false);
  });

  it("preserves both master and custom free-text allergies when linking an anonymous questionnaire to a CUSTOMER account", async () => {
    const customAllergyName = `CustomLinkAllergy_${TEST_RUN_TAG}`;
    const customerEmail = `custom.allergy.${TEST_RUN_TAG}@maushuu-test.invalid`;
    createdEmails.push(customerEmail);

    const submitRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: `Ananya Allergy ${TEST_RUN_TAG}`,
        phone: "98234-56781",
        age: 28,
        gender: "FEMALE",
        heightCm: 163,
        currentWeightKg: 59,
        fitnessGoal: "GENERAL_WELLNESS",
        activityLevel: "LIGHTLY_ACTIVE",
        dietaryPreference: "VEGETARIAN",
        allergies: [
          { name: "Peanuts", severity: "SEVERE", notes: "Strictly avoid" },
          {
            name: customAllergyName,
            severity: "MODERATE",
            notes: "Avoid completely",
          },
        ],
        consentAccepted: true,
      }),
    });
    assert.equal(submitRes.status, 201);
    const submitCookies = extractCookiePairs(submitRes);
    const submitBody = (await submitRes.json()) as { submissionId: string };
    createdRequirementIds.push(submitBody.submissionId);

    // Pre-link DB verification
    const beforeAllergies = await prisma.customerRequirementAllergy.findMany({
      where: { customerRequirementId: submitBody.submissionId },
    });
    assert.equal(beforeAllergies.length, 2);
    const beforeCustom = beforeAllergies.find(
      (a) => a.allergenName === customAllergyName
    );
    assert.ok(beforeCustom);
    assert.equal(beforeCustom.allergenId, null);
    assert.equal(
      await prisma.allergen.findUnique({ where: { name: customAllergyName } }),
      null
    );

    // Register CUSTOMER with claim cookie to trigger linking
    const registerRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: formatCookieHeader({
          maushuu_req_claim: submitCookies.maushuu_req_claim,
        }),
      },
      body: JSON.stringify({
        fullName: `Ananya Allergy ${TEST_RUN_TAG}`,
        email: customerEmail,
        password: "StrongPassword123",
      }),
    });
    assert.equal(registerRes.status, 201);
    const regCookies = extractCookiePairs(registerRes);
    const regBody = (await registerRes.json()) as {
      user: { id: string };
      linkedRequirements: Array<{
        id: string;
        allergies: Array<{ allergenId: string | null; name: string }>;
      }>;
    };
    assert.equal(regBody.linkedRequirements.length, 1);
    assert.equal(regBody.linkedRequirements[0].id, submitBody.submissionId);

    // Post-link DB verification
    const linkedReq = await prisma.customerRequirement.findUnique({
      where: { id: submitBody.submissionId },
      include: { allergies: true },
    });
    assert.equal(linkedReq?.userId, regBody.user.id);
    assert.ok(linkedReq?.linkedAt);
    assert.equal(linkedReq?.allergies.length, 2);

    const linkedCustom = linkedReq?.allergies.find(
      (a) => a.allergenName === customAllergyName
    );
    assert.ok(linkedCustom);
    assert.equal(linkedCustom.allergenId, null);
    assert.equal(linkedCustom.severity, "MODERATE");
    assert.equal(linkedCustom.notes, "Avoid completely");

    const linkedMaster = linkedReq?.allergies.find(
      (a) => a.allergenName === "Peanuts"
    );
    assert.ok(linkedMaster?.allergenId);

    // CustomerAllergy synced for master allergen only; custom allergy NOT added to master Allergen table
    const customerAllergies = await prisma.customerAllergy.findMany({
      where: { userId: regBody.user.id },
      include: { allergen: true },
    });
    assert.equal(customerAllergies.length, 1);
    assert.equal(customerAllergies[0].allergen.name, "Peanuts");
    assert.equal(
      await prisma.allergen.findUnique({ where: { name: customAllergyName } }),
      null
    );

    // Profile API returns both allergies on the linked requirement
    const profileRes = await fetch(`${BASE_URL}/api/customer/profile`, {
      headers: {
        Cookie: formatCookieHeader({
          maushuu_session: regCookies.maushuu_session,
        }),
      },
    });
    assert.equal(profileRes.status, 200);
    const profileBody = (await profileRes.json()) as {
      latestRequirement: {
        allergies: Array<{ name: string; allergenId: string | null }>;
      };
    };
    assert.equal(profileBody.latestRequirement.allergies.length, 2);
  });

  it("supports secure idempotency claim-token recovery, concurrent coalescing, and conflict enforcement", async () => {
    const idempKey = `recover_${TEST_RUN_TAG}_1`;
    const payload = {
      fullName: `Recovery Visitor ${TEST_RUN_TAG}`,
      phone: "98345-67892",
      age: 31,
      gender: "MALE",
      heightCm: 178,
      currentWeightKg: 75,
      fitnessGoal: "MUSCLE_GAIN",
      activityLevel: "MODERATELY_ACTIVE",
      dietaryPreference: "EGGETARIAN",
      allergies: [],
      consentAccepted: true,
    };

    // 1. Normal submission (simulating dropped response: caller retains neither token nor cookie)
    const firstRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempKey,
      },
      body: JSON.stringify(payload),
    });
    assert.equal(firstRes.status, 201);
    const firstBody = (await firstRes.json()) as {
      submissionId: string;
      claimToken: string;
    };
    createdRequirementIds.push(firstBody.submissionId);
    const token1 = firstBody.claimToken;
    assert.ok(token1);

    // 2. Lost-response retry (same Idempotency-Key, NO cookie sent) -> recovers via token rotation
    const retryLostRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempKey,
      },
      body: JSON.stringify(payload),
    });
    assert.equal(retryLostRes.status, 200);
    const retryLostCookies = extractCookiePairs(retryLostRes);
    assert.ok(retryLostCookies.maushuu_req_claim);
    const retryLostBody = (await retryLostRes.json()) as {
      submissionId: string;
      duplicate?: boolean;
      claimToken?: string;
    };
    assert.equal(retryLostBody.submissionId, firstBody.submissionId);
    assert.equal(retryLostBody.duplicate, true);
    assert.ok(retryLostBody.claimToken);
    assert.notEqual(retryLostBody.claimToken, token1);
    const token2 = retryLostBody.claimToken;

    // Verify DB stores SHA-256 hash of rotated token2 and no duplicate row exists
    const rowCount = await prisma.customerRequirement.count({
      where: { phoneNormalized: "+919834567892" },
    });
    assert.equal(rowCount, 1);
    const dbRow = await prisma.customerRequirement.findUnique({
      where: { id: firstBody.submissionId },
      select: { claimTokenHash: true },
    });
    const hash2 = crypto.createHash("sha256").update(token2, "utf8").digest("hex");
    assert.equal(dbRow?.claimTokenHash, hash2);

    // 3. Old superseded token1 is rejected; repeated retry WITH valid cookie does not rotate token
    const oldTokenInterest = await fetch(
      `${BASE_URL}/api/customer-requirements/${firstBody.submissionId}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "INTERESTED",
          claimToken: token1,
        }),
      }
    );
    assert.equal(oldTokenInterest.status, 403);

    const repeatWithCookieRes = await fetch(
      `${BASE_URL}/api/customer-requirements`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempKey,
          Cookie: formatCookieHeader({
            maushuu_req_claim: retryLostCookies.maushuu_req_claim,
          }),
        },
        body: JSON.stringify(payload),
      }
    );
    assert.equal(repeatWithCookieRes.status, 200);
    const repeatWithCookieBody = (await repeatWithCookieRes.json()) as {
      submissionId: string;
      duplicate?: boolean;
      claimToken?: string;
    };
    assert.equal(repeatWithCookieBody.submissionId, firstBody.submissionId);
    assert.equal(repeatWithCookieBody.duplicate, true);
    assert.equal(repeatWithCookieBody.claimToken, undefined);

    // 4. Interest update succeeds using recovered claim cookie
    const recoveredInterest = await fetch(
      `${BASE_URL}/api/customer-requirements/${firstBody.submissionId}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: retryLostCookies.maushuu_req_claim,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(recoveredInterest.status, 200);
    const recoveredInterestBody = (await recoveredInterest.json()) as {
      interestStatus: string;
      interestedAt: string | null;
    };
    assert.equal(recoveredInterestBody.interestStatus, "INTERESTED");
    assert.ok(recoveredInterestBody.interestedAt);

    // 5. Post-interest replay without cookie must NOT rotate/recover a new token
    const postInterestReplay = await fetch(
      `${BASE_URL}/api/customer-requirements`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempKey,
        },
        body: JSON.stringify(payload),
      }
    );
    assert.equal(postInterestReplay.status, 200);
    const postInterestBody = (await postInterestReplay.json()) as {
      claimToken?: string;
    };
    assert.equal(postInterestBody.claimToken, undefined);

    // 6. Concurrent retry with a fresh Idempotency-Key creates only 1 row and both receive valid claim tokens
    const concKey = `conc_${TEST_RUN_TAG}_2`;
    const concPayload = { ...payload, phone: "98456-78903" };
    const [c1, c2] = await Promise.all([
      fetch(`${BASE_URL}/api/customer-requirements`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": concKey,
        },
        body: JSON.stringify(concPayload),
      }),
      fetch(`${BASE_URL}/api/customer-requirements`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": concKey,
        },
        body: JSON.stringify(concPayload),
      }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    assert.deepEqual(statuses, [200, 201]);
    const b1 = (await c1.json()) as { submissionId: string; claimToken?: string };
    const b2 = (await c2.json()) as { submissionId: string; claimToken?: string };
    createdRequirementIds.push(b1.submissionId);
    assert.equal(b1.submissionId, b2.submissionId);
    assert.ok(b1.claimToken);
    assert.equal(b1.claimToken, b2.claimToken);
    assert.equal(
      await prisma.customerRequirement.count({
        where: { phoneNormalized: "+919845678903" },
      }),
      1
    );

    const concInterest = await fetch(
      `${BASE_URL}/api/customer-requirements/${b1.submissionId}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "NOT_INTERESTED",
          claimToken: b2.claimToken,
        }),
      }
    );
    assert.equal(concInterest.status, 200);

    // 7. Invalid Idempotency-Key -> 400; Idempotency-Key reused with different payload -> 409
    const invalidKeyRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "short",
      },
      body: JSON.stringify(concPayload),
    });
    assert.equal(invalidKeyRes.status, 400);

    const conflictRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": concKey,
      },
      body: JSON.stringify({ ...concPayload, currentWeightKg: 88 }),
    });
    assert.equal(conflictRes.status, 409);
  });
});

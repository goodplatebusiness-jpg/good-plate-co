import "dotenv/config";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DietaryPreference,
  InterestStatus,
  MealCategoryType,
} from "../app/generated/prisma/client.ts";
import { createTestPrismaClient } from "./helpers/test-db.ts";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3099";
const TEST_RUN_TAG = `test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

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
const createdTempMealIds: string[] = [];

async function cleanupTestData(): Promise<void> {
  if (createdTempMealIds.length > 0) {
    await prisma.meal.deleteMany({
      where: { id: { in: createdTempMealIds } },
    });
  }

  if (createdEmails.length > 0) {
    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);

    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { actorId: { in: userIds } },
      });
      await prisma.customerAllergy.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.customerProfile.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userSession.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userRole.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.customerRequirement.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
  }

  if (createdRequirementIds.length > 0) {
    await prisma.customerRequirement.deleteMany({
      where: { id: { in: createdRequirementIds } },
    });
  }
}

describe("Maushuu Backend API Integration Suite", () => {
  before(async () => {
    await cleanupTestData();
  });

  after(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  it("completes anonymous requirement submission, validation rejection, vegetarian catalog browsing, registration, linking, login lockout, and profile retrieval", async () => {
    const primaryEmail = `priya.${TEST_RUN_TAG}@maushuu-test.invalid`;
    const secondaryEmail = `rohan.${TEST_RUN_TAG}@maushuu-test.invalid`;
    createdEmails.push(primaryEmail, secondaryEmail);

    // 1. Invalid requirement rejection (missing fields + forbidden targetWeight + missing consentAccepted)
    const invalidRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Invalid User",
        email: "bad-email",
        phone: "123",
        heightCm: 170,
        currentWeightKg: 70,
        targetWeight: 62,
        dietaryPreference: "INVALID_DIET",
        fitnessGoal: "FAT_LOSS",
        activityLevel: "SEDENTARY",
      }),
    });
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.headers.get("cache-control"), "no-store");
    const invalidBody = (await invalidRes.json()) as {
      error: { code: string; details?: { fieldErrors?: Record<string, string> } };
    };
    assert.equal(invalidBody.error.code, "VALIDATION_ERROR");
    assert.ok(invalidBody.error.details?.fieldErrors?.targetWeight);
    assert.ok(invalidBody.error.details?.fieldErrors?.dietaryPreference);
    assert.ok(invalidBody.error.details?.fieldErrors?.email);
    assert.ok(invalidBody.error.details?.fieldErrors?.gender);
    assert.ok(invalidBody.error.details?.fieldErrors?.consentAccepted);

    // 2. Anonymous customer requirement submission
    const reqPayload = {
      fullName: "Priya Deshmukh",
      email: primaryEmail,
      phone: "+91 9820112233",
      dateOfBirth: "1996-05-14",
      gender: "FEMALE",
      heightCm: 164,
      currentWeightKg: 62,
      fitnessGoal: "FAT_LOSS",
      activityLevel: "MODERATELY_ACTIVE",
      dietaryPreference: "VEGETARIAN",
      workoutFrequency: "DAYS_3_4",
      workoutType: "YOGA_PILATES",
      allergies: [
        { name: "Peanuts", severity: "SEVERE", notes: "Strictly no peanuts" },
        { name: "Soy", severity: "MILD" },
      ],
      additionalNotes: "Prefer lighter dinner portions on weekdays.",
      consentAccepted: true,
    };

    const submitRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reqPayload),
    });
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.headers.get("cache-control"), "no-store");
    const submitCookies = extractCookiePairs(submitRes);
    assert.ok(submitCookies.maushuu_req_claim);

    const submitData = (await submitRes.json()) as {
      submissionId: string;
      requirement: {
        id: string;
        userId: string | null;
        fullName: string;
        email: string | null;
        phoneNormalized: string | null;
        dietaryPreference: string | null;
        interestStatus: string;
        consentAcceptedAt: string | null;
        additionalNotes: string | null;
        allergies: Array<{ name: string; severity: string | null; notes: string | null }>;
        nutritionEstimate: {
          macroFormulaVersion: string | null;
          estimatedBmr: number;
          estimatedTdee: number;
          estimatedDailyCalories: number;
          estimatedProteinGrams: number | null;
          estimatedCarbsGrams: number | null;
          estimatedFatGrams: number | null;
          isMedicalPrescription: boolean;
          disclaimer: string;
        };
      };
      nutritionEstimate: {
        macroFormulaVersion: string;
        estimatedBmr: number;
        estimatedTdee: number;
        estimatedDailyCalories: number;
        estimatedProteinGrams: number;
        estimatedCarbsGrams: number | null;
        estimatedFatGrams: number | null;
        dailyCalorieTargetMin: number;
        dailyCalorieTargetMax: number;
        dailyCalorieTargetDisplay: string;
        proteinTargetMinGrams: number;
        proteinTargetMaxGrams: number;
        proteinTargetDisplay: string;
        isMedicalPrescription: boolean;
        disclaimer: string;
      };
      claimToken: string;
      nextStep: string;
    };

    createdRequirementIds.push(submitData.requirement.id);
    assert.equal(submitData.submissionId, submitData.requirement.id);
    assert.equal(submitData.requirement.userId, null);
    assert.equal(submitData.requirement.phoneNormalized, "+919820112233");
    assert.equal(submitData.requirement.dietaryPreference, "VEGETARIAN");
    assert.equal(submitData.requirement.interestStatus, "PENDING");
    assert.ok(submitData.requirement.consentAcceptedAt);
    assert.equal(
      submitData.requirement.additionalNotes,
      "Prefer lighter dinner portions on weekdays."
    );
    assert.equal(submitData.requirement.allergies.length, 2);
    assert.equal(submitData.nutritionEstimate.macroFormulaVersion, "MAUSHUU_MACRO_V1");
    assert.ok(submitData.nutritionEstimate.estimatedProteinGrams > 0);
    assert.equal(submitData.nutritionEstimate.estimatedCarbsGrams, null);
    assert.equal(submitData.nutritionEstimate.estimatedFatGrams, null);
    assert.ok(submitData.nutritionEstimate.dailyCalorieTargetMin > 0);
    assert.ok(submitData.nutritionEstimate.dailyCalorieTargetMax > 0);
    assert.ok(submitData.nutritionEstimate.dailyCalorieTargetDisplay.length > 0);
    assert.ok(submitData.nutritionEstimate.proteinTargetMinGrams > 0);
    assert.ok(submitData.nutritionEstimate.proteinTargetMaxGrams > 0);
    assert.ok(submitData.nutritionEstimate.proteinTargetDisplay.length > 0);
    assert.equal(submitData.nutritionEstimate.isMedicalPrescription, false);
    assert.match(submitData.nutritionEstimate.disclaimer, /not medical advice/i);
    assert.ok(submitData.nutritionEstimate.estimatedBmr > 1000);
    assert.ok(
      submitData.nutritionEstimate.estimatedTdee >
      submitData.nutritionEstimate.estimatedBmr
    );
    assert.equal(submitData.nextStep, "REVIEW_NUTRITION_AND_INTEREST");

    // 3. Visitor explores plans and 30-day vegetarian menu without registering
    const plansRes = await fetch(`${BASE_URL}/api/plans`);
    assert.equal(plansRes.status, 200);
    const plansBody = (await plansRes.json()) as {
      availableCategories: string[];
      plans: Array<{ id: string; name: string; category: string; durationDays: number }>;
    };
    assert.deepEqual(plansBody.availableCategories, ["VEGETARIAN"]);
    assert.equal(plansBody.plans.length, 3);
    assert.ok(plansBody.plans.every((p) => p.category === "VEGETARIAN"));

    const nonVegPlanRes = await fetch(
      `${BASE_URL}/api/plans?category=NON_VEGETARIAN`
    );
    assert.equal(nonVegPlanRes.status, 400);

    // Insert a temporary NON_VEGETARIAN meal directly in DB and confirm GET /api/meals never exposes it
    const tempNonVeg = await prisma.meal.create({
      data: {
        name: `Temp NonVeg Test Meal ${TEST_RUN_TAG}`,
        category: MealCategoryType.NON_VEGETARIAN,
        isActive: true,
      },
      select: { id: true, name: true },
    });
    createdTempMealIds.push(tempNonVeg.id);

    const mealsRes = await fetch(`${BASE_URL}/api/meals`);
    assert.equal(mealsRes.status, 200);
    const mealsBody = (await mealsRes.json()) as {
      availableCategories: string[];
      total: number;
      meals: Array<{ name: string; category: string }>;
    };
    assert.deepEqual(mealsBody.availableCategories, ["VEGETARIAN"]);
    assert.equal(mealsBody.total, 120);
    assert.ok(mealsBody.meals.every((m) => m.category === "VEGETARIAN"));
    assert.ok(!mealsBody.meals.some((m) => m.name === tempNonVeg.name));

    const nonVegMealRes = await fetch(
      `${BASE_URL}/api/meals?category=NON_VEGETARIAN`
    );
    assert.equal(nonVegMealRes.status, 400);

    // Remove temporary non-veg meal immediately
    await prisma.meal.delete({ where: { id: tempNonVeg.id } });
    createdTempMealIds.length = 0;

    // 4. Unauthenticated profile retrieval must return 401
    const unauthProfileRes = await fetch(`${BASE_URL}/api/customer/profile`);
    assert.equal(unauthProfileRes.status, 401);

    // 5. Customer registers with the requirement claim cookie (links anonymous requirement automatically)
    const registerRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: formatCookieHeader({
          maushuu_req_claim: submitCookies.maushuu_req_claim,
        }),
      },
      body: JSON.stringify({
        fullName: "Priya Deshmukh",
        email: primaryEmail,
        password: "StrongPassword123",
      }),
    });
    assert.equal(registerRes.status, 201);
    const regCookies = extractCookiePairs(registerRes);
    assert.ok(regCookies.maushuu_session);

    const regData = (await registerRes.json()) as {
      user: {
        id: string;
        email: string;
        phone: string | null;
        passwordHash?: string;
      };
      profile: { firstName: string; lastName: string; dateOfBirth: string | null };
      roles: string[];
      linkedRequirements: Array<{ id: string; userId: string | null; additionalNotes: string | null }>;
    };

    assert.equal(regData.user.email, primaryEmail);
    assert.equal(regData.user.phone, "+91 9820112233");
    assert.equal("passwordHash" in regData.user, false);
    assert.equal(regData.profile.firstName, "Priya");
    assert.equal(regData.profile.lastName, "Deshmukh");
    assert.equal(regData.profile.dateOfBirth, "1996-05-14");
    assert.deepEqual(regData.roles, ["CUSTOMER"]);
    assert.equal(regData.linkedRequirements.length, 1);
    assert.equal(regData.linkedRequirements[0].id, submitData.requirement.id);
    assert.equal(regData.linkedRequirements[0].userId, regData.user.id);
    assert.equal(
      regData.linkedRequirements[0].additionalNotes,
      "Prefer lighter dinner portions on weekdays."
    );

    // Duplicate registration rejected with 409
    const dupRegRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Priya Deshmukh",
        email: primaryEmail,
        password: "StrongPassword123",
      }),
    });
    assert.equal(dupRegRes.status, 409);

    // 6. Retrieve customer profile with session cookie
    const profileRes = await fetch(`${BASE_URL}/api/customer/profile`, {
      headers: {
        Cookie: formatCookieHeader({
          maushuu_session: regCookies.maushuu_session,
        }),
      },
    });
    assert.equal(profileRes.status, 200);
    const profileData = (await profileRes.json()) as {
      user: { id: string; email: string; passwordHash?: string };
      profile: { firstName: string; lastName: string };
      roles: string[];
      allergies: Array<{ name: string; severity: string | null }>;
      requirements: Array<{
        id: string;
        additionalNotes: string | null;
        nutritionEstimate: { estimatedBmr: number; estimatedTdee: number };
      }>;
      latestRequirement: { id: string } | null;
    };

    assert.equal(profileData.user.id, regData.user.id);
    assert.equal("passwordHash" in profileData.user, false);
    assert.deepEqual(profileData.roles, ["CUSTOMER"]);
    assert.equal(profileData.allergies.length, 2);
    assert.equal(profileData.requirements.length, 1);
    assert.equal(
      profileData.requirements[0].additionalNotes,
      "Prefer lighter dinner portions on weekdays."
    );
    assert.equal(
      profileData.latestRequirement?.id,
      submitData.requirement.id
    );

    // 7. Logout revokes session
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: {
        Cookie: formatCookieHeader({
          maushuu_session: regCookies.maushuu_session,
        }),
      },
    });
    assert.equal(logoutRes.status, 200);

    const postLogoutProfile = await fetch(`${BASE_URL}/api/customer/profile`, {
      headers: {
        Cookie: formatCookieHeader({
          maushuu_session: regCookies.maushuu_session,
        }),
      },
    });
    assert.equal(postLogoutProfile.status, 401);

    // 8. Valid login succeeds
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: primaryEmail,
        password: "StrongPassword123",
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginCookies = extractCookiePairs(loginRes);
    assert.ok(loginCookies.maushuu_session);

    // 9. Explicit linking flow after login + cross-user protection + lockout check
    // Register second user
    const reg2Res = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Rohan Kulkarni",
        email: secondaryEmail,
        password: "AnotherPassword123",
      }),
    });
    assert.equal(reg2Res.status, 201);
    const reg2Cookies = extractCookiePairs(reg2Res);
    assert.ok(reg2Cookies.maushuu_session);

    // Submit a second anonymous requirement with different email
    const anon2Res = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Rohan Guest",
        email: `guest.${TEST_RUN_TAG}@maushuu-test.invalid`,
        phone: "+91 9811112233",
        age: 32,
        gender: "MALE",
        heightCm: 180,
        currentWeightKg: 82,
        fitnessGoal: "MUSCLE_GAIN",
        activityLevel: "VERY_ACTIVE",
        dietaryPreference: "NON_VEGETARIAN",
        workoutFrequency: "DAYS_5_6",
        workoutType: "STRENGTH_TRAINING",
        allergies: [],
        additionalNotes: "Need high protein lunch.",
        consentAccepted: true,
      }),
    });
    assert.equal(anon2Res.status, 201);
    const anon2Data = (await anon2Res.json()) as {
      requirement: { id: string };
      claimToken: string;
    };
    createdRequirementIds.push(anon2Data.requirement.id);

    // Unverified secondary user is rejected from /api/customer-requirements/link even with valid claimToken
    const unverifiedLinkRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_session: reg2Cookies.maushuu_session,
          }),
        },
        body: JSON.stringify({
          requirementId: anon2Data.requirement.id,
          claimToken: anon2Data.claimToken,
        }),
      }
    );
    assert.equal(unverifiedLinkRes.status, 403);

    // Mark both test customer accounts as email-verified in meal_service_test for verified linking checks
    await prisma.user.updateMany({
      where: { email: { in: [primaryEmail, secondaryEmail] } },
      data: { emailVerifiedAt: new Date() },
    });

    // Primary user without matching claimToken cannot hijack anon2 requirement
    const hijackRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_session: loginCookies.maushuu_session,
          }),
        },
        body: JSON.stringify({
          requirementId: anon2Data.requirement.id,
        }),
      }
    );
    assert.equal(hijackRes.status, 403);

    // Verified secondary user links anon2 using valid claimToken
    const linkRes = await fetch(`${BASE_URL}/api/customer-requirements/link`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: formatCookieHeader({
          maushuu_session: reg2Cookies.maushuu_session,
        }),
      },
      body: JSON.stringify({
        requirementId: anon2Data.requirement.id,
        claimToken: anon2Data.claimToken,
      }),
    });
    assert.equal(linkRes.status, 200);
    const linkBody = (await linkRes.json()) as {
      linkedRequirements: Array<{ id: string; additionalNotes: string | null }>;
      alreadyLinked: boolean;
    };
    assert.equal(linkBody.linkedRequirements.length, 1);
    assert.equal(linkBody.linkedRequirements[0].id, anon2Data.requirement.id);
    assert.equal(
      linkBody.linkedRequirements[0].additionalNotes,
      "Need high protein lunch."
    );
    assert.equal(linkBody.alreadyLinked, false);

    // Idempotent repeat link by same user
    const repeatLinkRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_session: reg2Cookies.maushuu_session,
          }),
        },
        body: JSON.stringify({
          requirementId: anon2Data.requirement.id,
          claimToken: anon2Data.claimToken,
        }),
      }
    );
    assert.equal(repeatLinkRes.status, 200);
    const repeatLinkBody = (await repeatLinkRes.json()) as {
      alreadyLinked: boolean;
    };
    assert.equal(repeatLinkBody.alreadyLinked, true);

    // Another verified user cannot link an already-linked requirement (uniform 403 anti-enumeration)
    const stealRes = await fetch(`${BASE_URL}/api/customer-requirements/link`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: formatCookieHeader({
          maushuu_session: loginCookies.maushuu_session,
        }),
      },
      body: JSON.stringify({
        requirementId: anon2Data.requirement.id,
        claimToken: anon2Data.claimToken,
      }),
    });
    assert.equal(stealRes.status, 403);

    // 10. 5 failed login attempts trigger 423 lockout
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const badLogin = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: secondaryEmail,
          password: "WrongPassword999",
        }),
      });
      assert.equal(badLogin.status, 401);
    }
    const fifthBadLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: secondaryEmail,
        password: "WrongPassword999",
      }),
    });
    assert.equal(fifthBadLogin.status, 423);
  });

  it("persists anonymous submissions without email/workout, isolates custom allergies, normalizes phones, enforces idempotency/spam guards, and rate-limits bursts", async () => {
    const customAllergyName = `CustomSpice_${TEST_RUN_TAG}`;

    // 1. Anonymous submission omitting email, workoutFrequency, and workoutType,
    //    with 10-digit Indian phone + custom free-text allergy + master allergen
    const anonPayload = {
      fullName: "Kavya Iyer",
      phone: "98765-43210",
      age: 27,
      gender: "FEMALE",
      heightCm: 160,
      currentWeightKg: 57,
      fitnessGoal: "GENERAL_WELLNESS",
      activityLevel: "MODERATELY_ACTIVE",
      dietaryPreference: "JAIN",
      allergies: [
        { name: "Peanuts", severity: "MODERATE" },
        { name: customAllergyName, severity: "MILD", notes: "Avoid in dinner" },
      ],
      additionalNotes: "No onion or garlic.",
      consentAccepted: true,
    };

    const res1 = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(anonPayload),
    });
    assert.equal(res1.status, 201);
    assert.equal(res1.headers.get("cache-control"), "no-store");

    const setCookieHeader = res1.headers.get("set-cookie") ?? "";
    assert.match(setCookieHeader, /maushuu_req_claim=/);
    assert.match(setCookieHeader, /HttpOnly/i);
    const cookies1 = extractCookiePairs(res1);
    assert.ok(cookies1.maushuu_req_claim);

    const body1 = (await res1.json()) as {
      submissionId: string;
      claimToken: string;
      nextStep: string;
      nutritionEstimate: {
        macroFormulaVersion: string;
        estimatedBmr: number;
        estimatedTdee: number;
        estimatedDailyCalories: number;
        estimatedProteinGrams: number | null;
        estimatedCarbsGrams: number | null;
        estimatedFatGrams: number | null;
      };
    };
    createdRequirementIds.push(body1.submissionId);
    assert.equal(body1.nextStep, "REVIEW_NUTRITION_AND_INTEREST");
    assert.equal(body1.nutritionEstimate.macroFormulaVersion, "MAUSHUU_MACRO_V1");

    // Verify database state directly
    const dbRow = await prisma.customerRequirement.findUnique({
      where: { id: body1.submissionId },
      include: { allergies: true },
    });
    assert.ok(dbRow);
    assert.equal(dbRow.userId, null);
    assert.equal(dbRow.email, null);
    assert.equal(dbRow.workoutFrequency, null);
    assert.equal(dbRow.workoutType, null);
    assert.equal(dbRow.phone, "98765-43210");
    assert.equal(dbRow.phoneNormalized, "+919876543210");
    assert.equal(dbRow.dietaryPreference, DietaryPreference.JAIN);
    assert.equal(dbRow.interestStatus, InterestStatus.PENDING);
    assert.equal(dbRow.interestedAt, null);
    assert.ok(dbRow.consentAcceptedAt instanceof Date);
    assert.equal(dbRow.estimatedBmr, body1.nutritionEstimate.estimatedBmr);
    assert.equal(dbRow.estimatedTdee, body1.nutritionEstimate.estimatedTdee);
    assert.equal(
      dbRow.estimatedDailyCalories,
      body1.nutritionEstimate.estimatedDailyCalories
    );
    assert.equal(
      dbRow.estimatedProteinGrams,
      body1.nutritionEstimate.estimatedProteinGrams
    );
    assert.equal(
      dbRow.estimatedCarbsGrams,
      body1.nutritionEstimate.estimatedCarbsGrams
    );
    assert.equal(
      dbRow.estimatedFatGrams,
      body1.nutritionEstimate.estimatedFatGrams
    );
    assert.equal(dbRow.macroFormulaVersion, "MAUSHUU_MACRO_V1");

    // Claim token hash stored instead of raw claim token
    const expectedHash = crypto
      .createHash("sha256")
      .update(body1.claimToken, "utf8")
      .digest("hex");
    assert.equal(dbRow.claimTokenHash, expectedHash);
    assert.notEqual(dbRow.claimTokenHash, body1.claimToken);

    // Master Allergen table must NOT be polluted with custom free-text allergy
    const customInMaster = await prisma.allergen.findUnique({
      where: { name: customAllergyName },
    });
    assert.equal(customInMaster, null);
    const customReqAllergy = dbRow.allergies.find(
      (a) => a.allergenName === customAllergyName
    );
    assert.ok(customReqAllergy);
    assert.equal(customReqAllergy.allergenId, null);
    const masterReqAllergy = dbRow.allergies.find(
      (a) => a.allergenName === "Peanuts"
    );
    assert.ok(masterReqAllergy);
    assert.ok(masterReqAllergy.allergenId);

    // 2. Short-window accidental duplicate detection returns existing record (200)
    const dupRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(anonPayload),
    });
    assert.equal(dupRes.status, 200);
    const dupBody = (await dupRes.json()) as {
      submissionId: string;
      duplicate?: boolean;
    };
    assert.equal(dupBody.submissionId, body1.submissionId);
    assert.equal(dupBody.duplicate, true);

    // 3. Legitimate repeat submission with the SAME phone number and different metrics creates a new record (201)
    const repeatRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...anonPayload,
        currentWeightKg: 59,
        fitnessGoal: "ENDURANCE",
        dietaryPreference: "VEGAN",
      }),
    });
    assert.equal(repeatRes.status, 201);
    const repeatBody = (await repeatRes.json()) as { submissionId: string };
    createdRequirementIds.push(repeatBody.submissionId);
    assert.notEqual(repeatBody.submissionId, body1.submissionId);

    // 4. International phone normalization + Idempotency-Key replay & conflict
    const idempKey = `idem_${TEST_RUN_TAG}_1`;
    const intlPayload = {
      fullName: "Daniel Brooks",
      phone: "+44 7700 900123",
      age: 35,
      gender: "MALE",
      heightCm: 182,
      currentWeightKg: 80,
      fitnessGoal: "MAINTENANCE",
      activityLevel: "VERY_ACTIVE",
      dietaryPreference: "EGGETARIAN",
      allergies: [],
      consentAccepted: true,
    };

    const intlRes1 = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempKey,
      },
      body: JSON.stringify(intlPayload),
    });
    assert.equal(intlRes1.status, 201);
    const intlBody1 = (await intlRes1.json()) as {
      submissionId: string;
      requirement: { phoneNormalized: string | null; dietaryPreference: string | null };
    };
    createdRequirementIds.push(intlBody1.submissionId);
    assert.equal(intlBody1.requirement.phoneNormalized, "+447700900123");
    assert.equal(intlBody1.requirement.dietaryPreference, "EGGETARIAN");

    // Replaying identical payload with same Idempotency-Key returns 200 and same ID
    const intlResReplay = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempKey,
      },
      body: JSON.stringify(intlPayload),
    });
    assert.equal(intlResReplay.status, 200);
    const intlReplayBody = (await intlResReplay.json()) as {
      submissionId: string;
      duplicate?: boolean;
    };
    assert.equal(intlReplayBody.submissionId, intlBody1.submissionId);
    assert.equal(intlReplayBody.duplicate, true);

    // Reusing same Idempotency-Key with different payload returns 409 conflict
    const intlResConflict = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempKey,
      },
      body: JSON.stringify({ ...intlPayload, currentWeightKg: 85 }),
    });
    assert.equal(intlResConflict.status, 409);

    // 5. Honeypot rejection & oversized body rejection
    const spamRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...intlPayload,
        website: "https://spam-bot.invalid",
      }),
    });
    assert.equal(spamRes.status, 400);
    const spamBody = (await spamRes.json()) as { error: { code: string } };
    assert.equal(spamBody.error.code, "SPAM_DETECTED");

    const hugeRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...intlPayload,
        additionalNotes: "A".repeat(40000),
      }),
    });
    assert.equal(hugeRes.status, 413);
  });

  it("tracks visitor interest securely via maushuu_req_claim without touching MarketingConsent", async () => {
    const marketingConsentCountBefore = await prisma.marketingConsent.count();

    // Create two independent anonymous submissions (Visitor A and Visitor B)
    const visitorAPhone = "98111-22334";
    const visitorARes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Visitor Alpha",
        phone: visitorAPhone,
        age: 28,
        gender: "FEMALE",
        heightCm: 162,
        currentWeightKg: 58,
        fitnessGoal: "MAINTENANCE",
        activityLevel: "MODERATELY_ACTIVE",
        dietaryPreference: "VEGETARIAN",
        allergies: [],
        consentAccepted: true,
      }),
    });
    assert.equal(visitorARes.status, 201);
    const cookiesA = extractCookiePairs(visitorARes);
    assert.ok(cookiesA.maushuu_req_claim);
    const bodyA = (await visitorARes.json()) as {
      submissionId: string;
      claimToken: string;
    };
    createdRequirementIds.push(bodyA.submissionId);
    const idA = bodyA.submissionId;

    const visitorBRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Visitor Beta",
        phone: "98222-33445",
        age: 34,
        gender: "MALE",
        heightCm: 178,
        currentWeightKg: 76,
        fitnessGoal: "MUSCLE_GAIN",
        activityLevel: "VERY_ACTIVE",
        dietaryPreference: "EGGETARIAN",
        allergies: [],
        consentAccepted: true,
      }),
    });
    assert.equal(visitorBRes.status, 201);
    const cookiesB = extractCookiePairs(visitorBRes);
    assert.ok(cookiesB.maushuu_req_claim);
    const bodyB = (await visitorBRes.json()) as {
      submissionId: string;
      claimToken: string;
    };
    createdRequirementIds.push(bodyB.submissionId);
    const idB = bodyB.submissionId;

    const rowsForABefore = await prisma.customerRequirement.count({
      where: { phoneNormalized: "+919811122334" },
    });

    // 1. Invalid route ID -> 400 + no-store
    const badIdRes = await fetch(
      `${BASE_URL}/api/customer-requirements/not-a-uuid/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: cookiesA.maushuu_req_claim,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(badIdRes.status, 400);
    assert.equal(badIdRes.headers.get("cache-control"), "no-store");

    // 2. Missing interestStatus, invalid interestStatus, and PENDING -> 400 + no-store
    for (const badBody of [
      {},
      { interestStatus: "MAYBE" },
      { interestStatus: "PENDING" },
    ]) {
      const badStatusRes = await fetch(
        `${BASE_URL}/api/customer-requirements/${idA}/interest`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: formatCookieHeader({
              maushuu_req_claim: cookiesA.maushuu_req_claim,
            }),
          },
          body: JSON.stringify(badBody),
        }
      );
      assert.equal(badStatusRes.status, 400);
      assert.equal(badStatusRes.headers.get("cache-control"), "no-store");
    }

    // 3. Missing claim cookie -> 401 + no-store
    const missingClaimRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${idA}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(missingClaimRes.status, 401);
    assert.equal(missingClaimRes.headers.get("cache-control"), "no-store");

    // 4. Invalid claim token -> 403 + no-store
    const forgedTokenRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${idA}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: `${idA}.${"f".repeat(64)}`,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(forgedTokenRes.status, 403);
    assert.equal(forgedTokenRes.headers.get("cache-control"), "no-store");
    const forgedTokenBody = (await forgedTokenRes.json()) as {
      error: { code: string };
    };

    // 5. Nonexistent requirement ID with forged cookie returns identical 403 code (no existence leak)
    const missingReqId = "00000000-0000-4000-8000-000000000099";
    const nonexistentRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${missingReqId}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: `${missingReqId}.${"f".repeat(64)}`,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(nonexistentRes.status, 403);
    const nonexistentBody = (await nonexistentRes.json()) as {
      error: { code: string };
    };
    assert.equal(nonexistentBody.error.code, forgedTokenBody.error.code);

    // 6. Claim cookie belonging to Visitor B cannot update Visitor A's requirement
    const crossVisitorRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${idA}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: cookiesB.maushuu_req_claim,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(crossVisitorRes.status, 403);
    assert.equal(crossVisitorRes.headers.get("cache-control"), "no-store");

    // 7. Cross-origin browser request rejected with 403 INVALID_ORIGIN
    const csrfRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${idA}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
          Cookie: formatCookieHeader({
            maushuu_req_claim: cookiesA.maushuu_req_claim,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(csrfRes.status, 403);
    const csrfBody = (await csrfRes.json()) as { error: { code: string } };
    assert.equal(csrfBody.error.code, "INVALID_ORIGIN");

    // 8. Valid INTERESTED update via claim cookie
    const interestedRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${idA}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: cookiesA.maushuu_req_claim,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(interestedRes.status, 200);
    assert.equal(interestedRes.headers.get("cache-control"), "no-store");
    const interestedBody = (await interestedRes.json()) as {
      success: boolean;
      requirementId: string;
      interestStatus: string;
      interestedAt: string | null;
      fullName?: string;
      phone?: string;
    };
    assert.equal(interestedBody.success, true);
    assert.equal(interestedBody.requirementId, idA);
    assert.equal(interestedBody.interestStatus, "INTERESTED");
    assert.ok(interestedBody.interestedAt);
    assert.equal("fullName" in interestedBody, false);
    assert.equal("phone" in interestedBody, false);

    // Verify DB state
    const dbAAfterInterested = await prisma.customerRequirement.findUnique({
      where: { id: idA },
      select: { interestStatus: true, interestedAt: true },
    });
    assert.equal(dbAAfterInterested?.interestStatus, InterestStatus.INTERESTED);
    assert.ok(dbAAfterInterested?.interestedAt instanceof Date);

    // 9. Repeated identical INTERESTED request is idempotent (same timestamp, no duplicate rows)
    const repeatInterestedRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${idA}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: cookiesA.maushuu_req_claim,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(repeatInterestedRes.status, 200);
    const repeatInterestedBody = (await repeatInterestedRes.json()) as {
      interestedAt: string | null;
    };
    assert.equal(repeatInterestedBody.interestedAt, interestedBody.interestedAt);

    // 10. Changing INTERESTED -> NOT_INTERESTED updates same record and clears interestedAt
    const notInterestedRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${idA}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: cookiesA.maushuu_req_claim,
          }),
        },
        body: JSON.stringify({ interestStatus: "NOT_INTERESTED" }),
      }
    );
    assert.equal(notInterestedRes.status, 200);
    assert.equal(notInterestedRes.headers.get("cache-control"), "no-store");
    const notInterestedBody = (await notInterestedRes.json()) as {
      success: boolean;
      requirementId: string;
      interestStatus: string;
      interestedAt: string | null;
    };
    assert.equal(notInterestedBody.success, true);
    assert.equal(notInterestedBody.requirementId, idA);
    assert.equal(notInterestedBody.interestStatus, "NOT_INTERESTED");
    assert.equal(notInterestedBody.interestedAt, null);

    const dbAAfterNotInterested = await prisma.customerRequirement.findUnique({
      where: { id: idA },
      select: { interestStatus: true, interestedAt: true },
    });
    assert.equal(
      dbAAfterNotInterested?.interestStatus,
      InterestStatus.NOT_INTERESTED
    );
    assert.equal(dbAAfterNotInterested?.interestedAt, null);

    const rowsForAAfter = await prisma.customerRequirement.count({
      where: { phoneNormalized: "+919811122334" },
    });
    assert.equal(rowsForAAfter, rowsForABefore);

    // 11. Visitor B updates NOT_INTERESTED then INTERESTED using explicit claimToken
    const betaNotInterested = await fetch(
      `${BASE_URL}/api/customer-requirements/${idB}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "NOT_INTERESTED",
          claimToken: bodyB.claimToken,
        }),
      }
    );
    assert.equal(betaNotInterested.status, 200);
    const betaNotBody = (await betaNotInterested.json()) as {
      interestStatus: string;
      interestedAt: string | null;
    };
    assert.equal(betaNotBody.interestStatus, "NOT_INTERESTED");
    assert.equal(betaNotBody.interestedAt, null);

    const betaInterested = await fetch(
      `${BASE_URL}/api/customer-requirements/${idB}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "INTERESTED",
          claimToken: bodyB.claimToken,
        }),
      }
    );
    assert.equal(betaInterested.status, 200);
    const betaIntBody = (await betaInterested.json()) as {
      interestStatus: string;
      interestedAt: string | null;
    };
    assert.equal(betaIntBody.interestStatus, "INTERESTED");
    assert.ok(betaIntBody.interestedAt);

    // 12. MarketingConsent remains completely untouched
    const marketingConsentCountAfter = await prisma.marketingConsent.count();
    assert.equal(marketingConsentCountAfter, marketingConsentCountBefore);
  });

  it("enforces burst rate limiting on requirement submission and interest endpoints", async () => {
    let hitSubmitRateLimit = false;
    for (let i = 0; i < 16; i += 1) {
      const probe = await fetch(`${BASE_URL}/api/customer-requirements`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": `198.51.100.${i + 1}`,
        },
        body: JSON.stringify({}),
      });
      if (probe.status === 429) {
        hitSubmitRateLimit = true;
        assert.ok(probe.headers.get("retry-after"));
        assert.equal(probe.headers.get("cache-control"), "no-store");
        break;
      }
      assert.equal(probe.status, 400);
    }
    assert.equal(hitSubmitRateLimit, true);

    let hitInterestRateLimit = false;
    for (let i = 0; i < 21; i += 1) {
      const probe = await fetch(
        `${BASE_URL}/api/customer-requirements/not-a-uuid/interest`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": `203.0.113.${i + 1}`,
          },
          body: JSON.stringify({ interestStatus: "INTERESTED" }),
        }
      );
      if (probe.status === 429) {
        hitInterestRateLimit = true;
        assert.ok(probe.headers.get("retry-after"));
        assert.equal(probe.headers.get("cache-control"), "no-store");
        break;
      }
      assert.equal(probe.status, 400);
    }
    assert.equal(hitInterestRateLimit, true);
  });
});

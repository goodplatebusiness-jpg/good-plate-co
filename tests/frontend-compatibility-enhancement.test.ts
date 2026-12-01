import "dotenv/config";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createTestPrismaClient } from "./helpers/test-db.ts";

const prisma = createTestPrismaClient();
const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3099";
const TEST_RUN_TAG = `fe_compat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const createdRequirementIds: string[] = [];

after(async () => {
  await prisma.$disconnect();
});

describe("Frontend Compatibility Backend Enhancements", () => {
  it("persists complete frontend payload, computes BMI + adult nutrition, retrieves via GET, updates INTERESTED, records WhatsApp consent, and handles Idempotency-Key duplicates", async () => {
    const idempotencyKey = `fe-full-${crypto.randomBytes(8).toString("hex")}`;
    const payload = {
      fullName: `Priya Sharma ${TEST_RUN_TAG}`,
      email: `priya.${TEST_RUN_TAG}@example.com`,
      phone: "9876543210",
      dateOfBirth: "1996-05-15",
      gender: "Non-Binary",
      metabolicSex: "Female",
      heightCm: 165,
      currentWeight: 62,
      deliveryArea: "Indiranagar",
      city: "Bengaluru",
      nutritionGoals: [
        "Getting Better Nutrition",
        "Maintaining a Balanced Lifestyle",
      ],
      fitnessGoal: "General Wellness",
      activityLevel: "Moderately Active",
      activityTimeRange: "1–2 hours/day",
      workoutFrequency: "Once in a while",
      physicalActivities: ["Walking", "Other physical activities"],
      physicalActivitiesOther: "Swimming",
      foodPreference: "Vegetarian",
      hasAllergies: "Yes",
      allergiesDetail: "Peanuts, Sesame",
      specialMealPreferences: [
        "Comforting & familiar flavours",
        "Traditional Indian favourites",
      ],
      hasMedicalConditions: "No",
      medicalConditionsDetail: "",
      prescribedDiet: "No",
      pregnantOrBreastfeeding: "Not Applicable",
      additionalHealthNotes: "Prefer warm lunch",
      consent: true,
    };

    const res1 = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(payload),
    });
    assert.equal(res1.status, 201);
    const setCookie = res1.headers.get("set-cookie");
    assert.ok(setCookie?.includes("maushuu_req_claim="));
    const cookieHeader = (setCookie ?? "").split(";")[0];

    const body1 = (await res1.json()) as {
      submissionId: string;
      claimToken: string;
      requirement: {
        id: string;
        gender: string;
        genderIdentity: string;
        deliveryArea: string;
        city: string;
        activityTimeRange: string;
        workoutFrequency: string;
        workoutType: string;
        dietaryPreference: string;
        nutritionGoals: string[];
        physicalActivities: Array<{ activityName: string; otherDetail: string | null }>;
        specialMealPreferences: string[];
        hasAllergies: boolean;
        allergiesDetail: string;
        allergies: Array<{ name: string }>;
        hasMedicalConditions: boolean;
        prescribedDiet: boolean;
        pregnantOrBreastfeeding: string;
        additionalNotes: string;
      };
      nutritionEstimate: {
        calculationStatus: string;
        estimatedBmi: number;
        bmiCategory: string;
        estimatedBmr: number;
        estimatedTdee: number;
        estimatedDailyCalories: number;
        dailyCalorieTargetMin: number;
        dailyCalorieTargetMax: number;
        dailyCalorieTargetDisplay: string;
        estimatedProteinGrams: number;
        proteinTargetMinGrams: number;
        proteinTargetMaxGrams: number;
        proteinTargetDisplay: string;
        estimatedCarbsGrams: number | null;
        estimatedFatGrams: number | null;
      };
    };

    createdRequirementIds.push(body1.submissionId);
    assert.ok(body1.claimToken);
    assert.equal(body1.requirement.gender, "FEMALE");
    assert.equal(body1.requirement.genderIdentity, "Non-Binary");
    assert.equal(body1.requirement.deliveryArea, "Indiranagar");
    assert.equal(body1.requirement.city, "Bengaluru");
    assert.equal(body1.requirement.activityTimeRange, "1–2 hours/day");
    assert.equal(body1.requirement.workoutFrequency, "OCCASIONAL");
    assert.equal(body1.requirement.workoutType, "MIXED");
    assert.equal(body1.requirement.dietaryPreference, "VEGETARIAN");
    assert.deepEqual(body1.requirement.nutritionGoals, [
      "Getting Better Nutrition",
      "Maintaining a Balanced Lifestyle",
    ]);
    assert.equal(body1.requirement.physicalActivities.length, 2);
    assert.equal(body1.requirement.physicalActivities[1].otherDetail, "Swimming");
    assert.deepEqual(body1.requirement.specialMealPreferences, [
      "Comforting & familiar flavours",
      "Traditional Indian favourites",
    ]);
    assert.equal(body1.requirement.hasAllergies, true);
    assert.equal(body1.requirement.allergiesDetail, "Peanuts, Sesame");
    assert.equal(body1.requirement.allergies.length, 2);
    assert.equal(body1.requirement.hasMedicalConditions, false);
    assert.equal(body1.requirement.prescribedDiet, false);
    assert.equal(body1.requirement.pregnantOrBreastfeeding, "Not Applicable");
    assert.equal(body1.requirement.additionalNotes, "Prefer warm lunch");

    // BMI = 62 / (1.65^2) = 22.8 -> Normal Weight
    assert.equal(body1.nutritionEstimate.calculationStatus, "CALCULATED");
    assert.equal(body1.nutritionEstimate.estimatedBmi, 22.8);
    assert.equal(body1.nutritionEstimate.bmiCategory, "Normal Weight");
    assert.ok(body1.nutritionEstimate.estimatedBmr > 0);
    assert.ok(body1.nutritionEstimate.estimatedTdee > 0);
    assert.equal(
      body1.nutritionEstimate.estimatedDailyCalories,
      body1.nutritionEstimate.estimatedTdee
    );
    assert.equal(
      body1.nutritionEstimate.dailyCalorieTargetMin,
      body1.nutritionEstimate.estimatedTdee - 100
    );
    assert.equal(
      body1.nutritionEstimate.dailyCalorieTargetMax,
      body1.nutritionEstimate.estimatedTdee + 100
    );
    assert.equal(body1.nutritionEstimate.proteinTargetMinGrams, Math.round(62 * 0.8));
    assert.equal(body1.nutritionEstimate.proteinTargetMaxGrams, Math.round(62 * 1.0));
    assert.equal(body1.nutritionEstimate.estimatedCarbsGrams, null);
    assert.equal(body1.nutritionEstimate.estimatedFatGrams, null);

    // Duplicate Idempotency-Key returns 200 duplicate without creating a second DB record
    const resDup = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
        Cookie: cookieHeader,
      },
      body: JSON.stringify(payload),
    });
    assert.equal(resDup.status, 200);
    const bodyDup = (await resDup.json()) as { submissionId: string; duplicate?: boolean };
    assert.equal(bodyDup.submissionId, body1.submissionId);
    assert.equal(bodyDup.duplicate, true);

    // Unauthenticated GET rejected (401) and wrong claim token rejected (403)
    const resGetUnauth = await fetch(
      `${BASE_URL}/api/customer-requirements/${body1.submissionId}`,
      { method: "GET" }
    );
    assert.equal(resGetUnauth.status, 401);

    const resGetWrongToken = await fetch(
      `${BASE_URL}/api/customer-requirements/${body1.submissionId}`,
      {
        method: "GET",
        headers: { "x-claim-token": "0".repeat(64) },
      }
    );
    assert.equal(resGetWrongToken.status, 403);

    // Authorized GET via x-claim-token succeeds
    const resGetAuth = await fetch(
      `${BASE_URL}/api/customer-requirements/${body1.submissionId}`,
      {
        method: "GET",
        headers: { "x-claim-token": body1.claimToken },
      }
    );
    assert.equal(resGetAuth.status, 200);
    const getBody = (await resGetAuth.json()) as {
      requirement: { id: string; deliveryArea: string };
      nutritionEstimate: { estimatedBmi: number };
    };
    assert.equal(getBody.requirement.id, body1.submissionId);
    assert.equal(getBody.requirement.deliveryArea, "Indiranagar");
    assert.equal(getBody.nutritionEstimate.estimatedBmi, 22.8);

    // PATCH INTERESTED
    const resInterest = await fetch(
      `${BASE_URL}/api/customer-requirements/${body1.submissionId}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "INTERESTED",
          claimToken: body1.claimToken,
        }),
      }
    );
    assert.equal(resInterest.status, 200);
    const interestBody = (await resInterest.json()) as {
      interestStatus: string;
    };
    assert.equal(interestBody.interestStatus, "INTERESTED");

    // Separate POST WhatsApp consent
    const resWa = await fetch(
      `${BASE_URL}/api/customer-requirements/${body1.submissionId}/whatsapp-consent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          whatsappConsentAccepted: true,
          consentSource: "WEB_RESULTS_PAGE",
          claimToken: body1.claimToken,
        }),
      }
    );
    assert.equal(resWa.status, 201);
  });

  it("supports all age groups (0, 1, 5, 10, 12, 17, 18, 25, 60, 75) through the same calculation pathway and records NOT_INTERESTED", async () => {
    const cases = [
      { label: "infant", age: 0, heightCm: 60, currentWeight: 6 },
      { label: "toddler", age: 1, heightCm: 76, currentWeight: 10 },
      { label: "child-5", age: 5, heightCm: 110, currentWeight: 18 },
      { label: "child-10", age: 10, heightCm: 138, currentWeight: 32 },
      { label: "child-12", age: 12, heightCm: 150, currentWeight: 42 },
      { label: "teen-17", age: 17, heightCm: 170, currentWeight: 60 },
      { label: "adult-18", age: 18, heightCm: 172, currentWeight: 65 },
      { label: "adult-25", age: 25, heightCm: 175, currentWeight: 70 },
      { label: "adult-60", age: 60, heightCm: 170, currentWeight: 72 },
      { label: "senior-75", age: 75, heightCm: 162, currentWeight: 65 },
    ];

    for (const c of cases) {
      const res = await fetch(`${BASE_URL}/api/customer-requirements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: `Age ${c.label} ${TEST_RUN_TAG}`,
          phone: "9876543211",
          age: c.age,
          gender: "Male",
          heightCm: c.heightCm,
          currentWeight: c.currentWeight,
          fitnessGoal: "General Wellness",
          activityLevel: "Lightly Active",
          foodPreference: "Non-Vegetarian",
          consent: true,
        }),
      });
      assert.equal(res.status, 201, `Expected age ${c.age} (${c.label}) to succeed`);
      const body = (await res.json()) as {
        submissionId: string;
        claimToken: string;
        nutritionEstimate: {
          calculationStatus: string;
          unavailableReason: string | null;
          estimatedBmi: number;
          bmiCategory: string | null;
          estimatedBmr: number | null;
          estimatedTdee: number | null;
          estimatedDailyCalories: number | null;
          dailyCalorieTargetMin: number | null;
          dailyCalorieTargetMax: number | null;
          proteinTargetMinGrams: number | null;
          proteinTargetMaxGrams: number | null;
          estimatedCarbsGrams: number | null;
          estimatedFatGrams: number | null;
        };
      };
      createdRequirementIds.push(body.submissionId);
      assert.ok(body.nutritionEstimate.estimatedBmi > 0);
      assert.equal(body.nutritionEstimate.calculationStatus, "CALCULATED");
      assert.equal(body.nutritionEstimate.unavailableReason, null);
      assert.ok(body.nutritionEstimate.bmiCategory !== null);
      assert.ok((body.nutritionEstimate.estimatedBmr ?? 0) > 0);
      assert.ok((body.nutritionEstimate.estimatedTdee ?? 0) > 0);
      assert.equal(
        body.nutritionEstimate.estimatedDailyCalories,
        body.nutritionEstimate.estimatedTdee
      );
      assert.equal(
        body.nutritionEstimate.dailyCalorieTargetMin,
        (body.nutritionEstimate.estimatedTdee ?? 0) - 100
      );
      assert.equal(
        body.nutritionEstimate.dailyCalorieTargetMax,
        (body.nutritionEstimate.estimatedTdee ?? 0) + 100
      );
      assert.equal(
        body.nutritionEstimate.proteinTargetMinGrams,
        Math.round(c.currentWeight * 0.8)
      );
      assert.equal(
        body.nutritionEstimate.proteinTargetMaxGrams,
        Math.round(c.currentWeight * 1.0)
      );
      assert.equal(body.nutritionEstimate.estimatedCarbsGrams, null);
      assert.equal(body.nutritionEstimate.estimatedFatGrams, null);

      if (c.label === "teen-17") {
        const resNotInt = await fetch(
          `${BASE_URL}/api/customer-requirements/${body.submissionId}/interest`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              interestStatus: "NOT_INTERESTED",
              claimToken: body.claimToken,
            }),
          }
        );
        assert.equal(resNotInt.status, 200);
        const notIntBody = (await resNotInt.json()) as {
          interestStatus: string;
        };
        assert.equal(notIntBody.interestStatus, "NOT_INTERESTED");
      }
    }
  });
});

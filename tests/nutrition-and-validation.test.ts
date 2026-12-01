import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ACTIVITY_MULTIPLIERS,
  ADULT_MIN_AGE_YEARS,
  MACRO_FORMULA_VERSION,
  MAX_AGE_YEARS,
  MAX_HEIGHT_CM,
  MAX_WEIGHT_KG,
  MIN_AGE_YEARS,
  MIN_HEIGHT_CM,
  MIN_WEIGHT_KG,
  NUTRITION_DISCLAIMER,
  NutritionValidationError,
  PEDIATRIC_MAX_HEIGHT_CM,
  PEDIATRIC_MAX_WEIGHT_KG,
  PEDIATRIC_MIN_HEIGHT_CM,
  PEDIATRIC_MIN_WEIGHT_KG,
  calculateAgeFromDateOfBirth,
  calculateNutrition,
  evaluateRequirementNutrition,
  getAnthropometricBoundsForAge,
  isEligibleForAdultNutritionCalculation,
  type CalculatorActivityLevel,
  type CalculatorFitnessGoal,
  type CalculatorGender,
} from "../lib/services/nutrition-calculator.ts";
import {
  RATE_LIMIT_CONFIG,
  checkRateLimit,
  resetRateLimitForTests,
} from "../lib/auth/rate-limit.ts";
import {
  VALID_DIETARY_PREFERENCES,
  isHoneypotTriggered,
  isValidRequirementId,
  normalizePhoneNumber,
  validateCustomerRequirementInput,
  validateRequirementInterestInput,
} from "../lib/validation/customer-requirement.ts";

describe("Nutrition Calculator Service", () => {
  it("calculates Mifflin-St Jeor BMR, TDEE, and General Wellness calorie/protein targets for MALE across activity levels (ignoring fitnessGoal)", () => {
    // BMR = 10*75 + 6.25*178 - 5*30 + 5 = 750 + 1112.5 - 150 + 5 = 1717.5 -> 1718
    const sedentary = calculateNutrition({
      age: 30,
      gender: "MALE",
      heightCm: 178,
      currentWeightKg: 75,
      activityLevel: "SEDENTARY",
      fitnessGoal: "MAINTENANCE",
    });

    assert.equal(sedentary.method, "MIFFLIN_ST_JEOR");
    assert.equal(sedentary.ageUsed, 30);
    assert.equal(sedentary.estimatedBmr, 1718);
    assert.equal(
      sedentary.estimatedTdee,
      Math.round(1718 * ACTIVITY_MULTIPLIERS.SEDENTARY)
    );
    assert.equal(sedentary.estimatedDailyCalories, sedentary.estimatedTdee);
    assert.equal(sedentary.dailyCalorieTargetMin, sedentary.estimatedTdee - 100);
    assert.equal(sedentary.dailyCalorieTargetMax, sedentary.estimatedTdee + 100);
    assert.equal(sedentary.proteinTargetMinGrams, Math.round(75 * 0.8));
    assert.equal(sedentary.proteinTargetMaxGrams, Math.round(75 * 1.0));
    assert.equal(sedentary.estimatedCarbsGrams, null);
    assert.equal(sedentary.estimatedFatGrams, null);
    assert.equal(sedentary.macroCalories, null);
    assert.equal(sedentary.isMedicalPrescription, false);
    assert.equal(sedentary.disclaimer, NUTRITION_DISCLAIMER);

    const muscleGain = calculateNutrition({
      age: 30,
      gender: "MALE",
      heightCm: 178,
      currentWeightKg: 75,
      activityLevel: "MODERATELY_ACTIVE",
      fitnessGoal: "MUSCLE_GAIN",
    });
    assert.equal(
      muscleGain.estimatedTdee,
      Math.round(1718 * ACTIVITY_MULTIPLIERS.MODERATELY_ACTIVE)
    );
    // fitnessGoal is strictly administrative and never modifies calories or protein
    assert.equal(muscleGain.estimatedDailyCalories, muscleGain.estimatedTdee);
    assert.equal(muscleGain.proteinTargetMinGrams, Math.round(75 * 0.8));
    assert.equal(muscleGain.proteinTargetMaxGrams, Math.round(75 * 1.0));
  });

  it("calculates Mifflin-St Jeor BMR and TDEE for FEMALE using dateOfBirth (ignoring fitnessGoal)", () => {
    // Reference date 2026-11-28, DOB 1998-12-01 -> age 27 (birthday not yet reached)
    const ref = new Date(Date.UTC(2026, 10, 28));
    const dob = new Date(Date.UTC(1998, 11, 1));
    assert.equal(calculateAgeFromDateOfBirth(dob, ref), 27);

    // BMR = 10*60 + 6.25*165 - 5*27 - 161 = 600 + 1031.25 - 135 - 161 = 1335.25 -> 1335
    const result = calculateNutrition({
      dateOfBirth: dob,
      gender: "FEMALE",
      heightCm: 165,
      currentWeightKg: 60,
      activityLevel: "LIGHTLY_ACTIVE",
      fitnessGoal: "FAT_LOSS",
      referenceDate: ref,
    });

    assert.equal(result.ageUsed, 27);
    assert.equal(result.estimatedBmr, 1335);
    assert.equal(
      result.estimatedTdee,
      Math.round(1335 * ACTIVITY_MULTIPLIERS.LIGHTLY_ACTIVE)
    );
    assert.equal(result.estimatedDailyCalories, result.estimatedTdee);
    assert.equal(result.dailyCalorieTargetMin, result.estimatedTdee - 100);
    assert.equal(result.dailyCalorieTargetMax, result.estimatedTdee + 100);
    assert.equal(result.proteinTargetMinGrams, 48);
    assert.equal(result.proteinTargetMaxGrams, 60);
    assert.equal(result.isMedicalPrescription, false);
  });

  it("rejects missing gender, invalid ranges, and mismatched age/DOB", () => {
    assert.throws(
      () =>
        calculateNutrition({
          age: 28,
          gender: null,
          heightCm: 170,
          currentWeightKg: 68,
          activityLevel: "MODERATELY_ACTIVE",
          fitnessGoal: "GENERAL_WELLNESS",
        }),
      (err: unknown) => {
        assert.ok(err instanceof NutritionValidationError);
        assert.ok(err.fieldErrors.gender);
        return true;
      }
    );

    assert.throws(
      () =>
        calculateNutrition({
          age: 25,
          dateOfBirth: new Date(Date.UTC(1990, 0, 1)),
          gender: "MALE",
          heightCm: 90,
          currentWeightKg: 10,
          activityLevel: "VERY_ACTIVE",
          fitnessGoal: "ENDURANCE",
        }),
      (err: unknown) => {
        assert.ok(err instanceof NutritionValidationError);
        assert.ok(err.fieldErrors.age);
        assert.ok(err.fieldErrors.heightCm);
        assert.ok(err.fieldErrors.currentWeightKg);
        return true;
      }
    );

    assert.throws(
      () =>
        calculateNutrition({
          method: "HARRIS_BENEDICT" as unknown as "MIFFLIN_ST_JEOR",
          age: 30,
          gender: "FEMALE",
          heightCm: 165,
          currentWeightKg: 60,
          activityLevel: "INVALID_LEVEL" as unknown as CalculatorActivityLevel,
          dateOfBirth: new Date(Date.UTC(2099, 0, 1)),
        }),
      (err: unknown) => {
        assert.ok(err instanceof NutritionValidationError);
        assert.ok(err.fieldErrors.method);
        assert.ok(err.fieldErrors.activityLevel);
        assert.ok(err.fieldErrors.dateOfBirth);
        return true;
      }
    );
  });

  it("produces identical General Wellness results regardless of fitnessGoal and omits carbs/fat", () => {
    // 75 kg, 178 cm, 30yo MALE, MODERATELY_ACTIVE
    // BMR = 1717.5 -> 1718; TDEE = round(1718 * 1.55) = 2663
    const baseInput = {
      age: 30,
      gender: "MALE" as const,
      heightCm: 178,
      currentWeightKg: 75,
      activityLevel: "MODERATELY_ACTIVE" as const,
    };

    const fatLoss = calculateNutrition({ ...baseInput, fitnessGoal: "FAT_LOSS" });
    const muscleGain = calculateNutrition({ ...baseInput, fitnessGoal: "MUSCLE_GAIN" });
    const endurance = calculateNutrition({ ...baseInput, fitnessGoal: "ENDURANCE" });
    const maintenance = calculateNutrition({ ...baseInput, fitnessGoal: "MAINTENANCE" });
    const wellness = calculateNutrition({ ...baseInput, fitnessGoal: "GENERAL_WELLNESS" });

    assert.equal(wellness.estimatedBmr, 1718);
    assert.equal(wellness.estimatedTdee, 2663);
    assert.equal(wellness.estimatedDailyCalories, 2663);
    assert.equal(wellness.dailyCalorieTargetDisplay, "2563 – 2763 kcal/day");
    assert.equal(wellness.proteinTargetDisplay, "60 – 75 g/day");
    assert.equal(wellness.estimatedCarbsGrams, null);
    assert.equal(wellness.estimatedFatGrams, null);
    assert.equal(wellness.macroCalories, null);

    // Every goal produces identical calculations
    for (const other of [fatLoss, muscleGain, endurance, maintenance]) {
      assert.equal(other.estimatedBmr, wellness.estimatedBmr);
      assert.equal(other.estimatedTdee, wellness.estimatedTdee);
      assert.equal(other.estimatedDailyCalories, wellness.estimatedDailyCalories);
      assert.equal(other.estimatedProteinGrams, wellness.estimatedProteinGrams);
      assert.equal(other.estimatedCarbsGrams, null);
      assert.equal(other.estimatedFatGrams, null);
    }
  });

  it("handles diverse age groups, body weights, and activity levels consistently", () => {
    const ages = [18, 25, 50, 80];
    const bmrs = ages.map(
      (age) =>
        calculateNutrition({
          age,
          gender: "FEMALE",
          heightCm: 162,
          currentWeightKg: 58,
          activityLevel: "LIGHTLY_ACTIVE",
          fitnessGoal: "MAINTENANCE",
        }).estimatedBmr
    );
    // BMR decreases monotonically as age increases
    for (let i = 1; i < bmrs.length; i += 1) {
      assert.ok(bmrs[i] < bmrs[i - 1]);
    }

    const activities: CalculatorActivityLevel[] = [
      "SEDENTARY",
      "LIGHTLY_ACTIVE",
      "MODERATELY_ACTIVE",
      "VERY_ACTIVE",
      "EXTRA_ACTIVE",
    ];
    let prevTdee = 0;
    for (const activityLevel of activities) {
      const res = calculateNutrition({
        age: 34,
        gender: "MALE",
        heightCm: 175,
        currentWeightKg: 72,
        activityLevel,
        fitnessGoal: "GENERAL_WELLNESS",
      });
      assert.ok(res.estimatedTdee > prevTdee);
      prevTdee = res.estimatedTdee;
      assert.equal(res.estimatedDailyCalories, res.estimatedTdee);
    }
  });

  it("maintains positive integer BMR/TDEE/calories/protein and null carbs/fat across all min/max boundaries", () => {
    const genders: CalculatorGender[] = ["MALE", "FEMALE"];
    const goals: CalculatorFitnessGoal[] = [
      "FAT_LOSS",
      "MUSCLE_GAIN",
      "MAINTENANCE",
      "ENDURANCE",
      "GENERAL_WELLNESS",
    ];
    const boundaryCases = [
      { age: ADULT_MIN_AGE_YEARS, heightCm: MIN_HEIGHT_CM, currentWeightKg: MIN_WEIGHT_KG },
      { age: MAX_AGE_YEARS, heightCm: MIN_HEIGHT_CM, currentWeightKg: MIN_WEIGHT_KG },
      { age: ADULT_MIN_AGE_YEARS, heightCm: MAX_HEIGHT_CM, currentWeightKg: MAX_WEIGHT_KG },
      { age: MAX_AGE_YEARS, heightCm: MAX_HEIGHT_CM, currentWeightKg: MAX_WEIGHT_KG },
    ];

    for (const gender of genders) {
      for (const fitnessGoal of goals) {
        for (const bc of boundaryCases) {
          const res = calculateNutrition({
            ...bc,
            gender,
            activityLevel: "SEDENTARY",
            fitnessGoal,
          });

          assert.equal(res.macroFormulaVersion, MACRO_FORMULA_VERSION);
          assert.equal(res.isMedicalPrescription, false);
          assert.ok(Number.isInteger(res.estimatedBmr) && res.estimatedBmr > 0);
          assert.ok(Number.isInteger(res.estimatedTdee) && res.estimatedTdee > 0);
          assert.ok(
            Number.isInteger(res.estimatedDailyCalories) &&
              res.estimatedDailyCalories > 0
          );
          assert.ok(
            Number.isInteger(res.estimatedProteinGrams) &&
              res.estimatedProteinGrams > 0
          );
          assert.equal(res.estimatedCarbsGrams, null);
          assert.equal(res.estimatedFatGrams, null);
          assert.equal(res.macroCalories, null);
        }
      }
    }
  });
});

describe("Customer Requirement Input Validation", () => {
  const validPayload = {
    fullName: "Aarav Sharma",
    email: "Aarav.Sharma@Example.COM ",
    phone: "+91 9876543210",
    age: 29,
    gender: "male",
    heightCm: 175,
    currentWeightKg: 72.5,
    fitnessGoal: "MUSCLE_GAIN",
    activityLevel: "MODERATELY_ACTIVE",
    dietaryPreference: "vegetarian",
    workoutFrequency: "DAYS_3_4",
    workoutType: "STRENGTH_TRAINING",
    allergies: [
      { name: "Peanuts", severity: "SEVERE", notes: "Carry EpiPen" },
      { name: "Dairy", severity: "MILD" },
    ],
    additionalNotes: "Prefer mildly spiced lunch options.",
    consentAccepted: true,
  };

  it("accepts and normalizes a valid customer requirement payload", () => {
    const res = validateCustomerRequirementInput(validPayload);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.email, "aarav.sharma@example.com");
      assert.equal(res.data.phone, "+91 9876543210");
      assert.equal(res.data.phoneNormalized, "+919876543210");
      assert.equal(res.data.gender, "MALE");
      assert.equal(res.data.dietaryPreference, "VEGETARIAN");
      assert.equal(res.data.consentAccepted, true);
      assert.equal(res.data.allergies.length, 2);
      assert.equal(
        res.data.additionalNotes,
        "Prefer mildly spiced lunch options."
      );
    }
  });

  it("accepts anonymous payloads without optional email, workoutFrequency, or workoutType and supports all 6 dietary preferences", () => {
    for (const dietaryPreference of VALID_DIETARY_PREFERENCES) {
      const res = validateCustomerRequirementInput({
        fullName: "Meera Nair",
        phone: "9876543210",
        age: 31,
        gender: "FEMALE",
        heightCm: 162,
        currentWeightKg: 58,
        fitnessGoal: "MAINTENANCE",
        activityLevel: "LIGHTLY_ACTIVE",
        dietaryPreference,
        allergies: [],
        consentAccepted: true,
      });
      assert.equal(res.ok, true);
      if (res.ok) {
        assert.equal(res.data.email, null);
        assert.equal(res.data.workoutFrequency, null);
        assert.equal(res.data.workoutType, null);
        assert.equal(res.data.dietaryPreference, dietaryPreference);
        assert.equal(res.data.phone, "9876543210");
        assert.equal(res.data.phoneNormalized, "+919876543210");
      }
    }
  });

  it("normalizes Indian and international phone numbers and rejects malformed numbers", () => {
    const indianCases = [
      ["9876543210", "+919876543210"],
      ["98765-43210", "+919876543210"],
      ["09876543210", "+919876543210"],
      ["919876543210", "+919876543210"],
      ["+91 98765 43210", "+919876543210"],
      ["0091 9876543210", "+919876543210"],
    ] as const;

    for (const [raw, expected] of indianCases) {
      const res = normalizePhoneNumber(raw);
      assert.equal(res.ok, true, `Expected ${raw} to succeed`);
      if (res.ok) {
        assert.equal(res.raw, raw.trim());
        assert.equal(res.normalized, expected);
      }
    }

    const intlCases = [
      ["+1 (415) 555-0199", "+14155550199"],
      ["+44 7700 900123", "+447700900123"],
      ["0061 412 345 678", "+61412345678"],
    ] as const;

    for (const [raw, expected] of intlCases) {
      const res = normalizePhoneNumber(raw);
      assert.equal(res.ok, true, `Expected ${raw} to succeed`);
      if (res.ok) {
        assert.equal(res.normalized, expected);
      }
    }

    const invalidCases = [
      "",
      "123",
      "1234567890",
      "+91 1234567890",
      "+0123456789",
      "---9876543210---",
      "+1234567890123456",
      "abc9876543210",
      "(+91) 9876543210",
      "+1 (415 555-0199",
    ];
    for (const raw of invalidCases) {
      const res = normalizePhoneNumber(raw);
      assert.equal(res.ok, false, `Expected ${raw} to fail`);
    }
  });

  it("explicitly rejects forbidden targetWeight fields and enforces mandatory consentAccepted === true", () => {
    const res = validateCustomerRequirementInput({
      ...validPayload,
      targetWeight: 68,
      consentAccepted: false,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.ok(res.fieldErrors.targetWeight);
      assert.ok(res.fieldErrors.consentAccepted);
    }

    const stringConsent = validateCustomerRequirementInput({
      ...validPayload,
      consentAccepted: "true",
    });
    assert.equal(stringConsent.ok, false);
    if (!stringConsent.ok) {
      assert.ok(stringConsent.fieldErrors.consentAccepted);
    }
  });

  it("rejects invalid optional email, phone, measurements, enums, and oversized additionalNotes", () => {
    const res = validateCustomerRequirementInput({
      fullName: "A",
      email: "not-an-email",
      phone: "123",
      gender: "UNKNOWN",
      heightCm: 50,
      currentWeightKg: 500,
      fitnessGoal: "INVALID_GOAL",
      activityLevel: "COUCH",
      dietaryPreference: "PALEO",
      workoutFrequency: "SOMETIMES",
      workoutType: "FLYING",
      allergies: "peanuts",
      additionalNotes: "x".repeat(2001),
    });

    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.ok(res.fieldErrors.fullName);
      assert.ok(res.fieldErrors.email);
      assert.ok(res.fieldErrors.phone);
      assert.ok(res.fieldErrors.age);
      assert.ok(res.fieldErrors.gender);
      assert.ok(res.fieldErrors.heightCm);
      assert.ok(res.fieldErrors.currentWeightKg);
      assert.ok(res.fieldErrors.fitnessGoal);
      assert.ok(res.fieldErrors.activityLevel);
      assert.ok(res.fieldErrors.dietaryPreference);
      assert.ok(res.fieldErrors.workoutFrequency);
      assert.ok(res.fieldErrors.workoutType);
      assert.ok(res.fieldErrors.allergies);
      assert.ok(res.fieldErrors.additionalNotes);
      assert.ok(res.fieldErrors.consentAccepted);
    }
  });

  it("detects honeypot spam submissions and enforces tightened requirements rate limit", () => {
    assert.equal(isHoneypotTriggered({ website: "" }), false);
    assert.equal(isHoneypotTriggered({ website: "   " }), false);
    assert.equal(isHoneypotTriggered({ website: "https://spam.example" }), true);

    resetRateLimitForTests();
    const max = RATE_LIMIT_CONFIG.requirements.maxRequests;
    assert.equal(max, 15);
    const now = 1_700_000_000_000;
    for (let i = 0; i < max; i += 1) {
      const check = checkRateLimit("requirements", "203.0.113.10", now + i);
      assert.equal(check.allowed, true);
    }
    const blocked = checkRateLimit("requirements", "203.0.113.10", now + max);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
    resetRateLimitForTests();
  });

  it("supports ages 0 to 120, age-based height/weight bounds, DOB consistency, and safe pediatric bypass", () => {
    assert.equal(MIN_AGE_YEARS, 0);
    assert.equal(ADULT_MIN_AGE_YEARS, 18);
    assert.equal(MAX_AGE_YEARS, 120);
    assert.deepEqual(getAnthropometricBoundsForAge(2), {
      minHeightCm: PEDIATRIC_MIN_HEIGHT_CM,
      maxHeightCm: PEDIATRIC_MAX_HEIGHT_CM,
      minWeightKg: PEDIATRIC_MIN_WEIGHT_KG,
      maxWeightKg: PEDIATRIC_MAX_WEIGHT_KG,
    });
    assert.deepEqual(getAnthropometricBoundsForAge(18), {
      minHeightCm: MIN_HEIGHT_CM,
      maxHeightCm: MAX_HEIGHT_CM,
      minWeightKg: MIN_WEIGHT_KG,
      maxWeightKg: MAX_WEIGHT_KG,
    });
    assert.equal(isEligibleForAdultNutritionCalculation(17), false);
    assert.equal(isEligibleForAdultNutritionCalculation(18), true);

    const base = {
      fullName: "Age Policy Check",
      phone: "9876543210",
      gender: "FEMALE",
      heightCm: 164,
      currentWeightKg: 58,
      fitnessGoal: "MAINTENANCE",
      activityLevel: "MODERATELY_ACTIVE",
      dietaryPreference: "VEGETARIAN",
      allergies: [],
      consentAccepted: true,
    };

    // Required valid ages across full lifecycle: 0, 1, 2, 5, 12, 17, 18, 65, 120
    const pediatricSampleMeasurements: Record<number, { heightCm: number; currentWeightKg: number }> = {
      0: { heightCm: 55, currentWeightKg: 5 },
      1: { heightCm: 75, currentWeightKg: 10 },
      2: { heightCm: 85, currentWeightKg: 12 },
      5: { heightCm: 108, currentWeightKg: 18 },
      12: { heightCm: 150, currentWeightKg: 42 },
      17: { heightCm: 168, currentWeightKg: 56 },
      18: { heightCm: 168, currentWeightKg: 58 },
      65: { heightCm: 162, currentWeightKg: 64 },
      120: { heightCm: 155, currentWeightKg: 50 },
    };
    for (const [ageStr, dims] of Object.entries(pediatricSampleMeasurements)) {
      const res = validateCustomerRequirementInput({
        ...base,
        age: Number(ageStr),
        ...dims,
      });
      assert.equal(res.ok, true, `Expected age ${ageStr} to be accepted`);
    }

    // Invalid ages rejected: -1, 121, non-integer 12.5
    for (const invalidAge of [-1, 121, 12.5]) {
      const res = validateCustomerRequirementInput({ ...base, age: invalidAge });
      assert.equal(res.ok, false, `Expected age ${invalidAge} to be rejected`);
      if (!res.ok) assert.ok(res.fieldErrors.age);
    }

    // Option A height/weight boundaries:
    // Ages 2-17: 50-250 cm, 8-300 kg
    assert.equal(
      validateCustomerRequirementInput({ ...base, age: 2, heightCm: 50, currentWeightKg: 8 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, age: 17, heightCm: 250, currentWeightKg: 300 }).ok,
      true
    );
    const pediatricTooSmall = validateCustomerRequirementInput({
      ...base,
      age: 5,
      heightCm: 49.9,
      currentWeightKg: 7.9,
    });
    assert.equal(pediatricTooSmall.ok, false);
    if (!pediatricTooSmall.ok) {
      assert.ok(pediatricTooSmall.fieldErrors.heightCm);
      assert.ok(pediatricTooSmall.fieldErrors.currentWeightKg);
    }

    // Ages 18-120: 100-250 cm, 25-300 kg (pediatric-sized dims rejected for adults)
    assert.equal(
      validateCustomerRequirementInput({ ...base, age: 18, heightCm: 100, currentWeightKg: 25 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, age: 120, heightCm: 250, currentWeightKg: 300 }).ok,
      true
    );
    const adultBelowMin = validateCustomerRequirementInput({
      ...base,
      age: 18,
      heightCm: 99.9,
      currentWeightKg: 24.9,
    });
    assert.equal(adultBelowMin.ok, false);
    if (!adultBelowMin.ok) {
      assert.ok(adultBelowMin.fieldErrors.heightCm);
      assert.ok(adultBelowMin.fieldErrors.currentWeightKg);
    }

    // Date of birth checks relative to current date
    const now = new Date();
    const yyyy = now.getUTCFullYear();
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(now.getUTCDate()).padStart(2, "0");
    const dobAge1 = `${yyyy - 1}-${mm}-${dd}`;
    const dobAge2 = `${yyyy - 2}-${mm}-${dd}`;
    const dobAge12 = `${yyyy - 12}-${mm}-${dd}`;
    const dobAge17 = `${yyyy - 17}-${mm}-${dd}`;
    const dobAge18 = `${yyyy - 18}-${mm}-${dd}`;
    const dobAge120 = `${yyyy - 120}-${mm}-${dd}`;
    const dobAge121 = `${yyyy - 121}-${mm}-${dd}`;
    const futureDob = `${yyyy + 1}-01-01`;

    assert.equal(
      validateCustomerRequirementInput({ ...base, dateOfBirth: dobAge1, heightCm: 80, currentWeightKg: 10 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, dateOfBirth: dobAge2, heightCm: 85, currentWeightKg: 12 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, age: 2, dateOfBirth: dobAge2, heightCm: 85, currentWeightKg: 12 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, dateOfBirth: dobAge12, heightCm: 150, currentWeightKg: 42 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, dateOfBirth: dobAge17 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, dateOfBirth: dobAge18 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, dateOfBirth: dobAge120 }).ok,
      true
    );
    assert.equal(
      validateCustomerRequirementInput({ ...base, dateOfBirth: dobAge121 }).ok,
      false
    );

    // Future DOB, invalid calendar dates, and age/DOB mismatch rejected
    const futureRes = validateCustomerRequirementInput({
      ...base,
      dateOfBirth: futureDob,
    });
    assert.equal(futureRes.ok, false);
    if (!futureRes.ok) assert.ok(futureRes.fieldErrors.dateOfBirth);

    const invalidDateRes = validateCustomerRequirementInput({
      ...base,
      dateOfBirth: "2000-02-30",
    });
    assert.equal(invalidDateRes.ok, false);
    if (!invalidDateRes.ok) assert.ok(invalidDateRes.fieldErrors.dateOfBirth);

    const invalidMonthRes = validateCustomerRequirementInput({
      ...base,
      dateOfBirth: "2020-13-01",
    });
    assert.equal(invalidMonthRes.ok, false);
    if (!invalidMonthRes.ok) assert.ok(invalidMonthRes.fieldErrors.dateOfBirth);

    const mismatchRes = validateCustomerRequirementInput({
      ...base,
      age: 18,
      dateOfBirth: dobAge12,
    });
    assert.equal(mismatchRes.ok, false);
    if (!mismatchRes.ok) assert.ok(mismatchRes.fieldErrors.age);

    // If DOB derives to 17 even alongside age: 18, DOB wins and calculation runs with age 17
    const dob17Parsed = new Date(Date.UTC(yyyy - 17, now.getUTCMonth(), now.getUTCDate()));
    let dob17Calcs = 0;
    const dobWinsEval = evaluateRequirementNutrition(
      {
        age: 18,
        dateOfBirth: dob17Parsed,
        gender: "FEMALE",
        heightCm: 164,
        currentWeightKg: 58,
        activityLevel: "MODERATELY_ACTIVE",
        fitnessGoal: "MAINTENANCE",
      },
      now,
      (calcInput) => {
        dob17Calcs += 1;
        return calculateNutrition(calcInput);
      }
    );
    assert.equal(dob17Calcs, 1);
    assert.equal(dobWinsEval.dbFields.nutritionCalculationStatus, "CALCULATED");
    assert.equal(dobWinsEval.nutritionEstimate.calculationStatus, "CALCULATED");
    assert.equal(dobWinsEval.nutritionEstimate.ageUsed, 17);
    assert.ok((dobWinsEval.nutritionEstimate.estimatedBmr ?? 0) > 1000);

    // Representative ages (5, 12, 17, 18, 25, 60) all use the same calculation pathway
    const representativeCases = [
      { age: 5, gender: "MALE" as const, heightCm: 110, currentWeightKg: 18 },
      { age: 12, gender: "FEMALE" as const, heightCm: 150, currentWeightKg: 42 },
      { age: 17, gender: "MALE" as const, heightCm: 170, currentWeightKg: 60 },
      { age: 18, gender: "MALE" as const, heightCm: 175, currentWeightKg: 72 },
      { age: 25, gender: "FEMALE" as const, heightCm: 165, currentWeightKg: 62 },
      { age: 60, gender: "MALE" as const, heightCm: 172, currentWeightKg: 74 },
    ];

    for (const c of representativeCases) {
      let calculatorInvocations = 0;
      const input = {
        age: c.age,
        gender: c.gender,
        heightCm: c.heightCm,
        currentWeightKg: c.currentWeightKg,
        activityLevel: "MODERATELY_ACTIVE" as const,
        fitnessGoal: "GENERAL_WELLNESS" as const,
      };
      const expectedDirect = calculateNutrition({ ...input, referenceDate: now });
      const evaluated = evaluateRequirementNutrition(input, now, (calcInput) => {
        calculatorInvocations += 1;
        return calculateNutrition(calcInput);
      });

      assert.equal(calculatorInvocations, 1);
      assert.equal(evaluated.dbFields.nutritionCalculationStatus, "CALCULATED");
      assert.equal(evaluated.dbFields.bmrCalculationMethod, "MIFFLIN_ST_JEOR");
      assert.equal(evaluated.dbFields.macroFormulaVersion, "MAUSHUU_MACRO_V1");
      assert.equal(evaluated.dbFields.estimatedBmr, expectedDirect.estimatedBmr);
      assert.equal(evaluated.dbFields.estimatedTdee, expectedDirect.estimatedTdee);
      assert.equal(
        evaluated.dbFields.estimatedDailyCalories,
        expectedDirect.estimatedDailyCalories
      );
      assert.equal(
        evaluated.dbFields.estimatedProteinGrams,
        expectedDirect.estimatedProteinGrams
      );
      assert.equal(evaluated.dbFields.estimatedCarbsGrams, null);
      assert.equal(evaluated.dbFields.estimatedFatGrams, null);

      assert.equal(evaluated.nutritionEstimate.calculationStatus, "CALCULATED");
      assert.equal(evaluated.nutritionEstimate.unavailableReason, null);
      assert.equal(evaluated.nutritionEstimate.disclaimer, NUTRITION_DISCLAIMER);
      assert.equal(evaluated.nutritionEstimate.ageUsed, c.age);
      assert.equal(
        evaluated.nutritionEstimate.dailyCalorieTargetMin,
        expectedDirect.estimatedTdee - 100
      );
      assert.equal(
        evaluated.nutritionEstimate.dailyCalorieTargetMax,
        expectedDirect.estimatedTdee + 100
      );
      assert.equal(
        evaluated.nutritionEstimate.proteinTargetMinGrams,
        Math.round(c.currentWeightKg * 0.8)
      );
      assert.equal(
        evaluated.nutritionEstimate.proteinTargetMaxGrams,
        Math.round(c.currentWeightKg * 1.0)
      );
      assert.equal(evaluated.nutritionEstimate.estimatedCarbsGrams, null);
      assert.equal(evaluated.nutritionEstimate.estimatedFatGrams, null);
      assert.equal(evaluated.nutritionEstimate.macroCalories, null);
      assert.equal(evaluated.nutritionEstimate.isMedicalPrescription, false);
    }

    // Adult ages (18, 65, 120) invoke calculateNutrition normally with IDENTICAL calculations
    for (const adultAge of [18, 65, 120]) {
      let calculatorInvocations = 0;
      const input = {
        age: adultAge,
        gender: "MALE" as const,
        heightCm: 175,
        currentWeightKg: 72,
        activityLevel: "MODERATELY_ACTIVE" as const,
        fitnessGoal: "MAINTENANCE" as const,
      };
      const expectedDirect = calculateNutrition({ ...input, referenceDate: now });
      const evaluated = evaluateRequirementNutrition(input, now, (calcInput) => {
        calculatorInvocations += 1;
        return calculateNutrition(calcInput);
      });
      assert.equal(calculatorInvocations, 1);
      assert.equal(evaluated.dbFields.nutritionCalculationStatus, "CALCULATED");
      assert.equal(evaluated.dbFields.estimatedBmr, expectedDirect.estimatedBmr);
      assert.equal(evaluated.dbFields.estimatedTdee, expectedDirect.estimatedTdee);
      assert.equal(
        evaluated.dbFields.estimatedDailyCalories,
        expectedDirect.estimatedDailyCalories
      );
      assert.equal(evaluated.nutritionEstimate.calculationStatus, "CALCULATED");
      assert.equal(evaluated.nutritionEstimate.unavailableReason, null);
      assert.equal(evaluated.nutritionEstimate.disclaimer, NUTRITION_DISCLAIMER);
    }
  });
});

describe("Requirement Interest Input Validation", () => {
  it("accepts and normalizes INTERESTED and NOT_INTERESTED and optional claimToken", () => {
    const interested = validateRequirementInterestInput({
      interestStatus: " interested ",
    });
    assert.equal(interested.ok, true);
    if (interested.ok) {
      assert.equal(interested.data.interestStatus, "INTERESTED");
      assert.equal(interested.data.claimToken, undefined);
    }

    const notInterested = validateRequirementInterestInput({
      interestStatus: "NOT_INTERESTED",
      claimToken: "a".repeat(64),
    });
    assert.equal(notInterested.ok, true);
    if (notInterested.ok) {
      assert.equal(notInterested.data.interestStatus, "NOT_INTERESTED");
      assert.equal(notInterested.data.claimToken, "a".repeat(64));
    }
  });

  it("rejects PENDING, missing, non-string, and invalid interestStatus values and invalid claimTokens", () => {
    const missing = validateRequirementInterestInput({});
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.ok(missing.fieldErrors.interestStatus);

    const pending = validateRequirementInterestInput({
      interestStatus: "PENDING",
    });
    assert.equal(pending.ok, false);
    if (!pending.ok) assert.ok(pending.fieldErrors.interestStatus);

    const invalid = validateRequirementInterestInput({
      interestStatus: "MAYBE",
      claimToken: "short-invalid",
    });
    assert.equal(invalid.ok, false);
    if (!invalid.ok) {
      assert.ok(invalid.fieldErrors.interestStatus);
      assert.ok(invalid.fieldErrors.claimToken);
    }

    const nonObject = validateRequirementInterestInput("INTERESTED");
    assert.equal(nonObject.ok, false);
  });

  it("validates UUID route IDs and requirementInterest rate-limit bucket", () => {
    assert.equal(
      isValidRequirementId("550e8400-e29b-41d4-a716-446655440000"),
      true
    );
    assert.equal(isValidRequirementId("not-a-uuid"), false);
    assert.equal(isValidRequirementId(""), false);

    resetRateLimitForTests();
    const max = RATE_LIMIT_CONFIG.requirementInterest.maxRequests;
    assert.equal(max, 20);
    const now = 1_700_000_000_000;
    for (let i = 0; i < max; i += 1) {
      assert.equal(
        checkRateLimit("requirementInterest", "198.51.100.42", now + i).allowed,
        true
      );
    }
    const blocked = checkRateLimit(
      "requirementInterest",
      "198.51.100.42",
      now + max
    );
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
    resetRateLimitForTests();
  });
});

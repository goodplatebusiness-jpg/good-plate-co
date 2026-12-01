export type BmrCalculationMethod = "MIFFLIN_ST_JEOR";
export type CalculatorGender = "MALE" | "FEMALE";
export type CalculatorActivityLevel =
  | "SEDENTARY"
  | "LIGHTLY_ACTIVE"
  | "MODERATELY_ACTIVE"
  | "VERY_ACTIVE"
  | "EXTRA_ACTIVE";
export type CalculatorFitnessGoal =
  | "FAT_LOSS"
  | "MUSCLE_GAIN"
  | "MAINTENANCE"
  | "ENDURANCE"
  | "GENERAL_WELLNESS";

export type NutritionCalculationStatusValue =
  | "CALCULATED"
  | "UNAVAILABLE_UNDER_18";

export type MacroFormulaVersion = "MAUSHUU_MACRO_V1";
export const MACRO_FORMULA_VERSION: MacroFormulaVersion = "MAUSHUU_MACRO_V1";

export const CALORIES_PER_GRAM = {
  protein: 4,
  carbs: 4,
  fat: 9,
} as const;

export const NUTRITION_DISCLAIMER =
  "These calorie and macronutrient values are automated general wellness estimates (Mifflin-St Jeor) for informational use only and are not medical advice or a clinical prescription.";

export const PEDIATRIC_NUTRITION_UNAVAILABLE_REASON =
  "Automated calorie and macronutrient estimates use an adult equation (Mifflin-St Jeor) and are not generated for ages under 18. Your questionnaire has been saved and our team will review your requirements manually.";

export const PEDIATRIC_NUTRITION_DISCLAIMER =
  "Automated calorie and macronutrient estimates are not generated for individuals under 18 years of age. Please consult a pediatrician or qualified pediatric dietitian for personalized nutrition guidance.";

export const ACTIVITY_MULTIPLIERS: Record<CalculatorActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHTLY_ACTIVE: 1.375,
  MODERATELY_ACTIVE: 1.55,
  VERY_ACTIVE: 1.725,
  EXTRA_ACTIVE: 1.9,
};

export interface GoalMacroProfile {
  proteinGramsPerKg: number;
  minProteinCalorieShare: number;
  maxProteinCalorieShare: number;
  fatCalorieShare: number;
  minFatGramsPerKg: number;
  maxFatCalorieShare: number;
}

export const GOAL_MACRO_PROFILES: Record<
  CalculatorFitnessGoal,
  GoalMacroProfile
> = {
  FAT_LOSS: {
    proteinGramsPerKg: 1.9,
    minProteinCalorieShare: 0.12,
    maxProteinCalorieShare: 0.4,
    fatCalorieShare: 0.25,
    minFatGramsPerKg: 0.65,
    maxFatCalorieShare: 0.35,
  },
  MUSCLE_GAIN: {
    proteinGramsPerKg: 1.8,
    minProteinCalorieShare: 0.12,
    maxProteinCalorieShare: 0.35,
    fatCalorieShare: 0.25,
    minFatGramsPerKg: 0.7,
    maxFatCalorieShare: 0.35,
  },
  ENDURANCE: {
    proteinGramsPerKg: 1.5,
    minProteinCalorieShare: 0.12,
    maxProteinCalorieShare: 0.3,
    fatCalorieShare: 0.22,
    minFatGramsPerKg: 0.65,
    maxFatCalorieShare: 0.35,
  },
  MAINTENANCE: {
    proteinGramsPerKg: 1.4,
    minProteinCalorieShare: 0.12,
    maxProteinCalorieShare: 0.35,
    fatCalorieShare: 0.28,
    minFatGramsPerKg: 0.7,
    maxFatCalorieShare: 0.35,
  },
  GENERAL_WELLNESS: {
    proteinGramsPerKg: 1.2,
    minProteinCalorieShare: 0.12,
    maxProteinCalorieShare: 0.3,
    fatCalorieShare: 0.3,
    minFatGramsPerKg: 0.7,
    maxFatCalorieShare: 0.35,
  },
};

export const MIN_AGE_YEARS = 0;
export const ADULT_MIN_AGE_YEARS = 18;
export const MAX_AGE_YEARS = 120;
export const MIN_HEIGHT_CM = 100;
export const MAX_HEIGHT_CM = 250;
export const MIN_WEIGHT_KG = 25;
export const MAX_WEIGHT_KG = 300;
export const INFANT_MIN_HEIGHT_CM = 30;
export const INFANT_MAX_HEIGHT_CM = 130;
export const INFANT_MIN_WEIGHT_KG = 2;
export const INFANT_MAX_WEIGHT_KG = 35;
export const PEDIATRIC_MIN_HEIGHT_CM = 50;
export const PEDIATRIC_MAX_HEIGHT_CM = 250;
export const PEDIATRIC_MIN_WEIGHT_KG = 8;
export const PEDIATRIC_MAX_WEIGHT_KG = 300;

export type AdultBmiCategory =
  | "Underweight"
  | "Normal Weight"
  | "Overweight"
  | "Obesity Category";

export function calculateBmi(
  weightKg: number,
  heightCm: number,
  isAdult: boolean
): { estimatedBmi: number; bmiCategory: AdultBmiCategory | null } {
  const heightM = heightCm / 100;
  const rawBmi = weightKg / (heightM * heightM);
  const estimatedBmi = Math.round(rawBmi * 10) / 10;

  if (!isAdult) {
    // Adult WHO BMI categories do not apply to ages < 18 (requires pediatric growth percentiles)
    return { estimatedBmi, bmiCategory: null };
  }

  let bmiCategory: AdultBmiCategory;
  if (estimatedBmi < 18.5) {
    bmiCategory = "Underweight";
  } else if (estimatedBmi < 25.0) {
    bmiCategory = "Normal Weight";
  } else if (estimatedBmi < 30.0) {
    bmiCategory = "Overweight";
  } else {
    bmiCategory = "Obesity Category";
  }

  return { estimatedBmi, bmiCategory };
}

export interface AnthropometricBounds {
  minHeightCm: number;
  maxHeightCm: number;
  minWeightKg: number;
  maxWeightKg: number;
}

export function getAnthropometricBoundsForAge(
  ageYears: number
): AnthropometricBounds {
  if (ageYears < 2) {
    return {
      minHeightCm: INFANT_MIN_HEIGHT_CM,
      maxHeightCm: INFANT_MAX_HEIGHT_CM,
      minWeightKg: INFANT_MIN_WEIGHT_KG,
      maxWeightKg: INFANT_MAX_WEIGHT_KG,
    };
  }
  if (ageYears < ADULT_MIN_AGE_YEARS) {
    return {
      minHeightCm: PEDIATRIC_MIN_HEIGHT_CM,
      maxHeightCm: PEDIATRIC_MAX_HEIGHT_CM,
      minWeightKg: PEDIATRIC_MIN_WEIGHT_KG,
      maxWeightKg: PEDIATRIC_MAX_WEIGHT_KG,
    };
  }
  return {
    minHeightCm: MIN_HEIGHT_CM,
    maxHeightCm: MAX_HEIGHT_CM,
    minWeightKg: MIN_WEIGHT_KG,
    maxWeightKg: MAX_WEIGHT_KG,
  };
}

export function isEligibleForAdultNutritionCalculation(
  ageYears: number
): boolean {
  return (
    Number.isInteger(ageYears) &&
    ageYears >= ADULT_MIN_AGE_YEARS &&
    ageYears <= MAX_AGE_YEARS
  );
}

export interface SerializedNutritionEstimate {
  calculationStatus: NutritionCalculationStatusValue;
  unavailableReason: string | null;
  estimatedBmi: number | null;
  bmiCategory: string | null;
  bmrCalculationMethod: string | null;
  macroFormulaVersion: string | null;
  estimatedBmr: number | null;
  estimatedTdee: number | null;
  estimatedDailyCalories: number | null;
  dailyCalorieTargetMin: number | null;
  dailyCalorieTargetMax: number | null;
  dailyCalorieTargetDisplay: string | null;
  estimatedProteinGrams: number | null;
  proteinTargetMinGrams: number | null;
  proteinTargetMaxGrams: number | null;
  proteinTargetDisplay: string | null;
  estimatedCarbsGrams: number | null;
  estimatedFatGrams: number | null;
  macroCalories: MacroCalorieBreakdown | null;
  isMedicalPrescription: false;
  disclaimer: string;
}

export function buildSerializedNutritionEstimate(row: {
  nutritionCalculationStatus: NutritionCalculationStatusValue;
  currentWeightKg?: number | { toString(): string } | null;
  estimatedBmi?: number | { toString(): string } | null;
  bmiCategory?: string | null;
  bmrCalculationMethod: string | null;
  macroFormulaVersion: string | null;
  estimatedBmr: number | null;
  estimatedTdee: number | null;
  estimatedDailyCalories: number | null;
  estimatedProteinGrams: number | null;
  estimatedCarbsGrams: number | null;
  estimatedFatGrams: number | null;
}): SerializedNutritionEstimate {
  const estimatedBmi =
    row.estimatedBmi !== undefined && row.estimatedBmi !== null
      ? Number(row.estimatedBmi)
      : null;
  const bmiCategory = row.bmiCategory ?? null;

  if (row.nutritionCalculationStatus === "UNAVAILABLE_UNDER_18") {
    return {
      calculationStatus: "UNAVAILABLE_UNDER_18",
      unavailableReason: PEDIATRIC_NUTRITION_UNAVAILABLE_REASON,
      estimatedBmi,
      bmiCategory: null,
      bmrCalculationMethod: null,
      macroFormulaVersion: null,
      estimatedBmr: null,
      estimatedTdee: null,
      estimatedDailyCalories: null,
      dailyCalorieTargetMin: null,
      dailyCalorieTargetMax: null,
      dailyCalorieTargetDisplay: null,
      estimatedProteinGrams: null,
      proteinTargetMinGrams: null,
      proteinTargetMaxGrams: null,
      proteinTargetDisplay: null,
      estimatedCarbsGrams: null,
      estimatedFatGrams: null,
      macroCalories: null,
      isMedicalPrescription: false,
      disclaimer: PEDIATRIC_NUTRITION_DISCLAIMER,
    };
  }

  let macroCalories: MacroCalorieBreakdown | null = null;
  if (
    row.estimatedProteinGrams !== null &&
    row.estimatedCarbsGrams !== null &&
    row.estimatedFatGrams !== null
  ) {
    const protein = row.estimatedProteinGrams * CALORIES_PER_GRAM.protein;
    const carbs = row.estimatedCarbsGrams * CALORIES_PER_GRAM.carbs;
    const fat = row.estimatedFatGrams * CALORIES_PER_GRAM.fat;
    macroCalories = {
      protein,
      carbs,
      fat,
      total: protein + carbs + fat,
    };
  }

  const dailyCalorieTargetMin =
    row.estimatedTdee !== null ? Math.round(row.estimatedTdee - 100) : null;
  const dailyCalorieTargetMax =
    row.estimatedTdee !== null ? Math.round(row.estimatedTdee + 100) : null;
  const dailyCalorieTargetDisplay =
    dailyCalorieTargetMin !== null && dailyCalorieTargetMax !== null
      ? `${dailyCalorieTargetMin} – ${dailyCalorieTargetMax} kcal/day`
      : null;

  const weightKg =
    row.currentWeightKg !== undefined && row.currentWeightKg !== null
      ? Number(row.currentWeightKg)
      : null;
  const proteinTargetMinGrams =
    weightKg !== null && Number.isFinite(weightKg)
      ? Math.round(weightKg * 0.8)
      : null;
  const proteinTargetMaxGrams =
    weightKg !== null && Number.isFinite(weightKg)
      ? Math.round(weightKg * 1.0)
      : null;
  const proteinTargetDisplay =
    proteinTargetMinGrams !== null && proteinTargetMaxGrams !== null
      ? `${proteinTargetMinGrams} – ${proteinTargetMaxGrams} g/day`
      : null;

  return {
    calculationStatus: "CALCULATED",
    unavailableReason: null,
    estimatedBmi,
    bmiCategory,
    bmrCalculationMethod: row.bmrCalculationMethod,
    macroFormulaVersion: row.macroFormulaVersion,
    estimatedBmr: row.estimatedBmr,
    estimatedTdee: row.estimatedTdee,
    estimatedDailyCalories: row.estimatedDailyCalories,
    dailyCalorieTargetMin,
    dailyCalorieTargetMax,
    dailyCalorieTargetDisplay,
    estimatedProteinGrams: row.estimatedProteinGrams,
    proteinTargetMinGrams,
    proteinTargetMaxGrams,
    proteinTargetDisplay,
    estimatedCarbsGrams: row.estimatedCarbsGrams,
    estimatedFatGrams: row.estimatedFatGrams,
    macroCalories,
    isMedicalPrescription: false,
    disclaimer: NUTRITION_DISCLAIMER,
  };
}

export interface NutritionCalculationInput {
  method?: BmrCalculationMethod;
  age?: number | null;
  dateOfBirth?: Date | null;
  gender?: CalculatorGender | null;
  heightCm: number;
  currentWeightKg: number;
  activityLevel: CalculatorActivityLevel;
  /** Administrative-only field; ignored during nutrition calculations. */
  fitnessGoal?: CalculatorFitnessGoal;
  referenceDate?: Date;
}

export interface MacroCalorieBreakdown {
  protein: number;
  carbs: number;
  fat: number;
  total: number;
}

export interface NutritionCalculationResult {
  calculationStatus: "CALCULATED";
  unavailableReason: null;
  estimatedBmi: number;
  bmiCategory: AdultBmiCategory;
  method: BmrCalculationMethod;
  macroFormulaVersion: MacroFormulaVersion;
  ageUsed: number;
  activityMultiplier: number;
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
  estimatedCarbsGrams: null;
  estimatedFatGrams: null;
  macroCalories: null;
  isMedicalPrescription: false;
  disclaimer: string;
}

export type RequirementNutritionResponse =
  | (NutritionCalculationResult & { bmrCalculationMethod: string })
  | {
      calculationStatus: "UNAVAILABLE_UNDER_18";
      unavailableReason: string;
      estimatedBmi: number;
      bmiCategory: null;
      method: null;
      bmrCalculationMethod: null;
      macroFormulaVersion: null;
      ageUsed: number;
      activityMultiplier: null;
      estimatedBmr: null;
      estimatedTdee: null;
      estimatedDailyCalories: null;
      dailyCalorieTargetMin: null;
      dailyCalorieTargetMax: null;
      dailyCalorieTargetDisplay: null;
      estimatedProteinGrams: null;
      proteinTargetMinGrams: null;
      proteinTargetMaxGrams: null;
      proteinTargetDisplay: null;
      estimatedCarbsGrams: null;
      estimatedFatGrams: null;
      macroCalories: null;
      isMedicalPrescription: false;
      disclaimer: string;
    };

export interface EvaluatedRequirementNutrition {
  dbFields: {
    nutritionCalculationStatus: NutritionCalculationStatusValue;
    estimatedBmi: number | null;
    bmiCategory: string | null;
    bmrCalculationMethod: string | null;
    estimatedBmr: number | null;
    estimatedTdee: number | null;
    estimatedDailyCalories: number | null;
    estimatedProteinGrams: number | null;
    estimatedCarbsGrams: number | null;
    estimatedFatGrams: number | null;
    macroFormulaVersion: string | null;
  };
  nutritionEstimate: RequirementNutritionResponse;
}

export class NutritionValidationError extends Error {
  readonly fieldErrors: Record<string, string>;

  constructor(message: string, fieldErrors: Record<string, string>) {
    super(message);
    this.name = "NutritionValidationError";
    this.fieldErrors = fieldErrors;
  }
}

export function calculateAgeFromDateOfBirth(
  dateOfBirth: Date,
  referenceDate: Date = new Date()
): number {
  if (!(dateOfBirth instanceof Date) || Number.isNaN(dateOfBirth.getTime())) {
    throw new NutritionValidationError("Invalid date of birth.", {
      dateOfBirth: "Date of birth must be a valid date.",
    });
  }

  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth();
  const refDay = referenceDate.getUTCDate();

  const dobYear = dateOfBirth.getUTCFullYear();
  const dobMonth = dateOfBirth.getUTCMonth();
  const dobDay = dateOfBirth.getUTCDate();

  let age = refYear - dobYear;
  if (refMonth < dobMonth || (refMonth === dobMonth && refDay < dobDay)) {
    age -= 1;
  }

  return age;
}

export function calculateNutrition(
  input: NutritionCalculationInput
): NutritionCalculationResult {
  const fieldErrors: Record<string, string> = {};
  const method = input.method ?? "MIFFLIN_ST_JEOR";

  if (method !== "MIFFLIN_ST_JEOR") {
    fieldErrors.method = "Unsupported BMR calculation method.";
  }

  let ageUsed: number | undefined;
  let derivedAgeFromDob: number | undefined;

  if (input.dateOfBirth !== undefined && input.dateOfBirth !== null) {
    if (
      !(input.dateOfBirth instanceof Date) ||
      Number.isNaN(input.dateOfBirth.getTime())
    ) {
      fieldErrors.dateOfBirth = "Date of birth must be a valid date.";
    } else {
      const reference = input.referenceDate ?? new Date();
      if (input.dateOfBirth.getTime() > reference.getTime()) {
        fieldErrors.dateOfBirth = "Date of birth cannot be in the future.";
      } else {
        derivedAgeFromDob = calculateAgeFromDateOfBirth(
          input.dateOfBirth,
          reference
        );
        if (
          derivedAgeFromDob < MIN_AGE_YEARS ||
          derivedAgeFromDob > MAX_AGE_YEARS
        ) {
          fieldErrors.dateOfBirth = `Age derived from date of birth must be between ${MIN_AGE_YEARS} and ${MAX_AGE_YEARS}.`;
        } else {
          ageUsed = derivedAgeFromDob;
        }
      }
    }
  }

  if (input.age !== undefined && input.age !== null) {
    if (
      typeof input.age !== "number" ||
      !Number.isInteger(input.age) ||
      input.age < MIN_AGE_YEARS ||
      input.age > MAX_AGE_YEARS
    ) {
      fieldErrors.age = `Age must be a whole number between ${MIN_AGE_YEARS} and ${MAX_AGE_YEARS}.`;
    } else {
      if (
        derivedAgeFromDob !== undefined &&
        Math.abs(derivedAgeFromDob - input.age) > 1
      ) {
        fieldErrors.age =
          "Submitted age does not match the provided date of birth.";
      } else if (ageUsed === undefined) {
        ageUsed = input.age;
      }
    }
  }

  if (
    ageUsed === undefined &&
    !fieldErrors.age &&
    !fieldErrors.dateOfBirth
  ) {
    fieldErrors.age = "Either age or date of birth is required.";
  }

  if (
    method === "MIFFLIN_ST_JEOR" &&
    input.gender !== "MALE" &&
    input.gender !== "FEMALE"
  ) {
    fieldErrors.gender =
      "Gender (MALE or FEMALE) is required for the Mifflin-St Jeor BMR calculation.";
  }

  const bounds =
    ageUsed !== undefined
      ? getAnthropometricBoundsForAge(ageUsed)
      : {
          minHeightCm: MIN_HEIGHT_CM,
          maxHeightCm: MAX_HEIGHT_CM,
          minWeightKg: MIN_WEIGHT_KG,
          maxWeightKg: MAX_WEIGHT_KG,
        };

  if (
    typeof input.heightCm !== "number" ||
    !Number.isFinite(input.heightCm) ||
    input.heightCm < bounds.minHeightCm ||
    input.heightCm > bounds.maxHeightCm
  ) {
    fieldErrors.heightCm = `Height must be between ${bounds.minHeightCm} and ${bounds.maxHeightCm} cm.`;
  }

  if (
    typeof input.currentWeightKg !== "number" ||
    !Number.isFinite(input.currentWeightKg) ||
    input.currentWeightKg < bounds.minWeightKg ||
    input.currentWeightKg > bounds.maxWeightKg
  ) {
    fieldErrors.currentWeightKg = `Current weight must be between ${bounds.minWeightKg} and ${bounds.maxWeightKg} kg.`;
  }

  if (!(input.activityLevel in ACTIVITY_MULTIPLIERS)) {
    fieldErrors.activityLevel = "Invalid activity level.";
  }

  if (Object.keys(fieldErrors).length > 0 || ageUsed === undefined) {
    throw new NutritionValidationError(
      "Nutrition calculation input validation failed.",
      fieldErrors
    );
  }

  const genderOffset = input.gender === "MALE" ? 5 : -161;
  const bmrRaw =
    10 * input.currentWeightKg +
    6.25 * input.heightCm -
    5 * ageUsed +
    genderOffset;

  const activityMultiplier = ACTIVITY_MULTIPLIERS[input.activityLevel];
  const estimatedBmr = Math.round(bmrRaw);
  const estimatedTdee = Math.round(estimatedBmr * activityMultiplier);

  // Frontend General Wellness calculation logic (goal-neutral, independent of fitnessGoal/nutritionGoals)
  const dailyCalorieTargetMin = Math.round(estimatedTdee - 100);
  const dailyCalorieTargetMax = Math.round(estimatedTdee + 100);
  const dailyCalorieTargetDisplay = `${dailyCalorieTargetMin} – ${dailyCalorieTargetMax} kcal/day`;
  const estimatedDailyCalories = estimatedTdee;

  const proteinTargetMinGrams = Math.round(input.currentWeightKg * 0.8);
  const proteinTargetMaxGrams = Math.round(input.currentWeightKg * 1.0);
  const proteinTargetDisplay = `${proteinTargetMinGrams} – ${proteinTargetMaxGrams} g/day`;
  const estimatedProteinGrams = Math.round(input.currentWeightKg * 0.9);

  const bmi = calculateBmi(input.currentWeightKg, input.heightCm, true);

  return {
    calculationStatus: "CALCULATED",
    unavailableReason: null,
    estimatedBmi: bmi.estimatedBmi,
    bmiCategory: bmi.bmiCategory ?? "Normal Weight",
    method,
    macroFormulaVersion: MACRO_FORMULA_VERSION,
    ageUsed,
    activityMultiplier,
    estimatedBmr,
    estimatedTdee,
    estimatedDailyCalories,
    dailyCalorieTargetMin,
    dailyCalorieTargetMax,
    dailyCalorieTargetDisplay,
    estimatedProteinGrams,
    proteinTargetMinGrams,
    proteinTargetMaxGrams,
    proteinTargetDisplay,
    estimatedCarbsGrams: null,
    estimatedFatGrams: null,
    macroCalories: null,
    isMedicalPrescription: false,
    disclaimer: NUTRITION_DISCLAIMER,
  };
}

export function resolveEffectiveAge(
  input: { age?: number | null; dateOfBirth?: Date | null },
  referenceDate: Date = new Date()
): number {
  const fieldErrors: Record<string, string> = {};
  let ageUsed: number | undefined;
  let derivedAgeFromDob: number | undefined;

  if (input.dateOfBirth !== undefined && input.dateOfBirth !== null) {
    if (
      !(input.dateOfBirth instanceof Date) ||
      Number.isNaN(input.dateOfBirth.getTime())
    ) {
      fieldErrors.dateOfBirth = "Date of birth must be a valid date.";
    } else if (input.dateOfBirth.getTime() > referenceDate.getTime()) {
      fieldErrors.dateOfBirth = "Date of birth cannot be in the future.";
    } else {
      derivedAgeFromDob = calculateAgeFromDateOfBirth(
        input.dateOfBirth,
        referenceDate
      );
      if (
        derivedAgeFromDob < MIN_AGE_YEARS ||
        derivedAgeFromDob > MAX_AGE_YEARS
      ) {
        fieldErrors.dateOfBirth = `Age derived from date of birth must be between ${MIN_AGE_YEARS} and ${MAX_AGE_YEARS}.`;
      } else {
        ageUsed = derivedAgeFromDob;
      }
    }
  }

  if (input.age !== undefined && input.age !== null) {
    if (
      typeof input.age !== "number" ||
      !Number.isInteger(input.age) ||
      input.age < MIN_AGE_YEARS ||
      input.age > MAX_AGE_YEARS
    ) {
      fieldErrors.age = `Age must be a whole number between ${MIN_AGE_YEARS} and ${MAX_AGE_YEARS}.`;
    } else if (
      derivedAgeFromDob !== undefined &&
      Math.abs(derivedAgeFromDob - input.age) > 1
    ) {
      fieldErrors.age =
        "Submitted age does not match the provided date of birth.";
    } else if (ageUsed === undefined) {
      ageUsed = input.age;
    }
  }

  if (
    ageUsed === undefined &&
    !fieldErrors.age &&
    !fieldErrors.dateOfBirth
  ) {
    fieldErrors.age = "Either age or date of birth is required.";
  }

  if (Object.keys(fieldErrors).length > 0 || ageUsed === undefined) {
    throw new NutritionValidationError("Age validation failed.", fieldErrors);
  }

  return ageUsed;
}

export function evaluateRequirementNutrition(
  input: NutritionCalculationInput,
  referenceDate: Date = new Date(),
  calculator: (calcInput: NutritionCalculationInput) => NutritionCalculationResult = calculateNutrition
): EvaluatedRequirementNutrition {
  resolveEffectiveAge(
    { age: input.age, dateOfBirth: input.dateOfBirth },
    referenceDate
  );

  const calc = calculator({
    ...input,
    referenceDate,
  });

  return {
    dbFields: {
      nutritionCalculationStatus: "CALCULATED",
      estimatedBmi: calc.estimatedBmi,
      bmiCategory: calc.bmiCategory,
      bmrCalculationMethod: calc.method,
      estimatedBmr: calc.estimatedBmr,
      estimatedTdee: calc.estimatedTdee,
      estimatedDailyCalories: calc.estimatedDailyCalories,
      estimatedProteinGrams: calc.estimatedProteinGrams,
      estimatedCarbsGrams: calc.estimatedCarbsGrams,
      estimatedFatGrams: calc.estimatedFatGrams,
      macroFormulaVersion: calc.macroFormulaVersion,
    },
    nutritionEstimate: {
      ...calc,
      bmrCalculationMethod: calc.method,
    },
  };
}

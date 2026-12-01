import {
  MAX_AGE_YEARS,
  MAX_HEIGHT_CM,
  MAX_WEIGHT_KG,
  MIN_AGE_YEARS,
  MIN_HEIGHT_CM,
  MIN_WEIGHT_KG,
  calculateAgeFromDateOfBirth,
  getAnthropometricBoundsForAge,
  type CalculatorActivityLevel,
  type CalculatorFitnessGoal,
  type CalculatorGender,
} from "../services/nutrition-calculator.ts";

export type AllergySeverity = "MILD" | "MODERATE" | "SEVERE";
export type ValidatedDietaryPreference =
  | "VEGETARIAN"
  | "EGGETARIAN"
  | "NON_VEGETARIAN"
  | "VEGAN"
  | "JAIN"
  | "NO_PREFERENCE";
export type ValidatedWorkoutFrequency =
  | "NONE"
  | "OCCASIONAL"
  | "DAYS_1_2"
  | "DAYS_3_4"
  | "DAYS_5_6"
  | "DAILY";
export type ValidatedWorkoutType =
  | "NONE"
  | "STRENGTH_TRAINING"
  | "CARDIO"
  | "YOGA_PILATES"
  | "MIXED"
  | "SPORTS"
  | "WALKING"
  | "HIIT"
  | "OTHER";

export interface ValidatedAllergyItem {
  allergenId?: string;
  name?: string;
  severity?: AllergySeverity;
  notes?: string;
}

export interface ValidatedPhysicalActivityItem {
  activityName: string;
  otherDetail?: string;
}

export interface ValidatedCustomerRequirementInput {
  fullName: string;
  email: string | null;
  phone: string;
  phoneNormalized: string;
  age: number | null;
  dateOfBirth: Date | null;
  gender: CalculatorGender;
  genderIdentity: string | null;
  heightCm: number;
  currentWeightKg: number;
  deliveryArea: string | null;
  city: string | null;
  fitnessGoal: CalculatorFitnessGoal;
  nutritionGoals: string[];
  activityLevel: CalculatorActivityLevel;
  activityTimeRange: string | null;
  workoutFrequency: ValidatedWorkoutFrequency | null;
  workoutType: ValidatedWorkoutType | null;
  physicalActivities: ValidatedPhysicalActivityItem[];
  dietaryPreference: ValidatedDietaryPreference;
  specialMealPreferences: string[];
  hasAllergies: boolean | null;
  allergiesDetail: string | null;
  allergies: ValidatedAllergyItem[];
  hasMedicalConditions: boolean | null;
  medicalConditionsDetail: string | null;
  prescribedDiet: boolean | null;
  pregnantOrBreastfeeding: string | null;
  additionalNotes: string | null;
  consentAccepted: true;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; fieldErrors: Record<string, string> };

const FORBIDDEN_FIELDS: readonly string[] = [
  "targetWeight",
  "targetWeightKg",
  "target_weight",
  "target_weight_kg",
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHAR_REGEX = /^\+?[\d\s()-]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_GENDERS: readonly CalculatorGender[] = ["MALE", "FEMALE"];
const VALID_GOALS: readonly CalculatorFitnessGoal[] = [
  "FAT_LOSS",
  "MUSCLE_GAIN",
  "MAINTENANCE",
  "ENDURANCE",
  "GENERAL_WELLNESS",
];
const VALID_ACTIVITY_LEVELS: readonly CalculatorActivityLevel[] = [
  "SEDENTARY",
  "LIGHTLY_ACTIVE",
  "MODERATELY_ACTIVE",
  "VERY_ACTIVE",
  "EXTRA_ACTIVE",
];
export const VALID_DIETARY_PREFERENCES: readonly ValidatedDietaryPreference[] = [
  "VEGETARIAN",
  "EGGETARIAN",
  "NON_VEGETARIAN",
  "VEGAN",
  "JAIN",
  "NO_PREFERENCE",
];
const VALID_WORKOUT_FREQUENCIES: readonly ValidatedWorkoutFrequency[] = [
  "NONE",
  "OCCASIONAL",
  "DAYS_1_2",
  "DAYS_3_4",
  "DAYS_5_6",
  "DAILY",
];

const FITNESS_GOAL_ALIASES: Record<string, CalculatorFitnessGoal> = {
  FAT_LOSS: "FAT_LOSS",
  WEIGHT_LOSS: "FAT_LOSS",
  MUSCLE_GAIN: "MUSCLE_GAIN",
  MUSCLE_BUILDING: "MUSCLE_GAIN",
  WEIGHT_GAIN: "MUSCLE_GAIN",
  MAINTENANCE: "MAINTENANCE",
  WEIGHT_MAINTENANCE: "MAINTENANCE",
  ENDURANCE: "ENDURANCE",
  GENERAL_WELLNESS: "GENERAL_WELLNESS",
};

const ACTIVITY_LEVEL_ALIASES: Record<string, CalculatorActivityLevel> = {
  SEDENTARY: "SEDENTARY",
  LIGHTLY_ACTIVE: "LIGHTLY_ACTIVE",
  MODERATELY_ACTIVE: "MODERATELY_ACTIVE",
  VERY_ACTIVE: "VERY_ACTIVE",
  EXTRA_ACTIVE: "EXTRA_ACTIVE",
};

const DIETARY_PREFERENCE_ALIASES: Record<string, ValidatedDietaryPreference> = {
  VEGETARIAN: "VEGETARIAN",
  EGGETARIAN: "EGGETARIAN",
  NON_VEGETARIAN: "NON_VEGETARIAN",
  "NON-VEGETARIAN": "NON_VEGETARIAN",
  VEGAN: "VEGAN",
  JAIN: "JAIN",
  NO_PREFERENCE: "NO_PREFERENCE",
};

const WORKOUT_FREQUENCY_ALIASES: Record<string, ValidatedWorkoutFrequency> = {
  NONE: "NONE",
  NO_EXERCISE: "NONE",
  OCCASIONAL: "OCCASIONAL",
  ONCE_IN_A_WHILE: "OCCASIONAL",
  DAYS_1_2: "DAYS_1_2",
  "1_2_DAYS_WEEK": "DAYS_1_2",
  DAYS_3_4: "DAYS_3_4",
  "3_4_DAYS_WEEK": "DAYS_3_4",
  DAYS_5_6: "DAYS_5_6",
  "5_6_DAYS_WEEK": "DAYS_5_6",
  DAILY: "DAILY",
};

function normalizeEnumKey(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[–—/\s-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function parseYesNoBoolean(value: unknown): boolean | null | "INVALID" {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "yes" || normalized === "true") return true;
    if (normalized === "no" || normalized === "false") return false;
  }
  return "INVALID";
}

function parseOptionalString(
  value: unknown,
  maxLength: number,
  fieldKey: string,
  label: string,
  fieldErrors: Record<string, string>
): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string") {
    fieldErrors[fieldKey] = `${label} must be a text string.`;
    return null;
  }
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > maxLength) {
    fieldErrors[fieldKey] = `${label} must not exceed ${maxLength} characters.`;
    return null;
  }
  return trimmed;
}

function parseStringArray(
  value: unknown,
  fieldKey: string,
  label: string,
  maxItems: number,
  maxItemLen: number,
  fieldErrors: Record<string, string>
): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    fieldErrors[fieldKey] = `${label} must be provided as an array.`;
    return [];
  }
  if (value.length > maxItems) {
    fieldErrors[fieldKey] = `A maximum of ${maxItems} ${label.toLowerCase()} entries is allowed.`;
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  value.forEach((entry, idx) => {
    if (typeof entry !== "string") {
      fieldErrors[`${fieldKey}[${idx}]`] = `${label} entries must be text strings.`;
      return;
    }
    const trimmed = entry.trim().replace(/\s+/g, " ");
    if (trimmed.length === 0) return;
    if (trimmed.length > maxItemLen) {
      fieldErrors[`${fieldKey}[${idx}]`] = `${label} entry must not exceed ${maxItemLen} characters.`;
      return;
    }
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(trimmed);
    }
  });
  return result;
}

function deriveWorkoutTypeFromActivities(
  activities: string[]
): ValidatedWorkoutType | null {
  if (activities.length === 0) return null;
  const types = new Set<ValidatedWorkoutType>();
  for (const act of activities) {
    const lower = act.toLowerCase();
    if (
      lower.includes("don't follow any regular") ||
      lower.includes("mostly sitting")
    ) {
      types.add("NONE");
    } else if (lower.includes("walking")) {
      types.add("WALKING");
    } else if (lower.includes("gym") || lower.includes("strength")) {
      types.add("STRENGTH_TRAINING");
    } else if (lower.includes("yoga") || lower.includes("stretching")) {
      types.add("YOGA_PILATES");
    } else if (
      lower.includes("running") ||
      lower.includes("jogging") ||
      lower.includes("cycling") ||
      lower.includes("dance") ||
      lower.includes("zumba")
    ) {
      types.add("CARDIO");
    } else if (lower.includes("sports") || lower.includes("recreational")) {
      types.add("SPORTS");
    } else if (lower.includes("other")) {
      types.add("OTHER");
    } else {
      types.add("OTHER");
    }
  }
  if (types.size === 1) {
    return Array.from(types)[0];
  }
  const nonNone = Array.from(types).filter((t) => t !== "NONE");
  if (nonNone.length === 1) {
    return nonNone[0];
  }
  return "MIXED";
}
const VALID_WORKOUT_TYPES: readonly ValidatedWorkoutType[] = [
  "NONE",
  "STRENGTH_TRAINING",
  "CARDIO",
  "YOGA_PILATES",
  "MIXED",
  "SPORTS",
  "WALKING",
  "HIIT",
  "OTHER",
];
const VALID_SEVERITIES: readonly AllergySeverity[] = [
  "MILD",
  "MODERATE",
  "SEVERE",
];

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isHoneypotTriggered(body: unknown): boolean {
  if (!isPlainRecord(body)) {
    return false;
  }
  const website = body.website;
  if (website === undefined || website === null) {
    return false;
  }
  return String(website).trim().length > 0;
}

export function normalizePhoneNumber(
  raw: string
):
  | { ok: true; raw: string; normalized: string }
  | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 25) {
    return {
      ok: false,
      error: "A valid contact phone number is required.",
    };
  }

  if (
    !PHONE_CHAR_REGEX.test(trimmed) ||
    trimmed.startsWith("-") ||
    trimmed.startsWith(")") ||
    trimmed.endsWith("-") ||
    trimmed.endsWith("(") ||
    trimmed.includes("--") ||
    trimmed.includes("((") ||
    trimmed.includes("))") ||
    trimmed.includes("()")
  ) {
    return {
      ok: false,
      error: "Phone number format is invalid.",
    };
  }

  let parenDepth = 0;
  for (const ch of trimmed) {
    if (ch === "(") parenDepth += 1;
    else if (ch === ")") parenDepth -= 1;
    if (parenDepth < 0) {
      return { ok: false, error: "Phone number format is invalid." };
    }
  }
  if (parenDepth !== 0) {
    return { ok: false, error: "Phone number format is invalid." };
  }

  const digits = trimmed.replace(/\D/g, "");
  const hasLeadingPlus = trimmed.startsWith("+");

  if (hasLeadingPlus) {
    if (digits.length < 7 || digits.length > 15 || digits.startsWith("0")) {
      return {
        ok: false,
        error:
          "International phone number must contain 7 to 15 digits after '+' and a valid country code.",
      };
    }
    if (
      digits.startsWith("91") &&
      (digits.length !== 12 || !/^[6-9]/.test(digits.slice(2)))
    ) {
      return {
        ok: false,
        error: "Indian mobile numbers with +91 must have 10 digits starting with 6–9.",
      };
    }
    return { ok: true, raw: trimmed, normalized: `+${digits}` };
  }

  if (digits.startsWith("00")) {
    const intl = digits.slice(2);
    if (intl.length < 7 || intl.length > 15 || intl.startsWith("0")) {
      return {
        ok: false,
        error:
          "International phone number with 00 prefix must contain 7 to 15 digits and a valid country code.",
      };
    }
    if (
      intl.startsWith("91") &&
      (intl.length !== 12 || !/^[6-9]/.test(intl.slice(2)))
    ) {
      return {
        ok: false,
        error: "Indian mobile numbers with 0091 must have 10 digits starting with 6–9.",
      };
    }
    return { ok: true, raw: trimmed, normalized: `+${intl}` };
  }

  // India-first local/national formats when no explicit international prefix is present
  if (/^[6-9]\d{9}$/.test(digits)) {
    return { ok: true, raw: trimmed, normalized: `+91${digits}` };
  }
  if (/^0[6-9]\d{9}$/.test(digits)) {
    return { ok: true, raw: trimmed, normalized: `+91${digits.slice(1)}` };
  }
  if (/^91[6-9]\d{9}$/.test(digits)) {
    return { ok: true, raw: trimmed, normalized: `+${digits}` };
  }

  return {
    ok: false,
    error:
      "Enter a valid 10-digit Indian mobile number or an international number with country code (e.g. +1 415 555 0199).",
  };
}

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function parseIsoDateOnly(value: string): Date | null {
  if (!ISO_DATE_REGEX.test(value)) {
    return null;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function validateCustomerRequirementInput(
  body: unknown
): ValidationResult<ValidatedCustomerRequirementInput> {
  if (!isPlainRecord(body)) {
    return {
      ok: false,
      fieldErrors: { body: "Request body must be a JSON object." },
    };
  }

  const fieldErrors: Record<string, string> = {};

  for (const forbidden of FORBIDDEN_FIELDS) {
    if (forbidden in body && body[forbidden] !== undefined) {
      fieldErrors[forbidden] =
        "This field is not supported by the customer requirement form.";
    }
  }

  const fullNameRaw = body.fullName;
  let fullName = "";
  if (typeof fullNameRaw !== "string" || fullNameRaw.trim().length < 2) {
    fieldErrors.fullName = "Full name is required (minimum 2 characters).";
  } else if (fullNameRaw.trim().length > 120) {
    fieldErrors.fullName = "Full name must not exceed 120 characters.";
  } else {
    fullName = fullNameRaw.trim().replace(/\s+/g, " ");
  }

  const emailRaw = body.email;
  let email: string | null = null;
  if (emailRaw !== undefined && emailRaw !== null && emailRaw !== "") {
    if (typeof emailRaw !== "string") {
      fieldErrors.email = "A valid email address is required.";
    } else {
      const normalizedEmail = emailRaw.trim().toLowerCase();
      if (normalizedEmail.length > 0) {
        if (normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
          fieldErrors.email = "A valid email address is required.";
        } else {
          email = normalizedEmail;
        }
      }
    }
  }

  const phoneRaw = body.phone;
  let phone = "";
  let phoneNormalized = "";
  if (typeof phoneRaw !== "string") {
    fieldErrors.phone = "Contact phone number is required.";
  } else {
    const phoneCheck = normalizePhoneNumber(phoneRaw);
    if (!phoneCheck.ok) {
      fieldErrors.phone = phoneCheck.error;
    } else {
      phone = phoneCheck.raw;
      phoneNormalized = phoneCheck.normalized;
    }
  }

  let age: number | null = null;
  if (body.age !== undefined && body.age !== null && body.age !== "") {
    const parsedAge = parseFiniteNumber(body.age);
    if (
      parsedAge === null ||
      !Number.isInteger(parsedAge) ||
      parsedAge < MIN_AGE_YEARS ||
      parsedAge > MAX_AGE_YEARS
    ) {
      fieldErrors.age = `Age must be a whole number between ${MIN_AGE_YEARS} and ${MAX_AGE_YEARS}.`;
    } else {
      age = parsedAge;
    }
  }

  let dateOfBirth: Date | null = null;
  let derivedAgeFromDob: number | null = null;
  if (
    body.dateOfBirth !== undefined &&
    body.dateOfBirth !== null &&
    body.dateOfBirth !== ""
  ) {
    if (typeof body.dateOfBirth !== "string") {
      fieldErrors.dateOfBirth =
        "Date of birth must be an ISO date string (YYYY-MM-DD).";
    } else {
      const parsedDob = parseIsoDateOnly(body.dateOfBirth.trim());
      if (!parsedDob) {
        fieldErrors.dateOfBirth =
          "Date of birth must be a valid date in YYYY-MM-DD format.";
      } else {
        const now = new Date();
        if (parsedDob.getTime() > now.getTime()) {
          fieldErrors.dateOfBirth = "Date of birth cannot be in the future.";
        } else {
          const derivedAge = calculateAgeFromDateOfBirth(parsedDob, now);
          if (derivedAge < MIN_AGE_YEARS || derivedAge > MAX_AGE_YEARS) {
            fieldErrors.dateOfBirth = `Age derived from date of birth must be between ${MIN_AGE_YEARS} and ${MAX_AGE_YEARS}.`;
          } else {
            dateOfBirth = parsedDob;
            derivedAgeFromDob = derivedAge;
            if (age !== null && Math.abs(derivedAge - age) > 1) {
              fieldErrors.age =
                "Submitted age does not match the provided date of birth.";
            }
          }
        }
      }
    }
  }

  if (
    age === null &&
    dateOfBirth === null &&
    !fieldErrors.age &&
    !fieldErrors.dateOfBirth
  ) {
    fieldErrors.age = "Either age or date of birth is required.";
  }

  const effectiveAge: number | null = derivedAgeFromDob ?? age;
  const anthropometricBounds =
    effectiveAge !== null
      ? getAnthropometricBoundsForAge(effectiveAge)
      : {
          minHeightCm: MIN_HEIGHT_CM,
          maxHeightCm: MAX_HEIGHT_CM,
          minWeightKg: MIN_WEIGHT_KG,
          maxWeightKg: MAX_WEIGHT_KG,
        };

  const rawGenderInput =
    typeof body.gender === "string" ? body.gender.trim() : "";
  const genderUpper = rawGenderInput.toUpperCase();
  const metabolicSexRaw =
    typeof body.metabolicSex === "string"
      ? body.metabolicSex.trim().toUpperCase()
      : "";

  let genderIdentity: string | null = parseOptionalString(
    body.genderIdentity,
    60,
    "genderIdentity",
    "Gender identity",
    fieldErrors
  );
  if (!genderIdentity && rawGenderInput.length > 0) {
    genderIdentity = rawGenderInput;
  }

  let gender: CalculatorGender = "FEMALE";
  if (VALID_GENDERS.includes(genderUpper as CalculatorGender)) {
    gender = genderUpper as CalculatorGender;
  } else if (VALID_GENDERS.includes(metabolicSexRaw as CalculatorGender)) {
    gender = metabolicSexRaw as CalculatorGender;
  } else {
    fieldErrors.gender =
      "Gender (MALE or FEMALE) or metabolicSex (MALE or FEMALE) is required for BMR calculation.";
  }

  const heightCm = parseFiniteNumber(body.heightCm);
  if (
    heightCm === null ||
    heightCm < anthropometricBounds.minHeightCm ||
    heightCm > anthropometricBounds.maxHeightCm
  ) {
    fieldErrors.heightCm = `Height must be between ${anthropometricBounds.minHeightCm} and ${anthropometricBounds.maxHeightCm} cm.`;
  }

  const currentWeightKg = parseFiniteNumber(
    body.currentWeightKg ?? body.currentWeight
  );
  if (
    currentWeightKg === null ||
    currentWeightKg < anthropometricBounds.minWeightKg ||
    currentWeightKg > anthropometricBounds.maxWeightKg
  ) {
    fieldErrors.currentWeightKg = `Current weight must be between ${anthropometricBounds.minWeightKg} and ${anthropometricBounds.maxWeightKg} kg.`;
  }

  const deliveryArea = parseOptionalString(
    body.deliveryArea,
    160,
    "deliveryArea",
    "Delivery area",
    fieldErrors
  );
  const city = parseOptionalString(
    body.city,
    100,
    "city",
    "City",
    fieldErrors
  );
  const activityTimeRange = parseOptionalString(
    body.activityTimeRange,
    80,
    "activityTimeRange",
    "Activity time range",
    fieldErrors
  );

  const nutritionGoals = parseStringArray(
    body.nutritionGoals,
    "nutritionGoals",
    "Nutrition goals",
    20,
    120,
    fieldErrors
  );

  const fitnessGoalInput =
    typeof body.fitnessGoal === "string"
      ? normalizeEnumKey(body.fitnessGoal)
      : "";
  const mappedFitnessGoal = FITNESS_GOAL_ALIASES[fitnessGoalInput];
  let fitnessGoal: CalculatorFitnessGoal = "GENERAL_WELLNESS";
  if (mappedFitnessGoal) {
    fitnessGoal = mappedFitnessGoal;
  } else if (fitnessGoalInput === "" && nutritionGoals.length > 0) {
    fitnessGoal = "GENERAL_WELLNESS";
  } else {
    fieldErrors.fitnessGoal = `Fitness goal must be one of: ${VALID_GOALS.join(", ")}.`;
  }

  const activityLevelInput =
    typeof body.activityLevel === "string"
      ? normalizeEnumKey(body.activityLevel)
      : "";
  const activityLevel = ACTIVITY_LEVEL_ALIASES[activityLevelInput];
  if (!activityLevel) {
    fieldErrors.activityLevel = `Activity level must be one of: ${VALID_ACTIVITY_LEVELS.join(", ")}.`;
  }

  const rawDietaryInput = body.dietaryPreference ?? body.foodPreference;
  const dietaryInputKey =
    typeof rawDietaryInput === "string"
      ? normalizeEnumKey(rawDietaryInput)
      : "";
  const dietaryPreference =
    DIETARY_PREFERENCE_ALIASES[dietaryInputKey] ??
    (typeof rawDietaryInput === "string" &&
    VALID_DIETARY_PREFERENCES.includes(
      rawDietaryInput.trim().toUpperCase() as ValidatedDietaryPreference
    )
      ? (rawDietaryInput.trim().toUpperCase() as ValidatedDietaryPreference)
      : undefined);
  if (!dietaryPreference) {
    fieldErrors.dietaryPreference = `Dietary preference must be one of: ${VALID_DIETARY_PREFERENCES.join(", ")}.`;
  }

  let workoutFrequency: ValidatedWorkoutFrequency | null = null;
  if (
    body.workoutFrequency !== undefined &&
    body.workoutFrequency !== null &&
    body.workoutFrequency !== ""
  ) {
    if (typeof body.workoutFrequency !== "string") {
      fieldErrors.workoutFrequency = `Workout frequency must be one of: ${VALID_WORKOUT_FREQUENCIES.join(", ")}.`;
    } else {
      const freqKey = normalizeEnumKey(body.workoutFrequency);
      const mappedFreq = WORKOUT_FREQUENCY_ALIASES[freqKey];
      if (!mappedFreq) {
        fieldErrors.workoutFrequency = `Workout frequency must be one of: ${VALID_WORKOUT_FREQUENCIES.join(", ")}.`;
      } else {
        workoutFrequency = mappedFreq;
      }
    }
  }

  const rawPhysicalActivities = parseStringArray(
    body.physicalActivities,
    "physicalActivities",
    "Physical activities",
    20,
    120,
    fieldErrors
  );
  const physicalActivitiesOther = parseOptionalString(
    body.physicalActivitiesOther,
    200,
    "physicalActivitiesOther",
    "Other physical activities",
    fieldErrors
  );
  const physicalActivities: ValidatedPhysicalActivityItem[] =
    rawPhysicalActivities.map((act) => ({
      activityName: act,
      ...(act.toLowerCase().includes("other") && physicalActivitiesOther
        ? { otherDetail: physicalActivitiesOther }
        : {}),
    }));

  const specialMealPreferences = parseStringArray(
    body.specialMealPreferences,
    "specialMealPreferences",
    "Special meal preferences",
    20,
    120,
    fieldErrors
  );

  let workoutType: ValidatedWorkoutType | null = null;
  if (
    body.workoutType !== undefined &&
    body.workoutType !== null &&
    body.workoutType !== ""
  ) {
    if (typeof body.workoutType !== "string") {
      fieldErrors.workoutType = `Workout type must be one of: ${VALID_WORKOUT_TYPES.join(", ")}.`;
    } else {
      const workoutTypeRaw = body.workoutType.trim().toUpperCase();
      if (workoutTypeRaw.length > 0) {
        if (
          !VALID_WORKOUT_TYPES.includes(workoutTypeRaw as ValidatedWorkoutType)
        ) {
          fieldErrors.workoutType = `Workout type must be one of: ${VALID_WORKOUT_TYPES.join(", ")}.`;
        } else {
          workoutType = workoutTypeRaw as ValidatedWorkoutType;
        }
      }
    }
  } else if (rawPhysicalActivities.length > 0) {
    workoutType = deriveWorkoutTypeFromActivities(rawPhysicalActivities);
  }

  // Structured allergy validation (must not be replaced by additionalNotes)
  const allergies: ValidatedAllergyItem[] = [];
  if (body.allergies !== undefined && body.allergies !== null) {
    if (!Array.isArray(body.allergies)) {
      fieldErrors.allergies = "Allergies must be provided as an array.";
    } else if (body.allergies.length > 30) {
      fieldErrors.allergies = "A maximum of 30 allergy entries is allowed.";
    } else {
      const seenKeys = new Set<string>();
      body.allergies.forEach((entry, index) => {
        if (!isPlainRecord(entry)) {
          fieldErrors[`allergies[${index}]`] =
            "Each allergy entry must be an object.";
          return;
        }

        let allergenId: string | undefined;
        if (entry.allergenId !== undefined && entry.allergenId !== null) {
          if (
            typeof entry.allergenId !== "string" ||
            !UUID_REGEX.test(entry.allergenId.trim())
          ) {
            fieldErrors[`allergies[${index}].allergenId`] =
              "allergenId must be a valid UUID.";
            return;
          }
          allergenId = entry.allergenId.trim();
        }

        let name: string | undefined;
        if (entry.name !== undefined && entry.name !== null) {
          if (typeof entry.name !== "string") {
            fieldErrors[`allergies[${index}].name`] =
              "Allergy name must be a string.";
            return;
          }
          const trimmedName = entry.name.trim().replace(/\s+/g, " ");
          if (trimmedName.length > 100) {
            fieldErrors[`allergies[${index}].name`] =
              "Allergy name must not exceed 100 characters.";
            return;
          }
          if (trimmedName.length > 0) {
            name = trimmedName;
          }
        }

        if (!allergenId && !name) {
          fieldErrors[`allergies[${index}]`] =
            "Each allergy entry must specify allergenId or name.";
          return;
        }

        let severity: AllergySeverity | undefined;
        if (
          entry.severity !== undefined &&
          entry.severity !== null &&
          entry.severity !== ""
        ) {
          if (typeof entry.severity !== "string") {
            fieldErrors[`allergies[${index}].severity`] =
              "Severity must be MILD, MODERATE, or SEVERE.";
            return;
          }
          const normalizedSeverity = entry.severity.trim().toUpperCase();
          if (
            !VALID_SEVERITIES.includes(normalizedSeverity as AllergySeverity)
          ) {
            fieldErrors[`allergies[${index}].severity`] =
              "Severity must be MILD, MODERATE, or SEVERE.";
            return;
          }
          severity = normalizedSeverity as AllergySeverity;
        }

        let notes: string | undefined;
        if (entry.notes !== undefined && entry.notes !== null) {
          if (typeof entry.notes !== "string") {
            fieldErrors[`allergies[${index}].notes`] =
              "Allergy notes must be a string.";
            return;
          }
          const trimmedNotes = entry.notes.trim();
          if (trimmedNotes.length > 300) {
            fieldErrors[`allergies[${index}].notes`] =
              "Allergy notes must not exceed 300 characters.";
            return;
          }
          if (trimmedNotes.length > 0) {
            notes = trimmedNotes;
          }
        }

        const dedupKey = allergenId
          ? `id:${allergenId.toLowerCase()}`
          : `name:${(name ?? "").toLowerCase()}`;
        if (!seenKeys.has(dedupKey)) {
          seenKeys.add(dedupKey);
          allergies.push({ allergenId, name, severity, notes });
        }
      });
    }
  }

  const hasAllergiesParsed = parseYesNoBoolean(body.hasAllergies);
  if (hasAllergiesParsed === "INVALID") {
    fieldErrors.hasAllergies = "hasAllergies must be Yes, No, or a boolean.";
  }
  const hasAllergies =
    hasAllergiesParsed === "INVALID" ? null : hasAllergiesParsed;

  const allergiesDetail = parseOptionalString(
    body.allergiesDetail,
    1000,
    "allergiesDetail",
    "Allergies detail",
    fieldErrors
  );

  if (hasAllergies === true && allergies.length === 0 && allergiesDetail) {
    const tokens = allergiesDetail
      .split(/[,;\n]+/)
      .map((t) => t.trim().replace(/\s+/g, " "))
      .filter((t) => t.length > 0 && t.length <= 100)
      .slice(0, 30);
    const seen = new Set<string>();
    for (const token of tokens) {
      const lower = token.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        allergies.push({ name: token });
      }
    }
  } else if (hasAllergies === true && allergies.length === 0 && !allergiesDetail) {
    fieldErrors.allergiesDetail =
      "Please specify your food allergies when hasAllergies is Yes.";
  }

  const hasMedicalParsed = parseYesNoBoolean(body.hasMedicalConditions);
  if (hasMedicalParsed === "INVALID") {
    fieldErrors.hasMedicalConditions =
      "hasMedicalConditions must be Yes, No, or a boolean.";
  }
  const hasMedicalConditions =
    hasMedicalParsed === "INVALID" ? null : hasMedicalParsed;

  const medicalConditionsDetail = parseOptionalString(
    body.medicalConditionsDetail,
    1000,
    "medicalConditionsDetail",
    "Medical conditions detail",
    fieldErrors
  );

  const prescribedDietParsed = parseYesNoBoolean(body.prescribedDiet);
  if (prescribedDietParsed === "INVALID") {
    fieldErrors.prescribedDiet =
      "prescribedDiet must be Yes, No, or a boolean.";
  }
  const prescribedDiet =
    prescribedDietParsed === "INVALID" ? null : prescribedDietParsed;

  const pregnantOrBreastfeeding = parseOptionalString(
    body.pregnantOrBreastfeeding,
    80,
    "pregnantOrBreastfeeding",
    "Pregnant or breastfeeding status",
    fieldErrors
  );

  // Optional rectangular textarea: "Is there anything else you would like us to know?"
  const rawAdditionalNotes = body.additionalNotes ?? body.additionalHealthNotes;
  let additionalNotes: string | null = null;
  if (rawAdditionalNotes !== undefined && rawAdditionalNotes !== null) {
    if (typeof rawAdditionalNotes !== "string") {
      fieldErrors.additionalNotes = "Additional notes must be a text string.";
    } else {
      const trimmed = rawAdditionalNotes.trim();
      if (trimmed.length > 2000) {
        fieldErrors.additionalNotes =
          "Additional notes must not exceed 2000 characters.";
      } else if (trimmed.length > 0) {
        additionalNotes = trimmed;
      }
    }
  }

  const consentValue = body.consentAccepted ?? body.consent;
  if (consentValue !== true) {
    fieldErrors.consentAccepted =
      "Explicit consent to process your questionnaire and calculate nutrition estimates is required.";
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    heightCm === null ||
    currentWeightKg === null ||
    !activityLevel ||
    !dietaryPreference
  ) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      fullName,
      email,
      phone,
      phoneNormalized,
      age,
      dateOfBirth,
      gender,
      genderIdentity,
      heightCm: Math.round(heightCm * 100) / 100,
      currentWeightKg: Math.round(currentWeightKg * 100) / 100,
      deliveryArea,
      city,
      fitnessGoal,
      nutritionGoals,
      activityLevel,
      activityTimeRange,
      workoutFrequency,
      workoutType,
      physicalActivities,
      dietaryPreference,
      specialMealPreferences,
      hasAllergies: hasAllergies ?? (allergies.length > 0 ? true : null),
      allergiesDetail,
      allergies,
      hasMedicalConditions,
      medicalConditionsDetail,
      prescribedDiet,
      pregnantOrBreastfeeding,
      additionalNotes,
      consentAccepted: true,
    },
  };
}

export type UpdatableInterestStatus = "INTERESTED" | "NOT_INTERESTED";

export const VALID_UPDATABLE_INTEREST_STATUSES: readonly UpdatableInterestStatus[] = [
  "INTERESTED",
  "NOT_INTERESTED",
];

export interface ValidatedInterestUpdateInput {
  interestStatus: UpdatableInterestStatus;
  claimToken?: string;
}

const HEX_TOKEN_REGEX = /^[0-9a-f]{32,128}$/i;

export function isValidRequirementId(id: string): boolean {
  return UUID_REGEX.test(id);
}

export function validateRequirementInterestInput(
  body: unknown
): ValidationResult<ValidatedInterestUpdateInput> {
  if (!isPlainRecord(body)) {
    return {
      ok: false,
      fieldErrors: { body: "Request body must be a JSON object." },
    };
  }

  const fieldErrors: Record<string, string> = {};
  let interestStatus: UpdatableInterestStatus | undefined;

  if (typeof body.interestStatus !== "string" || body.interestStatus.trim().length === 0) {
    fieldErrors.interestStatus =
      "interestStatus is required and must be INTERESTED or NOT_INTERESTED.";
  } else {
    const normalized = body.interestStatus.trim().toUpperCase();
    if (normalized === "PENDING") {
      fieldErrors.interestStatus =
        "PENDING cannot be submitted. Allowed values: INTERESTED, NOT_INTERESTED.";
    } else if (
      !VALID_UPDATABLE_INTEREST_STATUSES.includes(
        normalized as UpdatableInterestStatus
      )
    ) {
      fieldErrors.interestStatus =
        "interestStatus must be INTERESTED or NOT_INTERESTED.";
    } else {
      interestStatus = normalized as UpdatableInterestStatus;
    }
  }

  let claimToken: string | undefined;
  if (
    body.claimToken !== undefined &&
    body.claimToken !== null &&
    body.claimToken !== ""
  ) {
    if (
      typeof body.claimToken !== "string" ||
      !HEX_TOKEN_REGEX.test(body.claimToken.trim())
    ) {
      fieldErrors.claimToken = "claimToken format is invalid.";
    } else {
      claimToken = body.claimToken.trim();
    }
  }

  if (Object.keys(fieldErrors).length > 0 || !interestStatus) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      interestStatus,
      ...(claimToken ? { claimToken } : {}),
    },
  };
}

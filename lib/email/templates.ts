import { NutritionCalculationStatus } from "../../app/generated/prisma/client.ts";

export interface BusinessLeadEmailAllergyRecord {
  allergenName: string;
  severity: string | null;
  notes: string | null;
}

export interface BusinessLeadEmailPhysicalActivityRecord {
  activityName: string;
  otherDetail: string | null;
}

export interface BusinessLeadEmailRequirementRecord {
  id: string;
  fullName: string;
  email: string | null;
  phone: string;
  phoneNormalized: string | null;
  age: number | null;
  dateOfBirth: Date | null;
  gender: string | null;
  genderIdentity?: string | null;
  heightCm: { toString(): string } | string | number;
  currentWeightKg: { toString(): string } | string | number;
  deliveryArea?: string | null;
  city?: string | null;
  fitnessGoal: string;
  activityLevel: string;
  activityTimeRange?: string | null;
  workoutFrequency: string | null;
  workoutType: string | null;
  dietaryPreference: string | null;
  hasAllergies?: boolean | null;
  allergiesDetail?: string | null;
  hasMedicalConditions?: boolean | null;
  medicalConditionsDetail?: string | null;
  prescribedDiet?: boolean | null;
  pregnantOrBreastfeeding?: string | null;
  additionalNotes: string | null;
  nutritionCalculationStatus: NutritionCalculationStatus;
  bmrCalculationMethod: string | null;
  estimatedBmi?: { toString(): string } | string | number | null;
  bmiCategory?: string | null;
  estimatedBmr: number | null;
  estimatedTdee: number | null;
  estimatedDailyCalories: number | null;
  estimatedProteinGrams: number | null;
  estimatedCarbsGrams: number | null;
  estimatedFatGrams: number | null;
  macroFormulaVersion: string | null;
  interestStatus: string;
  interestedAt: Date | null;
  createdAt?: Date | null;
  allergies: readonly BusinessLeadEmailAllergyRecord[];
  nutritionGoals?: ReadonlyArray<{ goalName: string }>;
  physicalActivities?: readonly BusinessLeadEmailPhysicalActivityRecord[];
  specialMealPreferences?: ReadonlyArray<{ preferenceName: string }>;
  whatsappConsent?: { status: string } | null;
}

export interface BuiltBusinessLeadEmailContent {
  subject: string;
  text: string;
  html: string;
  isPediatricUnder18: boolean;
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "/": "&#x2F;",
};

/**
 * Escapes all HTML-significant characters before embedding customer-supplied values in HTML.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"'/]/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

function sanitizeHeaderSegment(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").trim().slice(0, 80);
}

function computeDisplayAge(
  req: BusinessLeadEmailRequirementRecord,
  referenceDate: Date = new Date()
): number | null {
  if (req.age !== null) {
    return req.age;
  }
  if (!req.dateOfBirth) {
    return null;
  }
  const dob = req.dateOfBirth;
  let years = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < dob.getUTCDate())
  ) {
    years -= 1;
  }
  return years;
}

function formatOptionalValue(value: string | null | undefined, fallback = "Not provided"): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function formatAllergyLine(allergy: BusinessLeadEmailAllergyRecord): string {
  const parts = [allergy.allergenName];
  if (allergy.severity) parts.push(`severity: ${allergy.severity}`);
  if (allergy.notes) parts.push(`notes: ${allergy.notes}`);
  return parts.join(" — ");
}

function formatBooleanChoice(value: boolean | null | undefined): string {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return "Not provided";
}

function formatPhysicalActivities(
  activities: readonly BusinessLeadEmailPhysicalActivityRecord[] | undefined
): string {
  if (!activities || activities.length === 0) return "Not provided";
  return activities
    .map((item) =>
      item.otherDetail && item.otherDetail.trim().length > 0
        ? `${item.activityName} (${item.otherDetail.trim()})`
        : item.activityName
    )
    .join(", ");
}

/**
 * Builds the admin notification email (subject, plain text, and escaped HTML)
 * directly from a persisted CustomerRequirement record for both INTERESTED
 * and NOT_INTERESTED customer decisions.
 */
export function buildBusinessLeadNotificationEmail(
  req: BusinessLeadEmailRequirementRecord
): BuiltBusinessLeadEmailContent {
  const effectiveAge = computeDisplayAge(req);
  const isPediatricUnder18 =
    req.nutritionCalculationStatus === NutritionCalculationStatus.UNAVAILABLE_UNDER_18;
  const isInterested = req.interestStatus === "INTERESTED";

  const subject = isInterested
    ? "New Interested Customer – Good Plate Co."
    : "New Customer – Maybe Later – Good Plate Co.";

  const decisionLabel = isInterested
    ? "INTERESTED (I'm Interested)"
    : "NOT_INTERESTED (No, Maybe Later)";

  const headingTitle = isInterested
    ? "New Interested Customer"
    : "New Customer Assessment — Maybe Later";

  const dobText = req.dateOfBirth
    ? req.dateOfBirth.toISOString().slice(0, 10)
    : "Not provided";
  const ageText = effectiveAge !== null ? `${effectiveAge} years` : "Not provided";
  const interestedAtText = req.interestedAt
    ? req.interestedAt.toISOString()
    : "Not recorded";
  const submittedAtText = req.createdAt
    ? req.createdAt.toISOString()
    : "Not provided";
  const heightText = `${String(req.heightCm)} cm`;
  const weightText = `${String(req.currentWeightKg)} kg`;
  const bmiText =
    req.estimatedBmi !== null && req.estimatedBmi !== undefined
      ? `${String(req.estimatedBmi)} kg/m²`
      : "Not provided";
  const bmiCategoryText = formatOptionalValue(req.bmiCategory);
  const whatsappConsentText = req.whatsappConsent
    ? req.whatsappConsent.status
    : "NOT_PROVIDED";

  const nutritionGoalsText =
    req.nutritionGoals && req.nutritionGoals.length > 0
      ? req.nutritionGoals.map((g) => g.goalName).join(", ")
      : "Not provided";
  const specialMealPreferencesText =
    req.specialMealPreferences && req.specialMealPreferences.length > 0
      ? req.specialMealPreferences.map((p) => p.preferenceName).join(", ")
      : "Not provided";
  const physicalActivitiesText = formatPhysicalActivities(req.physicalActivities);

  const allergyLines =
    req.allergies.length > 0
      ? req.allergies.map(formatAllergyLine)
      : ["None reported"];

  const customerRows: Array<[string, string]> = [
    ["Requirement ID", req.id],
    ["Customer Name", req.fullName],
    ["Email Address", formatOptionalValue(req.email)],
    ["Phone (Submitted)", req.phone],
    ["Phone (Normalized)", formatOptionalValue(req.phoneNormalized, req.phone)],
    ["Age", ageText],
    ["Date of Birth", dobText],
    ["Gender", formatOptionalValue(req.gender)],
    ...(req.genderIdentity && req.genderIdentity.trim().length > 0
      ? ([["Gender Identity", req.genderIdentity.trim()]] as Array<[string, string]>)
      : []),
  ];

  const physicalRows: Array<[string, string]> = [
    ["Height", heightText],
    ["Current Weight", weightText],
    ["BMI", bmiText],
    ["BMI Category", bmiCategoryText],
    ...(isPediatricUnder18
      ? ([
          ["BMR", "Unavailable (Under 18)"],
          ["TDEE", "Unavailable (Under 18)"],
        ] as Array<[string, string]>)
      : ([
          [
            "BMR",
            req.estimatedBmr !== null ? `${req.estimatedBmr} kcal/day` : "Unavailable",
          ],
          [
            "TDEE",
            req.estimatedTdee !== null ? `${req.estimatedTdee} kcal/day` : "Unavailable",
          ],
        ] as Array<[string, string]>)),
  ];

  const nutritionRows: Array<[string, string]> = [
    ...(isPediatricUnder18
      ? ([
          [
            "Nutrition Estimate",
            "Unavailable — customer is under 18 years old. Adult BMR/TDEE/calorie/macronutrient estimates are not generated.",
          ],
        ] as Array<[string, string]>)
      : ([
          [
            "Estimated Daily Calories",
            req.estimatedDailyCalories !== null
              ? `${req.estimatedDailyCalories} kcal/day`
              : "Unavailable",
          ],
          [
            "Protein Requirement",
            req.estimatedProteinGrams !== null
              ? `${req.estimatedProteinGrams} g/day`
              : "Unavailable",
          ],
          [
            "Carbohydrates",
            req.estimatedCarbsGrams !== null
              ? `${req.estimatedCarbsGrams} g/day`
              : "Unavailable",
          ],
          [
            "Fats",
            req.estimatedFatGrams !== null
              ? `${req.estimatedFatGrams} g/day`
              : "Unavailable",
          ],
          [
            "Calculation Method",
            `${formatOptionalValue(req.bmrCalculationMethod, "N/A")} (${formatOptionalValue(req.macroFormulaVersion, "N/A")})`,
          ],
        ] as Array<[string, string]>)),
    ["Fitness Goal", req.fitnessGoal],
    ["Nutrition Goals", nutritionGoalsText],
    ["Dietary Preference", formatOptionalValue(req.dietaryPreference)],
    ["Activity Level", req.activityLevel],
    ["Activity Time Range", formatOptionalValue(req.activityTimeRange)],
    ["Workout Frequency", formatOptionalValue(req.workoutFrequency)],
    ["Workout Type", formatOptionalValue(req.workoutType)],
    ["Physical Activities", physicalActivitiesText],
    ["Special Meal Preferences", specialMealPreferencesText],
  ];

  const otherRows: Array<[string, string]> = [
    ["Delivery Area", formatOptionalValue(req.deliveryArea)],
    ["City", formatOptionalValue(req.city)],
    ["Has Allergies", formatBooleanChoice(req.hasAllergies)],
    ["Allergies Detail", formatOptionalValue(req.allergiesDetail, "None")],
    ["Medical Conditions", formatBooleanChoice(req.hasMedicalConditions)],
    ["Medical Conditions Detail", formatOptionalValue(req.medicalConditionsDetail, "None")],
    ["Prescribed Diet", formatBooleanChoice(req.prescribedDiet)],
    ...(req.pregnantOrBreastfeeding && req.pregnantOrBreastfeeding.trim().length > 0
      ? ([["Pregnancy / Breastfeeding", req.pregnantOrBreastfeeding.trim()]] as Array<
          [string, string]
        >)
      : []),
    ["Additional Notes", formatOptionalValue(req.additionalNotes, "None")],
    ["WhatsApp Consent Status", whatsappConsentText],
    ["Customer Final Decision", decisionLabel],
    ["Decision Timestamp (UTC)", interestedAtText],
    ["Assessment Submitted At (UTC)", submittedAtText],
  ];

  const text = [
    `${headingTitle} — Good Plate Co.`,
    `Decision: ${decisionLabel}`,
    "",
    "Customer Details:",
    ...customerRows.map(([label, value]) => `- ${label}: ${value}`),
    "",
    "Physical Details:",
    ...physicalRows.map(([label, value]) => `- ${label}: ${value}`),
    "",
    "Nutrition & Routine:",
    ...nutritionRows.map(([label, value]) => `- ${label}: ${value}`),
    "",
    "Other Assessment Information:",
    ...otherRows.map(([label, value]) => `- ${label}: ${value}`),
    "- Structured Allergies:",
    ...allergyLines.map((line) => `  * ${line}`),
  ].join("\n");

  const renderHtmlTableRows = (rows: ReadonlyArray<[string, string]>): string =>
    rows
      .map(
        ([label, value]) =>
          `<tr><th align="left" style="padding:8px 12px;border:1px solid #e8d6bd;background:#fff9f0;color:#18181b;width:36%;vertical-align:top;">${escapeHtml(label)}</th><td style="padding:8px 12px;border:1px solid #e8d6bd;color:#27272a;vertical-align:top;">${escapeHtml(value)}</td></tr>`
      )
      .join("");

  const allergiesHtml = allergyLines
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join("");

  const badgeBg = isInterested ? "#ecfdf5" : "#fff7ed";
  const badgeColor = isInterested ? "#065f46" : "#9a3412";
  const badgeBorder = isInterested ? "#a7f3d0" : "#fed7aa";

  const html = [
    "<!DOCTYPE html>",
    "<html><body style=\"margin:0;padding:16px;background:#fff9f0;font-family:Arial,Helvetica,sans-serif;color:#18181b;\">",
    '<div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e8d6bd;border-radius:12px;padding:20px;">',
    `<div style="display:inline-block;padding:6px 12px;border-radius:999px;background:${badgeBg};color:${badgeColor};border:1px solid ${badgeBorder};font-size:12px;font-weight:bold;margin-bottom:10px;">${escapeHtml(decisionLabel)}</div>`,
    `<h2 style="margin:6px 0 16px 0;font-size:20px;color:#18181b;">${escapeHtml(headingTitle)}</h2>`,
    '<h3 style="margin:18px 0 8px 0;font-size:15px;color:#c96a32;">Customer Details</h3>',
    '<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:13px;">',
    renderHtmlTableRows(customerRows),
    "</table>",
    '<h3 style="margin:18px 0 8px 0;font-size:15px;color:#c96a32;">Physical Details</h3>',
    '<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:13px;">',
    renderHtmlTableRows(physicalRows),
    "</table>",
    '<h3 style="margin:18px 0 8px 0;font-size:15px;color:#c96a32;">Nutrition &amp; Routine</h3>',
    '<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:13px;">',
    renderHtmlTableRows(nutritionRows),
    "</table>",
    '<h3 style="margin:18px 0 8px 0;font-size:15px;color:#c96a32;">Other Assessment Information</h3>',
    '<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:13px;">',
    renderHtmlTableRows(otherRows),
    `<tr><th align="left" style="padding:8px 12px;border:1px solid #e8d6bd;background:#fff9f0;color:#18181b;width:36%;vertical-align:top;">Structured Allergies</th><td style="padding:8px 12px;border:1px solid #e8d6bd;color:#27272a;"><ul style="margin:0;padding-left:18px;">${allergiesHtml}</ul></td></tr>`,
    "</table>",
    "</div>",
    "</body></html>",
  ].join("");

  return {
    subject,
    text,
    html,
    isPediatricUnder18,
  };
}

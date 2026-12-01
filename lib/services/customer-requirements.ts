import crypto from "node:crypto";
import {
  InterestStatus,
  NutritionCalculationStatus,
  Prisma,
} from "../../app/generated/prisma/client";
import { prisma } from "../prisma";
import {
  authorizeRequirementActorForRecord,
  validateRequirementActorPreCheck,
} from "../auth/requirement-actor.ts";
import {
  generateOpaqueToken,
  hashToken,
  type AuthenticatedContext,
  type RequirementClaimCookiePayload,
} from "../auth/session";
import type {
  UpdatableInterestStatus,
  ValidatedCustomerRequirementInput,
} from "../validation/customer-requirement.ts";
import {
  buildSerializedNutritionEstimate,
  calculateNutrition,
  evaluateRequirementNutrition,
  type CalculatorActivityLevel,
  type CalculatorFitnessGoal,
  type CalculatorGender,
  type NutritionCalculationInput,
  type NutritionCalculationResult,
  type RequirementNutritionResponse,
  type SerializedNutritionEstimate,
} from "./nutrition-calculator.ts";

export const CUSTOMER_REQUIREMENT_INCLUDE = {
  allergies: {
    orderBy: { createdAt: "asc" as const },
    include: {
      allergen: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
  nutritionGoals: {
    orderBy: { createdAt: "asc" as const },
    select: {
      goalName: true,
    },
  },
  physicalActivities: {
    orderBy: { createdAt: "asc" as const },
    select: {
      activityName: true,
      otherDetail: true,
    },
  },
  specialMealPreferences: {
    orderBy: { createdAt: "asc" as const },
    select: {
      preferenceName: true,
    },
  },
  whatsappConsent: {
    select: {
      status: true,
    },
  },
} as const;

export type CustomerRequirementWithAllergies =
  Prisma.CustomerRequirementGetPayload<{
    include: typeof CUSTOMER_REQUIREMENT_INCLUDE;
  }>;

export interface SerializedCustomerRequirement {
  id: string;
  userId: string | null;
  fullName: string;
  email: string | null;
  phone: string;
  phoneNormalized: string | null;
  age: number | null;
  dateOfBirth: string | null;
  gender: string | null;
  genderIdentity: string | null;
  heightCm: number;
  currentWeightKg: number;
  deliveryArea: string | null;
  city: string | null;
  fitnessGoal: string;
  nutritionGoals: string[];
  activityLevel: string;
  activityTimeRange: string | null;
  workoutFrequency: string | null;
  workoutType: string | null;
  physicalActivities: Array<{
    activityName: string;
    otherDetail: string | null;
  }>;
  dietaryPreference: string | null;
  specialMealPreferences: string[];
  hasAllergies: boolean | null;
  allergiesDetail: string | null;
  allergies: Array<{
    id: string;
    allergenId: string | null;
    name: string;
    severity: string | null;
    notes: string | null;
  }>;
  hasMedicalConditions: boolean | null;
  medicalConditionsDetail: string | null;
  prescribedDiet: boolean | null;
  pregnantOrBreastfeeding: string | null;
  additionalNotes: string | null;
  nutritionEstimate: SerializedNutritionEstimate;
  interestStatus: string;
  interestedAt: string | null;
  whatsAppConsent: {
    status: "GRANTED" | "REVOKED";
  } | null;
  consentAcceptedAt: string | null;
  linkedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export class RequirementServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "RequirementServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function serializeCustomerRequirement(
  req: CustomerRequirementWithAllergies
): SerializedCustomerRequirement {
  return {
    id: req.id,
    userId: req.userId,
    fullName: req.fullName,
    email: req.email,
    phone: req.phone,
    phoneNormalized: req.phoneNormalized,
    age: req.age,
    dateOfBirth: req.dateOfBirth
      ? req.dateOfBirth.toISOString().slice(0, 10)
      : null,
    gender: req.gender,
    genderIdentity: req.genderIdentity,
    heightCm: Number(req.heightCm),
    currentWeightKg: Number(req.currentWeightKg),
    deliveryArea: req.deliveryArea,
    city: req.city,
    fitnessGoal: req.fitnessGoal,
    nutritionGoals: req.nutritionGoals.map((g) => g.goalName),
    activityLevel: req.activityLevel,
    activityTimeRange: req.activityTimeRange,
    workoutFrequency: req.workoutFrequency,
    workoutType: req.workoutType,
    physicalActivities: req.physicalActivities.map((p) => ({
      activityName: p.activityName,
      otherDetail: p.otherDetail,
    })),
    dietaryPreference: req.dietaryPreference,
    specialMealPreferences: req.specialMealPreferences.map(
      (m) => m.preferenceName
    ),
    hasAllergies: req.hasAllergies,
    allergiesDetail: req.allergiesDetail,
    allergies: req.allergies.map((a) => ({
      id: a.id,
      allergenId: a.allergenId,
      name: a.allergen?.name ?? a.allergenName,
      severity: a.severity,
      notes: a.notes,
    })),
    hasMedicalConditions: req.hasMedicalConditions,
    medicalConditionsDetail: req.medicalConditionsDetail,
    prescribedDiet: req.prescribedDiet,
    pregnantOrBreastfeeding: req.pregnantOrBreastfeeding,
    additionalNotes: req.additionalNotes,
    nutritionEstimate: buildSerializedNutritionEstimate(req),
    interestStatus: req.interestStatus,
    interestedAt: req.interestedAt ? req.interestedAt.toISOString() : null,
    whatsAppConsent: req.whatsappConsent
      ? { status: req.whatsappConsent.status }
      : null,
    consentAcceptedAt: req.consentAcceptedAt
      ? req.consentAcceptedAt.toISOString()
      : null,
    linkedAt: req.linkedAt ? req.linkedAt.toISOString() : null,
    createdAt: req.createdAt.toISOString(),
    updatedAt: req.updatedAt.toISOString(),
  };
}

interface ResolvedAllergy {
  allergenId: string | null;
  allergenName: string;
  severity: string | null;
  notes: string | null;
}

async function resolveStructuredAllergies(
  tx: Prisma.TransactionClient,
  items: ValidatedCustomerRequirementInput["allergies"]
): Promise<ResolvedAllergy[]> {
  if (items.length === 0) {
    return [];
  }

  const allExisting = await tx.allergen.findMany({
    select: { id: true, name: true },
  });
  const byId = new Map(allExisting.map((a) => [a.id, a]));
  const byLowerName = new Map(
    allExisting.map((a) => [a.name.toLowerCase(), a])
  );

  const resolved: ResolvedAllergy[] = [];
  const seenAllergenIds = new Set<string>();
  const seenLowerNames = new Set<string>();

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    let matched = item.allergenId ? byId.get(item.allergenId) : undefined;

    if (item.allergenId && !matched) {
      throw new RequirementServiceError(
        400,
        "INVALID_ALLERGEN",
        "One or more selected allergen IDs do not exist.",
        {
          fieldErrors: {
            [`allergies[${i}].allergenId`]: "Unknown allergenId.",
          },
        }
      );
    }

    if (!matched && item.name) {
      matched = byLowerName.get(item.name.toLowerCase());
    }

    if (matched) {
      const lowerMatchedName = matched.name.toLowerCase();
      if (
        seenAllergenIds.has(matched.id) ||
        seenLowerNames.has(lowerMatchedName)
      ) {
        continue;
      }
      seenAllergenIds.add(matched.id);
      seenLowerNames.add(lowerMatchedName);

      resolved.push({
        allergenId: matched.id,
        allergenName: matched.name,
        severity: item.severity ?? null,
        notes: item.notes ?? null,
      });
      continue;
    }

    if (item.name) {
      const lowerName = item.name.toLowerCase();
      if (seenLowerNames.has(lowerName)) {
        continue;
      }
      seenLowerNames.add(lowerName);

      // Custom free-text allergies remain isolated on CustomerRequirementAllergy (allergenId = null)
      resolved.push({
        allergenId: null,
        allergenName: item.name,
        severity: item.severity ?? null,
        notes: item.notes ?? null,
      });
    }
  }

  return resolved;
}

export async function syncRequirementAllergiesToUser(
  tx: Prisma.TransactionClient,
  userId: string,
  allergies: Array<{
    allergenId: string | null;
    severity: string | null;
    notes: string | null;
  }>
): Promise<void> {
  for (const allergy of allergies) {
    if (!allergy.allergenId) continue;

    await tx.customerAllergy.upsert({
      where: {
        userId_allergenId: {
          userId,
          allergenId: allergy.allergenId,
        },
      },
      update: {
        ...(allergy.severity !== null ? { severity: allergy.severity } : {}),
        ...(allergy.notes !== null ? { notes: allergy.notes } : {}),
      },
      create: {
        userId,
        allergenId: allergy.allergenId,
        severity: allergy.severity,
        notes: allergy.notes,
      },
    });
  }
}

const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const DUPLICATE_WINDOW_MS = 60 * 1000;
const MAX_IDEMPOTENCY_ENTRIES = 1000;
const MAX_CLAIM_RECOVERIES = 3;

interface IdempotencyEntry {
  requirementId: string;
  fingerprint: string;
  clientIp: string;
  expiresAt: number;
  recoveryCount: number;
}

interface InFlightIdempotencyEntry {
  fingerprint: string;
  clientIp: string;
  promise: Promise<{
    requirement: SerializedCustomerRequirement;
    nutritionEstimate: RequirementNutritionResponse;
    rawClaimToken: string | null;
  }>;
}

const globalForIdempotency = globalThis as unknown as {
  __maushuuRequirementIdempotency?: Map<string, IdempotencyEntry>;
  __maushuuRequirementInFlight?: Map<string, InFlightIdempotencyEntry>;
};

const idempotencyStore =
  globalForIdempotency.__maushuuRequirementIdempotency ??
  (globalForIdempotency.__maushuuRequirementIdempotency = new Map<
    string,
    IdempotencyEntry
  >());

const inFlightStore =
  globalForIdempotency.__maushuuRequirementInFlight ??
  (globalForIdempotency.__maushuuRequirementInFlight = new Map<
    string,
    InFlightIdempotencyEntry
  >());

export function resetIdempotencyStoreForTests(): void {
  idempotencyStore.clear();
  inFlightStore.clear();
}

function timingSafeHashEqual(hashA: string, hashB: string): boolean {
  const bufA = Buffer.from(hashA, "utf8");
  const bufB = Buffer.from(hashB, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function pruneIdempotencyStore(now: number): void {
  if (idempotencyStore.size === 0) return;
  for (const [key, entry] of idempotencyStore.entries()) {
    if (entry.expiresAt <= now) {
      idempotencyStore.delete(key);
    }
  }
  if (idempotencyStore.size > MAX_IDEMPOTENCY_ENTRIES) {
    const excess = idempotencyStore.size - MAX_IDEMPOTENCY_ENTRIES;
    let removed = 0;
    for (const key of idempotencyStore.keys()) {
      idempotencyStore.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function canonicalAllergiesKey(
  allergies: Array<{
    allergenId?: string | null;
    name?: string | null;
    severity?: string | null;
    notes?: string | null;
  }>
): string {
  return allergies
    .map((a) => ({
      id: a.allergenId ?? "",
      name: (a.name ?? "").trim().toLowerCase(),
      severity: a.severity ?? "",
      notes: (a.notes ?? "").trim(),
    }))
    .sort((a, b) =>
      `${a.id}:${a.name}`.localeCompare(`${b.id}:${b.name}`)
    )
    .map((a) => `${a.id}|${a.name}|${a.severity}|${a.notes}`)
    .join(";");
}

function computeSubmissionFingerprint(
  input: ValidatedCustomerRequirementInput,
  authenticatedUserId: string | null
): string {
  const canonical = JSON.stringify({
    userId: authenticatedUserId,
    fullName: input.fullName,
    email: input.email,
    phoneNormalized: input.phoneNormalized,
    age: input.age,
    dateOfBirth: input.dateOfBirth
      ? input.dateOfBirth.toISOString().slice(0, 10)
      : null,
    gender: input.gender,
    genderIdentity: input.genderIdentity,
    heightCm: input.heightCm.toFixed(2),
    currentWeightKg: input.currentWeightKg.toFixed(2),
    deliveryArea: input.deliveryArea,
    city: input.city,
    fitnessGoal: input.fitnessGoal,
    nutritionGoals: input.nutritionGoals,
    activityLevel: input.activityLevel,
    activityTimeRange: input.activityTimeRange,
    workoutFrequency: input.workoutFrequency,
    workoutType: input.workoutType,
    physicalActivities: input.physicalActivities,
    dietaryPreference: input.dietaryPreference,
    specialMealPreferences: input.specialMealPreferences,
    hasAllergies: input.hasAllergies,
    allergiesDetail: input.allergiesDetail,
    hasMedicalConditions: input.hasMedicalConditions,
    medicalConditionsDetail: input.medicalConditionsDetail,
    prescribedDiet: input.prescribedDiet,
    pregnantOrBreastfeeding: input.pregnantOrBreastfeeding,
    additionalNotes: input.additionalNotes,
    allergies: canonicalAllergiesKey(input.allergies),
  });
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
}

function doesRecordMatchInput(
  record: CustomerRequirementWithAllergies,
  input: ValidatedCustomerRequirementInput,
  resolvedAllergies: ResolvedAllergy[]
): boolean {
  const recordDob = record.dateOfBirth
    ? record.dateOfBirth.toISOString().slice(0, 10)
    : null;
  const inputDob = input.dateOfBirth
    ? input.dateOfBirth.toISOString().slice(0, 10)
    : null;

  const recordAllergiesKey = canonicalAllergiesKey(
    record.allergies.map((a) => ({
      allergenId: a.allergenId,
      name: a.allergen?.name ?? a.allergenName,
      severity: a.severity,
      notes: a.notes,
    }))
  );
  const inputAllergiesKey = canonicalAllergiesKey(
    resolvedAllergies.map((a) => ({
      allergenId: a.allergenId,
      name: a.allergenName,
      severity: a.severity,
      notes: a.notes,
    }))
  );

  return (
    record.fullName === input.fullName &&
    (record.email?.toLowerCase() ?? null) === input.email &&
    record.phoneNormalized === input.phoneNormalized &&
    record.age === input.age &&
    recordDob === inputDob &&
    record.gender === input.gender &&
    record.genderIdentity === input.genderIdentity &&
    Number(record.heightCm).toFixed(2) === input.heightCm.toFixed(2) &&
    Number(record.currentWeightKg).toFixed(2) ===
      input.currentWeightKg.toFixed(2) &&
    record.deliveryArea === input.deliveryArea &&
    record.city === input.city &&
    record.fitnessGoal === input.fitnessGoal &&
    JSON.stringify(record.nutritionGoals.map((g) => g.goalName)) ===
      JSON.stringify(input.nutritionGoals) &&
    record.activityLevel === input.activityLevel &&
    record.activityTimeRange === input.activityTimeRange &&
    record.workoutFrequency === input.workoutFrequency &&
    record.workoutType === input.workoutType &&
    JSON.stringify(
      record.physicalActivities.map((p) => ({
        activityName: p.activityName,
        ...(p.otherDetail ? { otherDetail: p.otherDetail } : {}),
      }))
    ) === JSON.stringify(input.physicalActivities) &&
    record.dietaryPreference === input.dietaryPreference &&
    JSON.stringify(record.specialMealPreferences.map((m) => m.preferenceName)) ===
      JSON.stringify(input.specialMealPreferences) &&
    record.hasAllergies === input.hasAllergies &&
    record.allergiesDetail === input.allergiesDetail &&
    record.hasMedicalConditions === input.hasMedicalConditions &&
    record.medicalConditionsDetail === input.medicalConditionsDetail &&
    record.prescribedDiet === input.prescribedDiet &&
    record.pregnantOrBreastfeeding === input.pregnantOrBreastfeeding &&
    record.additionalNotes === input.additionalNotes &&
    recordAllergiesKey === inputAllergiesKey
  );
}

export async function createCustomerRequirement(
  input: ValidatedCustomerRequirementInput,
  authenticatedUserId?: string | null,
  options?: {
    idempotencyKey?: string | null;
    clientIp?: string | null;
    cookieClaim?: RequirementClaimCookiePayload | null;
    nutritionCalculator?: (
      calcInput: NutritionCalculationInput
    ) => NutritionCalculationResult;
  }
): Promise<{
  requirement: SerializedCustomerRequirement;
  nutritionEstimate: RequirementNutritionResponse;
  rawClaimToken: string | null;
  isDuplicate: boolean;
}> {
  const now = new Date();
  const evaluation = evaluateRequirementNutrition(
    {
      method: "MIFFLIN_ST_JEOR",
      age: input.age,
      dateOfBirth: input.dateOfBirth,
      gender: input.gender as CalculatorGender,
      heightCm: input.heightCm,
      currentWeightKg: input.currentWeightKg,
      activityLevel: input.activityLevel as CalculatorActivityLevel,
      fitnessGoal: input.fitnessGoal as CalculatorFitnessGoal,
    },
    now,
    options?.nutritionCalculator ?? calculateNutrition
  );
  const { nutritionEstimate, dbFields } = evaluation;

  const nowMs = now.getTime();
  const normalizedUserId = authenticatedUserId ?? null;
  const idempotencyKey = options?.idempotencyKey?.trim() || null;
  const clientIp = options?.clientIp?.trim() || "local";
  const fingerprint = computeSubmissionFingerprint(input, normalizedUserId);

  pruneIdempotencyStore(nowMs);

  const cacheKey = idempotencyKey
    ? `${normalizedUserId ?? "anon"}:${idempotencyKey}`
    : null;

  if (cacheKey) {
    // 1. Coalesce concurrent in-flight retries with the same Idempotency-Key
    const inFlight = inFlightStore.get(cacheKey);
    if (inFlight) {
      if (
        inFlight.fingerprint !== fingerprint ||
        inFlight.clientIp !== clientIp
      ) {
        throw new RequirementServiceError(
          409,
          "IDEMPOTENCY_KEY_CONFLICT",
          "This Idempotency-Key was already used with a different questionnaire payload."
        );
      }

      const shared = await inFlight.promise;
      return {
        requirement: shared.requirement,
        nutritionEstimate: shared.nutritionEstimate,
        rawClaimToken: shared.rawClaimToken,
        isDuplicate: true,
      };
    }

    // 2. Check completed cached idempotency entry (and recover claim token if response was dropped)
    const cached = idempotencyStore.get(cacheKey);
    if (cached && cached.expiresAt > nowMs) {
      if (cached.fingerprint !== fingerprint || cached.clientIp !== clientIp) {
        throw new RequirementServiceError(
          409,
          "IDEMPOTENCY_KEY_CONFLICT",
          "This Idempotency-Key was already used with a different questionnaire payload."
        );
      }

      const existing = await prisma.customerRequirement.findUnique({
        where: { id: cached.requirementId },
        include: CUSTOMER_REQUIREMENT_INCLUDE,
      });
      if (existing) {
        const hasValidCookie = Boolean(
          options?.cookieClaim &&
            options.cookieClaim.requirementId === existing.id &&
            existing.claimTokenHash !== null &&
            timingSafeHashEqual(
              hashToken(options.cookieClaim.claimToken),
              existing.claimTokenHash
            )
        );

        let recoveredToken: string | null = null;
        if (
          !hasValidCookie &&
          existing.userId === null &&
          existing.interestStatus === InterestStatus.PENDING &&
          cached.recoveryCount < MAX_CLAIM_RECOVERIES
        ) {
          const rotatedRawToken = generateOpaqueToken();
          const rotatedHash = hashToken(rotatedRawToken);
          const rotated = await prisma.customerRequirement.updateMany({
            where: {
              id: existing.id,
              userId: null,
              interestStatus: InterestStatus.PENDING,
            },
            data: {
              claimTokenHash: rotatedHash,
            },
          });
          if (rotated.count === 1) {
            cached.recoveryCount += 1;
            recoveredToken = rotatedRawToken;
          }
        }

        return {
          requirement: serializeCustomerRequirement(existing),
          nutritionEstimate,
          rawClaimToken: recoveredToken,
          isDuplicate: true,
        };
      }
    }
  }

  const executeCreation = async (): Promise<{
    requirement: SerializedCustomerRequirement;
    nutritionEstimate: RequirementNutritionResponse;
    rawClaimToken: string | null;
    isDuplicate: boolean;
  }> => {
    const isAuthenticated = Boolean(normalizedUserId);
    const rawClaimToken = isAuthenticated ? null : generateOpaqueToken();
    const claimTokenHash = rawClaimToken ? hashToken(rawClaimToken) : null;

    const txResult = await prisma.$transaction(async (tx) => {
      const resolvedAllergies = await resolveStructuredAllergies(
        tx,
        input.allergies
      );

      // Short-window accidental double-submit check (exact same payload within 60s)
      const windowStart = new Date(nowMs - DUPLICATE_WINDOW_MS);
      const recentSubmissions = await tx.customerRequirement.findMany({
        where: {
          phoneNormalized: input.phoneNormalized,
          userId: normalizedUserId,
          createdAt: { gte: windowStart },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: CUSTOMER_REQUIREMENT_INCLUDE,
      });

      const duplicateMatch = recentSubmissions.find((candidate) =>
        doesRecordMatchInput(candidate, input, resolvedAllergies)
      );
      if (duplicateMatch) {
        return { record: duplicateMatch, isDuplicate: true };
      }

      const req = await tx.customerRequirement.create({
        data: {
          userId: normalizedUserId,
          claimTokenHash,
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
          phoneNormalized: input.phoneNormalized,
          age: input.age,
          dateOfBirth: input.dateOfBirth,
          gender: input.gender,
          genderIdentity: input.genderIdentity,
          heightCm: new Prisma.Decimal(input.heightCm.toFixed(2)),
          currentWeightKg: new Prisma.Decimal(input.currentWeightKg.toFixed(2)),
          deliveryArea: input.deliveryArea,
          city: input.city,
          fitnessGoal: input.fitnessGoal,
          activityLevel: input.activityLevel,
          activityTimeRange: input.activityTimeRange,
          workoutFrequency: input.workoutFrequency,
          workoutType: input.workoutType,
          dietaryPreference: input.dietaryPreference,
          hasAllergies: input.hasAllergies,
          allergiesDetail: input.allergiesDetail,
          hasMedicalConditions: input.hasMedicalConditions,
          medicalConditionsDetail: input.medicalConditionsDetail,
          prescribedDiet: input.prescribedDiet,
          pregnantOrBreastfeeding: input.pregnantOrBreastfeeding,
          additionalNotes: input.additionalNotes,
          nutritionCalculationStatus:
            NutritionCalculationStatus[dbFields.nutritionCalculationStatus],
          estimatedBmi:
            dbFields.estimatedBmi !== null
              ? new Prisma.Decimal(dbFields.estimatedBmi.toFixed(1))
              : null,
          bmiCategory: dbFields.bmiCategory,
          bmrCalculationMethod: dbFields.bmrCalculationMethod,
          estimatedBmr: dbFields.estimatedBmr,
          estimatedTdee: dbFields.estimatedTdee,
          estimatedDailyCalories: dbFields.estimatedDailyCalories,
          estimatedProteinGrams: dbFields.estimatedProteinGrams,
          estimatedCarbsGrams: dbFields.estimatedCarbsGrams,
          estimatedFatGrams: dbFields.estimatedFatGrams,
          macroFormulaVersion: dbFields.macroFormulaVersion,
          interestStatus: InterestStatus.PENDING,
          interestedAt: null,
          consentAcceptedAt: now,
          linkedAt: isAuthenticated ? now : null,
          allergies:
            resolvedAllergies.length > 0
              ? {
                  create: resolvedAllergies.map((a) => ({
                    allergenId: a.allergenId,
                    allergenName: a.allergenName,
                    severity: a.severity,
                    notes: a.notes,
                  })),
                }
              : undefined,
          nutritionGoals:
            input.nutritionGoals.length > 0
              ? {
                  create: input.nutritionGoals.map((goalName) => ({
                    goalName,
                  })),
                }
              : undefined,
          physicalActivities:
            input.physicalActivities.length > 0
              ? {
                  create: input.physicalActivities.map((p) => ({
                    activityName: p.activityName,
                    otherDetail: p.otherDetail ?? null,
                  })),
                }
              : undefined,
          specialMealPreferences:
            input.specialMealPreferences.length > 0
              ? {
                  create: input.specialMealPreferences.map((preferenceName) => ({
                    preferenceName,
                  })),
                }
              : undefined,
        },
        include: CUSTOMER_REQUIREMENT_INCLUDE,
      });

      if (normalizedUserId && resolvedAllergies.length > 0) {
        await syncRequirementAllergiesToUser(
          tx,
          normalizedUserId,
          resolvedAllergies
        );
      }

      return { record: req, isDuplicate: false };
    });

    const activeToken = txResult.isDuplicate ? null : rawClaimToken;

    if (cacheKey) {
      idempotencyStore.set(cacheKey, {
        requirementId: txResult.record.id,
        fingerprint,
        clientIp,
        expiresAt: nowMs + IDEMPOTENCY_TTL_MS,
        recoveryCount: 0,
      });
    }

    return {
      requirement: serializeCustomerRequirement(txResult.record),
      nutritionEstimate,
      rawClaimToken: activeToken,
      isDuplicate: txResult.isDuplicate,
    };
  };

  if (!cacheKey) {
    return executeCreation();
  }

  const workPromise = executeCreation();
  inFlightStore.set(cacheKey, {
    fingerprint,
    clientIp,
    promise: workPromise,
  });

  try {
    return await workPromise;
  } finally {
    inFlightStore.delete(cacheKey);
  }
}

const UNIFORM_LINK_ERROR_MESSAGE =
  "You are not authorized to link this requirement.";

function createUniformLinkAuthError(): RequirementServiceError {
  return new RequirementServiceError(
    403,
    "INVALID_REQUIREMENT_CLAIM",
    UNIFORM_LINK_ERROR_MESSAGE
  );
}

export async function prevalidateExplicitRequirementClaim(params: {
  requirementId?: string;
  claimToken?: string;
  cookieClaim?: RequirementClaimCookiePayload | null;
}): Promise<void> {
  const { requirementId, claimToken, cookieClaim } = params;
  if (!requirementId && !claimToken) return;

  if (claimToken) {
    const tokenHash = hashToken(claimToken);
    const req = await prisma.customerRequirement.findUnique({
      where: { claimTokenHash: tokenHash },
      select: { id: true, userId: true, claimTokenHash: true },
    });

    if (
      !req ||
      req.userId !== null ||
      !req.claimTokenHash ||
      !timingSafeHashEqual(tokenHash, req.claimTokenHash) ||
      (requirementId && req.id !== requirementId)
    ) {
      throw createUniformLinkAuthError();
    }
    return;
  }

  if (requirementId) {
    if (!cookieClaim || cookieClaim.requirementId !== requirementId) {
      throw createUniformLinkAuthError();
    }
    const cookieHash = hashToken(cookieClaim.claimToken);
    const req = await prisma.customerRequirement.findUnique({
      where: { id: requirementId },
      select: { id: true, userId: true, claimTokenHash: true },
    });
    if (
      !req ||
      req.userId !== null ||
      !req.claimTokenHash ||
      !timingSafeHashEqual(cookieHash, req.claimTokenHash)
    ) {
      throw createUniformLinkAuthError();
    }
  }
}

export async function linkRequirementsToUser(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    explicitRequirementId?: string;
    explicitClaimToken?: string;
    cookieClaim?: RequirementClaimCookiePayload | null;
  }
): Promise<{
  linkedRequirements: SerializedCustomerRequirement[];
  alreadyLinked: boolean;
}> {
  const toLinkMap = new Map<
    string,
    {
      req: CustomerRequirementWithAllergies;
      expectedClaimTokenHash: string | null;
    }
  >();
  let alreadyLinked = false;
  const now = new Date();

  // 1. Handle explicit claim parameters if provided by caller (cryptographic claim token ONLY; never email matching)
  if (params.explicitClaimToken) {
    const tokenHash = hashToken(params.explicitClaimToken);
    const byToken = await tx.customerRequirement.findUnique({
      where: { claimTokenHash: tokenHash },
      include: CUSTOMER_REQUIREMENT_INCLUDE,
    });

    if (
      byToken &&
      byToken.claimTokenHash !== null &&
      timingSafeHashEqual(tokenHash, byToken.claimTokenHash) &&
      (!params.explicitRequirementId ||
        byToken.id === params.explicitRequirementId)
    ) {
      if (byToken.userId !== null) {
        if (byToken.userId === params.userId) {
          alreadyLinked = true;
          toLinkMap.set(byToken.id, {
            req: byToken,
            expectedClaimTokenHash: null,
          });
        } else {
          throw createUniformLinkAuthError();
        }
      } else {
        toLinkMap.set(byToken.id, {
          req: byToken,
          expectedClaimTokenHash: tokenHash,
        });
      }
    } else if (params.explicitRequirementId) {
      // Allow idempotent repeat link ONLY when the authenticated user already owns this requirement
      const byId = await tx.customerRequirement.findUnique({
        where: { id: params.explicitRequirementId },
        include: CUSTOMER_REQUIREMENT_INCLUDE,
      });
      if (byId && byId.userId === params.userId) {
        alreadyLinked = true;
        toLinkMap.set(byId.id, {
          req: byId,
          expectedClaimTokenHash: null,
        });
      } else {
        throw createUniformLinkAuthError();
      }
    } else {
      throw createUniformLinkAuthError();
    }
  } else if (params.explicitRequirementId) {
    const byId = await tx.customerRequirement.findUnique({
      where: { id: params.explicitRequirementId },
      include: CUSTOMER_REQUIREMENT_INCLUDE,
    });

    if (!byId) {
      throw createUniformLinkAuthError();
    }

    if (byId.userId === params.userId) {
      alreadyLinked = true;
      toLinkMap.set(byId.id, {
        req: byId,
        expectedClaimTokenHash: null,
      });
    } else if (byId.userId !== null) {
      throw createUniformLinkAuthError();
    } else {
      // Without an explicit claimToken, require a matching HttpOnly claim cookie verified in constant time (never email)
      const cookieHash =
        params.cookieClaim && params.cookieClaim.requirementId === byId.id
          ? hashToken(params.cookieClaim.claimToken)
          : null;
      const cookieMatches = Boolean(
        cookieHash &&
          byId.claimTokenHash !== null &&
          timingSafeHashEqual(cookieHash, byId.claimTokenHash)
      );

      if (!cookieMatches || !cookieHash) {
        throw createUniformLinkAuthError();
      }

      toLinkMap.set(byId.id, {
        req: byId,
        expectedClaimTokenHash: cookieHash,
      });
    }
  }

  // 2. Handle HttpOnly cookie claim fallback (from the same browser session)
  if (params.cookieClaim) {
    const cookieTokenHash = hashToken(params.cookieClaim.claimToken);
    const byCookie = await tx.customerRequirement.findUnique({
      where: { claimTokenHash: cookieTokenHash },
      include: CUSTOMER_REQUIREMENT_INCLUDE,
    });

    if (
      byCookie &&
      byCookie.id === params.cookieClaim.requirementId &&
      byCookie.userId === null &&
      byCookie.claimTokenHash !== null &&
      timingSafeHashEqual(cookieTokenHash, byCookie.claimTokenHash) &&
      !toLinkMap.has(byCookie.id)
    ) {
      toLinkMap.set(byCookie.id, {
        req: byCookie,
        expectedClaimTokenHash: cookieTokenHash,
      });
    }
  }

  const results: SerializedCustomerRequirement[] = [];
  for (const entry of toLinkMap.values()) {
    if (entry.req.userId === params.userId) {
      results.push(serializeCustomerRequirement(entry.req));
      continue;
    }

    if (!entry.expectedClaimTokenHash) {
      throw createUniformLinkAuthError();
    }

    // Conditional atomic update guarantees concurrent linking attempts cannot both succeed
    const claimUpdate = await tx.customerRequirement.updateMany({
      where: {
        id: entry.req.id,
        userId: null,
        claimTokenHash: entry.expectedClaimTokenHash,
      },
      data: {
        userId: params.userId,
        linkedAt: now,
        claimTokenHash: null,
      },
    });

    if (claimUpdate.count !== 1) {
      throw createUniformLinkAuthError();
    }

    const updated = await tx.customerRequirement.findUniqueOrThrow({
      where: { id: entry.req.id },
      include: CUSTOMER_REQUIREMENT_INCLUDE,
    });

    if (updated.allergies.length > 0) {
      await syncRequirementAllergiesToUser(tx, params.userId, updated.allergies);
    }

    results.push(serializeCustomerRequirement(updated));
  }

  return {
    linkedRequirements: results,
    alreadyLinked,
  };
}

// timingSafeHashEqual moved above createCustomerRequirement for claim recovery reuse

export async function updateCustomerRequirementInterest(params: {
  requirementId: string;
  interestStatus: UpdatableInterestStatus;
  explicitClaimToken?: string;
  cookieClaim?: RequirementClaimCookiePayload | null;
  auth: AuthenticatedContext | null;
}): Promise<{
  requirementId: string;
  interestStatus: InterestStatus;
  interestedAt: string | null;
}> {
  const preCheck = validateRequirementActorPreCheck({
    auth: params.auth,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim,
    action: "interest",
  });
  if (!preCheck.ok) {
    throw new RequirementServiceError(
      preCheck.status,
      preCheck.code,
      preCheck.message
    );
  }

  const record = await prisma.customerRequirement.findUnique({
    where: { id: params.requirementId },
    select: {
      id: true,
      userId: true,
      claimTokenHash: true,
      interestStatus: true,
      interestedAt: true,
    },
  });

  const authCheck = authorizeRequirementActorForRecord({
    auth: params.auth,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim,
    record,
    action: "interest",
  });
  if (!authCheck.ok) {
    throw new RequirementServiceError(
      authCheck.status,
      authCheck.code,
      authCheck.message
    );
  }

  if (!record) {
    throw new RequirementServiceError(
      403,
      "INVALID_REQUIREMENT_CLAIM",
      "You are not authorized to update this requirement."
    );
  }

  const targetStatus =
    params.interestStatus === "INTERESTED"
      ? InterestStatus.INTERESTED
      : InterestStatus.NOT_INTERESTED;

  if (targetStatus === InterestStatus.INTERESTED) {
    if (
      record.interestStatus === InterestStatus.INTERESTED &&
      record.interestedAt !== null
    ) {
      return {
        requirementId: record.id,
        interestStatus: record.interestStatus,
        interestedAt: record.interestedAt.toISOString(),
      };
    }

    const updated = await prisma.customerRequirement.update({
      where: { id: record.id },
      data: {
        interestStatus: InterestStatus.INTERESTED,
        interestedAt: new Date(),
      },
      select: {
        id: true,
        interestStatus: true,
        interestedAt: true,
      },
    });

    return {
      requirementId: updated.id,
      interestStatus: updated.interestStatus,
      interestedAt: updated.interestedAt
        ? updated.interestedAt.toISOString()
        : null,
    };
  }

  if (
    record.interestStatus === InterestStatus.NOT_INTERESTED &&
    record.interestedAt === null
  ) {
    return {
      requirementId: record.id,
      interestStatus: record.interestStatus,
      interestedAt: null,
    };
  }

  const updated = await prisma.customerRequirement.update({
    where: { id: record.id },
    data: {
      interestStatus: InterestStatus.NOT_INTERESTED,
      interestedAt: null,
    },
    select: {
      id: true,
      interestStatus: true,
      interestedAt: true,
    },
  });

  return {
    requirementId: updated.id,
    interestStatus: updated.interestStatus,
    interestedAt: null,
  };
}

export async function getCustomerRequirementById(params: {
  requirementId: string;
  explicitClaimToken?: string;
  cookieClaim?: RequirementClaimCookiePayload | null;
  auth?: AuthenticatedContext | null;
}): Promise<{
  requirement: SerializedCustomerRequirement;
  nutritionEstimate: SerializedNutritionEstimate;
}> {
  const preCheck = validateRequirementActorPreCheck({
    auth: params.auth ?? null,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim ?? null,
    action: "read",
  });
  if (!preCheck.ok) {
    throw new RequirementServiceError(
      preCheck.status,
      preCheck.code,
      preCheck.message
    );
  }

  const record = await prisma.customerRequirement.findUnique({
    where: { id: params.requirementId },
    include: CUSTOMER_REQUIREMENT_INCLUDE,
  });

  const authCheck = authorizeRequirementActorForRecord({
    requirementId: params.requirementId,
    record: record
      ? {
          id: record.id,
          userId: record.userId,
          claimTokenHash: record.claimTokenHash,
        }
      : null,
    auth: params.auth ?? null,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim ?? null,
    action: "read",
  });
  if (!authCheck.ok) {
    throw new RequirementServiceError(
      authCheck.status,
      authCheck.code,
      authCheck.message
    );
  }

  if (!record) {
    throw new RequirementServiceError(
      403,
      "INVALID_REQUIREMENT_CLAIM",
      "You are not authorized to access this requirement."
    );
  }

  const requirement = serializeCustomerRequirement(record);
  return {
    requirement,
    nutritionEstimate: requirement.nutritionEstimate,
  };
}

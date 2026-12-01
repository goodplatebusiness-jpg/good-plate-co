import {
  InterestStatus,
  Prisma,
  RoleName,
} from "../../app/generated/prisma/client.ts";
import type { PrismaClient } from "../../app/generated/prisma/client.ts";
import type { ValidatedAdminLeadsQuery } from "../validation/admin-leads.ts";
import {
  buildSerializedNutritionEstimate,
  type SerializedNutritionEstimate,
} from "./nutrition-calculator.ts";

async function getDefaultPrisma(): Promise<PrismaClient> {
  const mod = await import("../prisma");
  return mod.prisma;
}

/**
 * Explicit projection for Admin lead retrieval.
 * Deliberately excludes `claimTokenHash` and any user credential/session fields
 * so secrets never enter Node.js memory through these queries.
 */
export const ADMIN_LEAD_SELECT = {
  id: true,
  userId: true,
  fullName: true,
  email: true,
  phone: true,
  phoneNormalized: true,
  age: true,
  dateOfBirth: true,
  gender: true,
  genderIdentity: true,
  heightCm: true,
  currentWeightKg: true,
  deliveryArea: true,
  city: true,
  fitnessGoal: true,
  activityLevel: true,
  activityTimeRange: true,
  workoutFrequency: true,
  workoutType: true,
  dietaryPreference: true,
  hasAllergies: true,
  allergiesDetail: true,
  hasMedicalConditions: true,
  medicalConditionsDetail: true,
  prescribedDiet: true,
  pregnantOrBreastfeeding: true,
  additionalNotes: true,
  nutritionCalculationStatus: true,
  estimatedBmi: true,
  bmiCategory: true,
  bmrCalculationMethod: true,
  estimatedBmr: true,
  estimatedTdee: true,
  estimatedDailyCalories: true,
  estimatedProteinGrams: true,
  estimatedCarbsGrams: true,
  estimatedFatGrams: true,
  macroFormulaVersion: true,
  interestStatus: true,
  interestedAt: true,
  consentAcceptedAt: true,
  linkedAt: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      email: true,
      status: true,
    },
  },
  allergies: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      allergenId: true,
      allergenName: true,
      severity: true,
      notes: true,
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
} as const satisfies Prisma.CustomerRequirementSelect;

export type AdminLeadRecord = Prisma.CustomerRequirementGetPayload<{
  select: typeof ADMIN_LEAD_SELECT;
}>;

export interface SerializedAdminLead {
  id: string;
  isAnonymous: boolean;
  linkedUser: {
    id: string;
    email: string;
    status: string;
  } | null;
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
    allergenName: string;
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
  consentAcceptedAt: string | null;
  linkedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLeadsListResponse {
  leads: SerializedAdminLead[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  filters: {
    interestStatus: string | null;
    visitorType: string;
    search: string | null;
    sortBy: string;
    sortOrder: string;
  };
}

export interface AdminAuditLogEntry {
  actorId: string;
  action: "ADMIN_LEADS_LISTED" | "ADMIN_LEAD_VIEWED";
  entityId: string | null;
  metadata: Prisma.InputJsonValue;
  ipAddress: string;
}

export type AdminAuditWriter = (entry: AdminAuditLogEntry) => Promise<void>;

export async function writeAdminLeadAuditLog(
  entry: AdminAuditLogEntry
): Promise<void> {
  const prisma = await getDefaultPrisma();
  await prisma.auditLog.create({
    data: {
      actorId: entry.actorId,
      actorType: RoleName.ADMIN,
      action: entry.action,
      entityId: entry.entityId,
      entityType: "CustomerRequirement",
      newValue: entry.metadata,
      ipAddress: entry.ipAddress,
    },
  });
}

export function serializeAdminLead(row: AdminLeadRecord): SerializedAdminLead {
  return {
    id: row.id,
    isAnonymous: row.userId === null,
    linkedUser: row.user
      ? {
          id: row.user.id,
          email: row.user.email,
          status: row.user.status,
        }
      : null,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    phoneNormalized: row.phoneNormalized,
    age: row.age,
    dateOfBirth: row.dateOfBirth
      ? row.dateOfBirth.toISOString().slice(0, 10)
      : null,
    gender: row.gender,
    genderIdentity: row.genderIdentity,
    heightCm: Number(row.heightCm),
    currentWeightKg: Number(row.currentWeightKg),
    deliveryArea: row.deliveryArea,
    city: row.city,
    fitnessGoal: row.fitnessGoal,
    nutritionGoals: row.nutritionGoals.map((g) => g.goalName),
    activityLevel: row.activityLevel,
    activityTimeRange: row.activityTimeRange,
    workoutFrequency: row.workoutFrequency,
    workoutType: row.workoutType,
    physicalActivities: row.physicalActivities.map((p) => ({
      activityName: p.activityName,
      otherDetail: p.otherDetail,
    })),
    dietaryPreference: row.dietaryPreference,
    specialMealPreferences: row.specialMealPreferences.map(
      (m) => m.preferenceName
    ),
    hasAllergies: row.hasAllergies,
    allergiesDetail: row.allergiesDetail,
    allergies: row.allergies.map((a) => ({
      id: a.id,
      allergenId: a.allergenId,
      allergenName: a.allergenName,
      severity: a.severity,
      notes: a.notes,
    })),
    hasMedicalConditions: row.hasMedicalConditions,
    medicalConditionsDetail: row.medicalConditionsDetail,
    prescribedDiet: row.prescribedDiet,
    pregnantOrBreastfeeding: row.pregnantOrBreastfeeding,
    additionalNotes: row.additionalNotes,
    nutritionEstimate: buildSerializedNutritionEstimate(row),
    interestStatus: row.interestStatus,
    interestedAt: row.interestedAt ? row.interestedAt.toISOString() : null,
    consentAcceptedAt: row.consentAcceptedAt
      ? row.consentAcceptedAt.toISOString()
      : null,
    linkedAt: row.linkedAt ? row.linkedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function buildAdminLeadsWhere(
  query: ValidatedAdminLeadsQuery
): Prisma.CustomerRequirementWhereInput {
  const where: Prisma.CustomerRequirementWhereInput = {};

  if (query.interestStatus !== null) {
    where.interestStatus = query.interestStatus as InterestStatus;
  }

  if (query.visitorType === "ANONYMOUS") {
    where.userId = null;
  } else if (query.visitorType === "REGISTERED") {
    where.userId = { not: null };
  }

  if (query.search !== null) {
    const searchOr: Prisma.CustomerRequirementWhereInput[] = [
      { fullName: { contains: query.search, mode: "insensitive" } },
      { email: { contains: query.search, mode: "insensitive" } },
      { phone: { contains: query.search, mode: "insensitive" } },
    ];

    const normalizedDigits = query.search.replace(/\D/g, "");
    if (normalizedDigits.length >= 3) {
      searchOr.push({
        phoneNormalized: { contains: normalizedDigits },
      });
    }

    where.OR = searchOr;
  }

  return where;
}

export function buildAdminLeadsOrderBy(
  query: ValidatedAdminLeadsQuery
): Prisma.CustomerRequirementOrderByWithRelationInput[] {
  if (query.sortBy === "interestedAt") {
    return [
      { interestedAt: { sort: query.sortOrder, nulls: "last" } },
      { createdAt: query.sortOrder },
      { id: query.sortOrder },
    ];
  }

  return [{ createdAt: query.sortOrder }, { id: query.sortOrder }];
}

export async function listAdminLeads(params: {
  query: ValidatedAdminLeadsQuery;
  actorId: string;
  ipAddress: string;
  auditWriter?: AdminAuditWriter;
  db?: Pick<PrismaClient, "customerRequirement">;
}): Promise<AdminLeadsListResponse> {
  const db = params.db ?? (await getDefaultPrisma());
  const auditWriter = params.auditWriter ?? writeAdminLeadAuditLog;
  const { query } = params;

  const where = buildAdminLeadsWhere(query);
  const orderBy = buildAdminLeadsOrderBy(query);
  const skip = (query.page - 1) * query.limit;

  const [rows, total] = await Promise.all([
    db.customerRequirement.findMany({
      where,
      orderBy,
      skip,
      take: query.limit,
      select: ADMIN_LEAD_SELECT,
    }),
    db.customerRequirement.count({ where }),
  ]);

  // Fail closed: audit log must succeed before lead records are returned
  await auditWriter({
    actorId: params.actorId,
    action: "ADMIN_LEADS_LISTED",
    entityId: null,
    metadata: {
      page: query.page,
      limit: query.limit,
      returnedCount: rows.length,
      total,
      interestStatus: query.interestStatus,
      visitorType: query.visitorType,
      hasSearch: query.search !== null,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    },
    ipAddress: params.ipAddress,
  });

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    leads: rows.map(serializeAdminLead),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && total > 0,
    },
    filters: {
      interestStatus: query.interestStatus,
      visitorType: query.visitorType,
      search: query.search,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    },
  };
}

export async function getAdminLeadById(params: {
  leadId: string;
  actorId: string;
  ipAddress: string;
  auditWriter?: AdminAuditWriter;
  db?: Pick<PrismaClient, "customerRequirement">;
}): Promise<SerializedAdminLead | null> {
  const db = params.db ?? (await getDefaultPrisma());
  const auditWriter = params.auditWriter ?? writeAdminLeadAuditLog;

  const row = await db.customerRequirement.findUnique({
    where: { id: params.leadId },
    select: ADMIN_LEAD_SELECT,
  });

  if (!row) {
    return null;
  }

  const serialized = serializeAdminLead(row);

  // Fail closed: audit log must succeed before returning the lead record
  await auditWriter({
    actorId: params.actorId,
    action: "ADMIN_LEAD_VIEWED",
    entityId: row.id,
    metadata: {
      interestStatus: row.interestStatus,
      isAnonymous: row.userId === null,
    },
    ipAddress: params.ipAddress,
  });

  return serialized;
}

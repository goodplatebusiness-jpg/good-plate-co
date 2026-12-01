import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RATE_LIMIT_CONFIG,
  checkRateLimit,
  resetRateLimitForTests,
} from "../lib/auth/rate-limit.ts";
import {
  ADMIN_LEAD_SELECT,
  buildAdminLeadsOrderBy,
  buildAdminLeadsWhere,
  getAdminLeadById,
  listAdminLeads,
  serializeAdminLead,
  type AdminLeadRecord,
} from "../lib/services/admin-leads.ts";
import {
  PEDIATRIC_NUTRITION_DISCLAIMER,
  PEDIATRIC_NUTRITION_UNAVAILABLE_REASON,
} from "../lib/services/nutrition-calculator.ts";
import {
  ADMIN_LEADS_DEFAULT_LIMIT,
  ADMIN_LEADS_DEFAULT_PAGE,
  ADMIN_LEADS_MAX_LIMIT,
  validateAdminLeadsQuery,
} from "../lib/validation/admin-leads.ts";
import { validateTestDatabaseUrl } from "./helpers/test-db.ts";

describe("Admin Leads Query Validation", () => {
  it("applies default pagination, visitorType, and sorting", () => {
    const res = validateAdminLeadsQuery(new URLSearchParams());
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.page, ADMIN_LEADS_DEFAULT_PAGE);
      assert.equal(res.data.limit, ADMIN_LEADS_DEFAULT_LIMIT);
      assert.equal(res.data.interestStatus, null);
      assert.equal(res.data.visitorType, "ALL");
      assert.equal(res.data.search, null);
      assert.equal(res.data.sortBy, "createdAt");
      assert.equal(res.data.sortOrder, "desc");
    }
  });

  it("accepts maximum limit 50 and valid filter/sort/search options", () => {
    const params = new URLSearchParams({
      page: "3",
      limit: String(ADMIN_LEADS_MAX_LIMIT),
      interestStatus: "interested",
      visitorType: "anonymous",
      search: "  Priya 98201  ",
      sortBy: "interestedAt",
      sortOrder: "ASC",
    });
    const res = validateAdminLeadsQuery(params);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.page, 3);
      assert.equal(res.data.limit, 50);
      assert.equal(res.data.interestStatus, "INTERESTED");
      assert.equal(res.data.visitorType, "ANONYMOUS");
      assert.equal(res.data.search, "Priya 98201");
      assert.equal(res.data.sortBy, "interestedAt");
      assert.equal(res.data.sortOrder, "asc");
    }
  });

  it("rejects invalid page, limit, interestStatus, visitorType, sortBy, sortOrder, and search", () => {
    const res = validateAdminLeadsQuery(
      new URLSearchParams({
        page: "0",
        limit: "51",
        interestStatus: "MAYBE",
        visitorType: "STAFF",
        sortBy: "fullName",
        sortOrder: "random",
        search: "x".repeat(101),
      })
    );
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.ok(res.fieldErrors.page);
      assert.ok(res.fieldErrors.limit);
      assert.ok(res.fieldErrors.interestStatus);
      assert.ok(res.fieldErrors.visitorType);
      assert.ok(res.fieldErrors.sortBy);
      assert.ok(res.fieldErrors.sortOrder);
      assert.ok(res.fieldErrors.search);
    }

    const ctrlSearch = validateAdminLeadsQuery(
      new URLSearchParams({ search: "bad\u0007input" })
    );
    assert.equal(ctrlSearch.ok, false);
  });
});

describe("Admin Leads Query Builders, Projection Safety, Rate Limit & Fail-Closed Audit", () => {
  it("excludes claimTokenHash and passwordHash from ADMIN_LEAD_SELECT", () => {
    assert.equal("claimTokenHash" in ADMIN_LEAD_SELECT, false);
    assert.equal("passwordHash" in ADMIN_LEAD_SELECT.user.select, false);
  });

  it("builds filters for anonymous, registered, interestStatus, and phoneNormalized search", () => {
    const anonWhere = buildAdminLeadsWhere({
      page: 1,
      limit: 20,
      interestStatus: "PENDING",
      visitorType: "ANONYMOUS",
      search: "98765-43210",
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    assert.equal(anonWhere.interestStatus, "PENDING");
    assert.equal(anonWhere.userId, null);
    assert.ok(Array.isArray(anonWhere.OR));
    assert.equal(anonWhere.OR.length, 4);

    const shortSearchWhere = buildAdminLeadsWhere({
      page: 1,
      limit: 20,
      interestStatus: null,
      visitorType: "REGISTERED",
      search: "ab",
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    assert.deepEqual(shortSearchWhere.userId, { not: null });
    assert.ok(Array.isArray(shortSearchWhere.OR));
    assert.equal(shortSearchWhere.OR.length, 3);

    assert.deepEqual(
      buildAdminLeadsOrderBy({
        page: 1,
        limit: 20,
        interestStatus: null,
        visitorType: "ALL",
        search: null,
        sortBy: "createdAt",
        sortOrder: "desc",
      }),
      [{ createdAt: "desc" }, { id: "desc" }]
    );

    assert.deepEqual(
      buildAdminLeadsOrderBy({
        page: 1,
        limit: 20,
        interestStatus: null,
        visitorType: "ALL",
        search: null,
        sortBy: "interestedAt",
        sortOrder: "asc",
      }),
      [
        { interestedAt: { sort: "asc", nulls: "last" } },
        { createdAt: "asc" },
        { id: "asc" },
      ]
    );
  });

  it("fails closed when audit logging fails on list or detail access", async () => {
    const fakeRow = {
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: null,
      fullName: "Test Lead",
      email: null,
      phone: "9876543210",
      phoneNormalized: "+919876543210",
      age: 30,
      dateOfBirth: null,
      gender: "MALE",
      genderIdentity: "Male",
      heightCm: "175.00",
      currentWeightKg: "75.00",
      deliveryArea: "Indiranagar",
      city: "Bengaluru",
      fitnessGoal: "MAINTENANCE",
      activityLevel: "MODERATELY_ACTIVE",
      activityTimeRange: "1–2 hours/day",
      workoutFrequency: null,
      workoutType: null,
      dietaryPreference: "VEGETARIAN",
      hasAllergies: false,
      allergiesDetail: null,
      hasMedicalConditions: false,
      medicalConditionsDetail: null,
      prescribedDiet: false,
      pregnantOrBreastfeeding: "Not Applicable",
      additionalNotes: null,
      nutritionCalculationStatus: "CALCULATED",
      estimatedBmi: "24.5",
      bmiCategory: "Normal Weight",
      bmrCalculationMethod: "MIFFLIN_ST_JEOR",
      estimatedBmr: 1700,
      estimatedTdee: 2635,
      estimatedDailyCalories: 2635,
      estimatedProteinGrams: 68,
      estimatedCarbsGrams: null,
      estimatedFatGrams: null,
      macroFormulaVersion: "MAUSHUU_MACRO_V1",
      interestStatus: "INTERESTED",
      interestedAt: new Date("2026-11-28T10:00:00.000Z"),
      consentAcceptedAt: new Date("2026-11-28T09:59:00.000Z"),
      linkedAt: null,
      createdAt: new Date("2026-11-28T09:59:00.000Z"),
      updatedAt: new Date("2026-11-28T10:00:00.000Z"),
      user: null,
      allergies: [],
      nutritionGoals: [{ goalName: "Getting Better Nutrition" }],
      physicalActivities: [{ activityName: "Walking", otherDetail: null }],
      specialMealPreferences: [{ preferenceName: "Traditional Indian favourites" }],
    };

    const fakeDb = {
      customerRequirement: {
        findMany: async () => [fakeRow],
        count: async () => 1,
        findUnique: async () => fakeRow,
      },
    } as unknown as Parameters<typeof listAdminLeads>[0]["db"];

    const failingAudit = async () => {
      throw new Error("Audit DB write unavailable");
    };

    await assert.rejects(
      () =>
        listAdminLeads({
          query: {
            page: 1,
            limit: 20,
            interestStatus: null,
            visitorType: "ALL",
            search: null,
            sortBy: "createdAt",
            sortOrder: "desc",
          },
          actorId: "admin-1",
          ipAddress: "local",
          auditWriter: failingAudit,
          db: fakeDb,
        }),
      /Audit DB write unavailable/
    );

    await assert.rejects(
      () =>
        getAdminLeadById({
          leadId: fakeRow.id,
          actorId: "admin-1",
          ipAddress: "local",
          auditWriter: failingAudit,
          db: fakeDb,
        }),
      /Audit DB write unavailable/
    );
  });

  it("enforces adminLeads rate-limit bucket (60 requests / 15 min)", () => {
    resetRateLimitForTests();
    const max = RATE_LIMIT_CONFIG.adminLeads.maxRequests;
    assert.equal(max, 60);
    const now = 1_700_000_000_000;
    for (let i = 0; i < max; i += 1) {
      assert.equal(
        checkRateLimit("adminLeads", "203.0.113.5", now + i).allowed,
        true
      );
    }
    const blocked = checkRateLimit("adminLeads", "203.0.113.5", now + max);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
    resetRateLimitForTests();
  });

  it("enforces isolated TEST_DATABASE_URL safety rules", () => {
    assert.throws(
      () => validateTestDatabaseUrl(undefined, "postgresql://u:p@localhost:5432/meal_service"),
      /TEST_DATABASE_URL is required/
    );
    assert.throws(
      () =>
        validateTestDatabaseUrl(
          "postgresql://u:p@localhost:5432/meal_service",
          "postgresql://u:p@localhost:5432/meal_service"
        ),
      /non-test database/
    );
    assert.throws(
      () =>
        validateTestDatabaseUrl(
          "postgresql://u:p@localhost:5432/staging_db",
          "postgresql://u:p@localhost:5432/meal_service"
        ),
      /non-test database/
    );
    assert.equal(
      validateTestDatabaseUrl(
        "postgresql://u:p@localhost:5432/meal_service_test",
        "postgresql://u:p@localhost:5432/meal_service"
      ),
      "postgresql://u:p@localhost:5432/meal_service_test"
    );
  });

  it("serializes adult CALCULATED and pediatric UNAVAILABLE_UNDER_18 leads safely", () => {
    const baseRow = {
      id: "550e8400-e29b-41d4-a716-446655440001",
      userId: null,
      fullName: "Minor Lead",
      email: null,
      phone: "9876543210",
      phoneNormalized: "+919876543210",
      age: 10,
      dateOfBirth: null,
      gender: "FEMALE",
      genderIdentity: "Female",
      heightCm: "138.00",
      currentWeightKg: "32.00",
      deliveryArea: "HSR Layout",
      city: "Bengaluru",
      fitnessGoal: "GENERAL_WELLNESS",
      activityLevel: "MODERATELY_ACTIVE",
      activityTimeRange: "1–2 hours/day",
      workoutFrequency: null,
      workoutType: null,
      dietaryPreference: "VEGETARIAN",
      hasAllergies: false,
      allergiesDetail: null,
      hasMedicalConditions: false,
      medicalConditionsDetail: null,
      prescribedDiet: false,
      pregnantOrBreastfeeding: "Not Applicable",
      additionalNotes: "Parent inquiry for child.",
      nutritionCalculationStatus: "UNAVAILABLE_UNDER_18",
      estimatedBmi: "16.8",
      bmiCategory: null,
      bmrCalculationMethod: null,
      estimatedBmr: null,
      estimatedTdee: null,
      estimatedDailyCalories: null,
      estimatedProteinGrams: null,
      estimatedCarbsGrams: null,
      estimatedFatGrams: null,
      macroFormulaVersion: null,
      interestStatus: "INTERESTED",
      interestedAt: new Date("2026-11-28T10:00:00.000Z"),
      consentAcceptedAt: new Date("2026-11-28T09:59:00.000Z"),
      linkedAt: null,
      createdAt: new Date("2026-11-28T09:59:00.000Z"),
      updatedAt: new Date("2026-11-28T10:00:00.000Z"),
      user: null,
      allergies: [],
      nutritionGoals: [{ goalName: "Getting Better Nutrition" }],
      physicalActivities: [{ activityName: "Walking", otherDetail: null }],
      specialMealPreferences: [{ preferenceName: "Traditional Indian favourites" }],
    } as unknown as AdminLeadRecord;

    const pediatricLead = serializeAdminLead(baseRow);
    assert.equal(pediatricLead.nutritionEstimate.calculationStatus, "UNAVAILABLE_UNDER_18");
    assert.equal(pediatricLead.deliveryArea, "HSR Layout");
    assert.deepEqual(pediatricLead.nutritionGoals, ["Getting Better Nutrition"]);
    assert.equal(
      pediatricLead.nutritionEstimate.unavailableReason,
      PEDIATRIC_NUTRITION_UNAVAILABLE_REASON
    );
    assert.equal(pediatricLead.nutritionEstimate.disclaimer, PEDIATRIC_NUTRITION_DISCLAIMER);
    assert.equal(pediatricLead.nutritionEstimate.bmrCalculationMethod, null);
    assert.equal(pediatricLead.nutritionEstimate.macroFormulaVersion, null);
    assert.equal(pediatricLead.nutritionEstimate.estimatedBmr, null);
    assert.equal(pediatricLead.nutritionEstimate.estimatedTdee, null);
    assert.equal(pediatricLead.nutritionEstimate.estimatedDailyCalories, null);
    assert.equal(pediatricLead.nutritionEstimate.estimatedProteinGrams, null);
    assert.equal(pediatricLead.nutritionEstimate.estimatedCarbsGrams, null);
    assert.equal(pediatricLead.nutritionEstimate.estimatedFatGrams, null);
    assert.equal(pediatricLead.nutritionEstimate.macroCalories, null);

    const adultLead = serializeAdminLead({
      ...baseRow,
      age: 30,
      nutritionCalculationStatus: "CALCULATED",
      bmrCalculationMethod: "MIFFLIN_ST_JEOR",
      estimatedBmr: 1700,
      estimatedTdee: 2635,
      estimatedDailyCalories: 2635,
      estimatedProteinGrams: 105,
      estimatedCarbsGrams: 370,
      estimatedFatGrams: 82,
      macroFormulaVersion: "MAUSHUU_MACRO_V1",
    } as unknown as AdminLeadRecord);
    assert.equal(adultLead.nutritionEstimate.calculationStatus, "CALCULATED");
    assert.equal(adultLead.nutritionEstimate.unavailableReason, null);
    assert.equal(adultLead.nutritionEstimate.estimatedBmr, 1700);
    assert.equal(adultLead.nutritionEstimate.estimatedProteinGrams, 105);
  });
});

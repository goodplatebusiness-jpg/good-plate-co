import "dotenv/config";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RoleName,
  UserStatus,
} from "../app/generated/prisma/client.ts";
import {
  BootstrapAdminError,
  bootstrapInitialAdmin,
} from "../lib/auth/bootstrap-admin.ts";
import { hashPassword } from "../lib/auth/password.ts";
import {
  createTestPrismaClient,
  resolveIsolatedTestDatabaseUrl,
} from "./helpers/test-db.ts";

const execFileAsync = promisify(execFile);

const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3099";
const TEST_RUN_TAG = `e2e2b_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const testDatabaseUrl = resolveIsolatedTestDatabaseUrl();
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
      await prisma.auditLog.deleteMany({
        where: { actorId: { in: userIds } },
      });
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
}

async function createUserWithRole(params: {
  email: string;
  password: string;
  roleName: RoleName;
  firstName: string;
  lastName: string;
}): Promise<string> {
  const role = await prisma.role.findUnique({
    where: { name: params.roleName },
    select: { id: true },
  });
  assert.ok(role, `Expected role ${params.roleName} to be seeded`);

  const passwordHash = await hashPassword(params.password);
  const user = await prisma.user.create({
    data: {
      email: params.email,
      passwordHash,
      status: UserStatus.ACTIVE,
      passwordChangedAt: new Date(),
      userRoles: {
        create: { roleId: role.id },
      },
      ...(params.roleName === RoleName.CUSTOMER
        ? {
            profile: {
              create: {
                firstName: params.firstName,
                lastName: params.lastName,
              },
            },
          }
        : params.roleName !== RoleName.DELIVERY
          ? {
              staffProfile: {
                create: {
                  firstName: params.firstName,
                  lastName: params.lastName,
                },
              },
            }
          : {}),
    },
    select: { id: true },
  });
  return user.id;
}

describe("Maushuu Phase 2E-B Admin Lead Management Integration Suite", () => {
  const adminEmail = `admin.${TEST_RUN_TAG}@maushuu-test.invalid`;
  const adminPassword = `AdminPass_${TEST_RUN_TAG}_99`;
  const nonAdminEmail = `customer.${TEST_RUN_TAG}@maushuu-test.invalid`;
  const kitchenEmail = `kitchen.${TEST_RUN_TAG}@maushuu-test.invalid`;
  const deliveryEmail = `delivery.${TEST_RUN_TAG}@maushuu-test.invalid`;
  const managerEmail = `manager.${TEST_RUN_TAG}@maushuu-test.invalid`;
  const supportEmail = `support.${TEST_RUN_TAG}@maushuu-test.invalid`;
  const secondAdminCandidateEmail = `admin2.${TEST_RUN_TAG}@maushuu-test.invalid`;
  const sharedStaffPassword = `StaffPass_${TEST_RUN_TAG}_88`;

  createdEmails.push(
    adminEmail,
    nonAdminEmail,
    kitchenEmail,
    deliveryEmail,
    managerEmail,
    supportEmail,
    secondAdminCandidateEmail
  );

  let adminUserId = "";
  let customerUserId = "";
  const sessionCookiesByRole = new Map<RoleName, string>();
  const createdLeadIds: string[] = [];

  before(async () => {
    await cleanupTestData();
  });

  after(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  it("validates CLI admin bootstrap safety, Argon2id hashing, and duplicate/promotion refusal", async () => {
    // 1. Provision an ordinary CUSTOMER account first
    customerUserId = await createUserWithRole({
      email: nonAdminEmail,
      password: sharedStaffPassword,
      roleName: RoleName.CUSTOMER,
      firstName: "Existing",
      lastName: "Customer",
    });

    // 2. Attempting to bootstrap with an existing account's email must abort and never promote it
    await assert.rejects(
      () =>
        bootstrapInitialAdmin(prisma, {
          email: nonAdminEmail,
          password: adminPassword,
          firstName: "Should",
          lastName: "Fail",
        }),
      (err: unknown) => {
        assert.ok(err instanceof BootstrapAdminError);
        assert.equal(err.code, "EMAIL_ALREADY_EXISTS");
        return true;
      }
    );

    const customerRolesAfter = await prisma.userRole.findMany({
      where: { userId: customerUserId },
      include: { role: { select: { name: true } } },
    });
    assert.deepEqual(
      customerRolesAfter.map((r) => r.role.name),
      [RoleName.CUSTOMER]
    );

    // 3. Execute actual CLI script scripts/bootstrap-admin.ts with runtime env vars
    const existingAdminCount = await prisma.userRole.count({
      where: { role: { name: RoleName.ADMIN } },
    });
    if (existingAdminCount === 0) {
      const { stdout, stderr } = await execFileAsync(
        "node",
        ["scripts/bootstrap-admin.ts"],
        {
          env: {
            ...process.env,
            DATABASE_URL: testDatabaseUrl,
            BOOTSTRAP_ADMIN_EMAIL: adminEmail,
            BOOTSTRAP_ADMIN_PASSWORD: adminPassword,
            BOOTSTRAP_ADMIN_FIRST_NAME: "Initial",
            BOOTSTRAP_ADMIN_LAST_NAME: "Admin",
          },
        }
      );
      assert.equal(stdout.includes(adminPassword), false);
      assert.equal(stderr.includes(adminPassword), false);
      const parsedOut = JSON.parse(stdout.trim()) as {
        created: boolean;
        userId: string;
        email: string;
        role: string;
      };
      assert.equal(parsedOut.created, true);
      assert.equal(parsedOut.email, adminEmail);
      assert.equal(parsedOut.role, RoleName.ADMIN);
      adminUserId = parsedOut.userId;

      const dbAdmin = await prisma.user.findUnique({
        where: { id: adminUserId },
        select: {
          passwordHash: true,
          staffProfile: { select: { firstName: true, lastName: true } },
          userRoles: { select: { role: { select: { name: true } } } },
        },
      });
      assert.ok(dbAdmin?.passwordHash?.startsWith("$argon2id$"));
      assert.equal(dbAdmin?.staffProfile?.firstName, "Initial");
      assert.deepEqual(
        dbAdmin?.userRoles.map((r) => r.role.name),
        [RoleName.ADMIN]
      );

      // 4. Second bootstrap attempt must abort without creating duplicate initial admin
      await assert.rejects(
        () =>
          bootstrapInitialAdmin(prisma, {
            email: secondAdminCandidateEmail,
            password: adminPassword,
            firstName: "Second",
            lastName: "Admin",
          }),
        (err: unknown) => {
          assert.ok(err instanceof BootstrapAdminError);
          assert.equal(err.code, "ADMIN_ALREADY_EXISTS");
          return true;
        }
      );
    } else {
      // Fallback if developer already bootstrapped a real owner admin in dev DB
      adminUserId = await createUserWithRole({
        email: adminEmail,
        password: adminPassword,
        roleName: RoleName.ADMIN,
        firstName: "Test",
        lastName: "Admin",
      });
    }
  });

  it("enforces strict ADMIN-only RBAC across all 6 roles, supports filtering/search/sorting/pagination/detail, logs audits, and protects secrets", async () => {
    // Provision remaining 4 staff roles
    await createUserWithRole({
      email: kitchenEmail,
      password: sharedStaffPassword,
      roleName: RoleName.KITCHEN,
      firstName: "Chef",
      lastName: "Staff",
    });
    await createUserWithRole({
      email: deliveryEmail,
      password: sharedStaffPassword,
      roleName: RoleName.DELIVERY,
      firstName: "Rider",
      lastName: "Staff",
    });
    await createUserWithRole({
      email: managerEmail,
      password: sharedStaffPassword,
      roleName: RoleName.MANAGER,
      firstName: "Ops",
      lastName: "Manager",
    });
    await createUserWithRole({
      email: supportEmail,
      password: sharedStaffPassword,
      roleName: RoleName.CUSTOMER_SUPPORT,
      firstName: "Help",
      lastName: "Desk",
    });

    // Log in all 6 accounts
    const loginCreds: Array<[RoleName, string, string]> = [
      [RoleName.ADMIN, adminEmail, adminPassword],
      [RoleName.CUSTOMER, nonAdminEmail, sharedStaffPassword],
      [RoleName.KITCHEN, kitchenEmail, sharedStaffPassword],
      [RoleName.DELIVERY, deliveryEmail, sharedStaffPassword],
      [RoleName.MANAGER, managerEmail, sharedStaffPassword],
      [RoleName.CUSTOMER_SUPPORT, supportEmail, sharedStaffPassword],
    ];

    for (const [role, email, password] of loginCreds) {
      const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      assert.equal(loginRes.status, 200, `Expected 200 login for ${role}`);
      const cookies = extractCookiePairs(loginRes);
      assert.ok(cookies.maushuu_session);
      sessionCookiesByRole.set(role, cookies.maushuu_session);
    }

    // Create 4 diverse questionnaire leads
    const leadPayloads = [
      {
        fullName: `Zara Pending ${TEST_RUN_TAG}`,
        phone: "98100-11223",
        age: 26,
        gender: "FEMALE",
        heightCm: 162,
        currentWeightKg: 58,
        fitnessGoal: "MAINTENANCE",
        activityLevel: "LIGHTLY_ACTIVE",
        dietaryPreference: "VEGETARIAN",
        allergies: [],
        consentAccepted: true,
      },
      {
        fullName: `Aarav Interested ${TEST_RUN_TAG}`,
        email: `aarav.lead.${TEST_RUN_TAG}@maushuu-test.invalid`,
        phone: "98200-22334",
        age: 30,
        gender: "MALE",
        heightCm: 176,
        currentWeightKg: 74,
        fitnessGoal: "MUSCLE_GAIN",
        activityLevel: "MODERATELY_ACTIVE",
        dietaryPreference: "JAIN",
        allergies: [
          {
            name: `LeadCustomNut_${TEST_RUN_TAG}`,
            severity: "MODERATE",
            notes: "Avoid in snacks",
          },
        ],
        additionalNotes: "High protein vegetarian.",
        consentAccepted: true,
      },
      {
        fullName: `Vikram Declined ${TEST_RUN_TAG}`,
        phone: "+44 7700 900456",
        age: 35,
        gender: "MALE",
        heightCm: 180,
        currentWeightKg: 82,
        fitnessGoal: "FAT_LOSS",
        activityLevel: "SEDENTARY",
        dietaryPreference: "VEGAN",
        allergies: [{ name: "Peanuts", severity: "SEVERE" }],
        consentAccepted: true,
      },
      {
        fullName: `Neha Linked ${TEST_RUN_TAG}`,
        email: `neha.linked.${TEST_RUN_TAG}@maushuu-test.invalid`,
        phone: "98300-33445",
        age: 29,
        gender: "FEMALE",
        heightCm: 165,
        currentWeightKg: 60,
        fitnessGoal: "ENDURANCE",
        activityLevel: "VERY_ACTIVE",
        dietaryPreference: "EGGETARIAN",
        allergies: [],
        consentAccepted: true,
      },
    ];

    const claimTokens: string[] = [];
    for (const payload of leadPayloads) {
      const submitRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      assert.equal(submitRes.status, 201);
      const submitBody = (await submitRes.json()) as {
        submissionId: string;
        claimToken: string;
      };
      createdRequirementIds.push(submitBody.submissionId);
      createdLeadIds.push(submitBody.submissionId);
      claimTokens.push(submitBody.claimToken);
    }

    // Update interest statuses: [1] -> INTERESTED, [2] -> NOT_INTERESTED, [3] -> INTERESTED + linked to CUSTOMER
    const setInt1 = await fetch(
      `${BASE_URL}/api/customer-requirements/${createdLeadIds[1]}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "INTERESTED",
          claimToken: claimTokens[1],
        }),
      }
    );
    assert.equal(setInt1.status, 200);

    const setInt2 = await fetch(
      `${BASE_URL}/api/customer-requirements/${createdLeadIds[2]}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "NOT_INTERESTED",
          claimToken: claimTokens[2],
        }),
      }
    );
    assert.equal(setInt2.status, 200);

    const setInt3 = await fetch(
      `${BASE_URL}/api/customer-requirements/${createdLeadIds[3]}/interest`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestStatus: "INTERESTED",
          claimToken: claimTokens[3],
        }),
      }
    );
    assert.equal(setInt3.status, 200);

    // Mark the seeded CUSTOMER test fixture email-verified for POST /api/customer-requirements/link
    await prisma.user.update({
      where: { email: nonAdminEmail },
      data: { emailVerifiedAt: new Date() },
    });

    const linkNeha = await fetch(`${BASE_URL}/api/customer-requirements/link`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: formatCookieHeader({
          maushuu_session: sessionCookiesByRole.get(RoleName.CUSTOMER) ?? "",
        }),
      },
      body: JSON.stringify({
        requirementId: createdLeadIds[3],
        claimToken: claimTokens[3],
      }),
    });
    assert.equal(linkNeha.status, 200);

    // Give leads [0] and [1] identical createdAt to test deterministic secondary id tie-breaking
    const sharedTimestamp = new Date("2026-11-28T12:00:00.000Z");
    await prisma.customerRequirement.updateMany({
      where: { id: { in: [createdLeadIds[0], createdLeadIds[1]] } },
      data: { createdAt: sharedTimestamp },
    });

    // 1. Authorization checks (unauthenticated -> 401; non-admin roles -> 403)
    const unauthList = await fetch(`${BASE_URL}/api/admin/leads`);
    assert.equal(unauthList.status, 401);
    assert.equal(unauthList.headers.get("cache-control"), "no-store");

    const unauthDetail = await fetch(
      `${BASE_URL}/api/admin/leads/${createdLeadIds[0]}`
    );
    assert.equal(unauthDetail.status, 401);
    assert.equal(unauthDetail.headers.get("cache-control"), "no-store");

    for (const nonAdminRole of [
      RoleName.CUSTOMER,
      RoleName.KITCHEN,
      RoleName.DELIVERY,
      RoleName.MANAGER,
      RoleName.CUSTOMER_SUPPORT,
    ]) {
      const cookieHeader = formatCookieHeader({
        maushuu_session: sessionCookiesByRole.get(nonAdminRole) ?? "",
      });

      const forbiddenList = await fetch(`${BASE_URL}/api/admin/leads`, {
        headers: { Cookie: cookieHeader },
      });
      assert.equal(
        forbiddenList.status,
        403,
        `Expected 403 list for ${nonAdminRole}`
      );
      assert.equal(forbiddenList.headers.get("cache-control"), "no-store");

      const forbiddenDetail = await fetch(
        `${BASE_URL}/api/admin/leads/${createdLeadIds[0]}`,
        { headers: { Cookie: cookieHeader } }
      );
      assert.equal(
        forbiddenDetail.status,
        403,
        `Expected 403 detail for ${nonAdminRole}`
      );
      assert.equal(forbiddenDetail.headers.get("cache-control"), "no-store");
    }

    // 2. Authorized ADMIN access (no maushuu_req_claim cookie!)
    const adminCookie = formatCookieHeader({
      maushuu_session: sessionCookiesByRole.get(RoleName.ADMIN) ?? "",
    });

    const defaultListRes = await fetch(`${BASE_URL}/api/admin/leads`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(defaultListRes.status, 200);
    assert.equal(defaultListRes.headers.get("cache-control"), "no-store");
    const defaultListText = await defaultListRes.text();
    assert.equal(defaultListText.includes("claimTokenHash"), false);
    assert.equal(defaultListText.includes("passwordHash"), false);
    const defaultListBody = JSON.parse(defaultListText) as {
      leads: Array<{ id: string; isAnonymous: boolean }>;
      pagination: { page: number; limit: number; total: number };
      filters: { sortBy: string; sortOrder: string; visitorType: string };
    };
    assert.equal(defaultListBody.pagination.page, 1);
    assert.equal(defaultListBody.pagination.limit, 20);
    assert.equal(defaultListBody.filters.sortBy, "createdAt");
    assert.equal(defaultListBody.filters.sortOrder, "desc");
    assert.equal(defaultListBody.filters.visitorType, "ALL");
    assert.ok(defaultListBody.leads.length >= 4);

    // 3. Invalid query params -> 400 + no-store
    for (const qs of [
      "page=0",
      "limit=51",
      "interestStatus=INVALID",
      "visitorType=STAFF",
      "sortBy=email",
      "sortOrder=up",
    ]) {
      const badQuery = await fetch(`${BASE_URL}/api/admin/leads?${qs}`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(badQuery.status, 400, `Expected 400 for ${qs}`);
      assert.equal(badQuery.headers.get("cache-control"), "no-store");
    }

    // 4. Max limit 50 accepted
    const maxLimitRes = await fetch(`${BASE_URL}/api/admin/leads?limit=50`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(maxLimitRes.status, 200);

    // 5. Pagination & stable tie-breaking scoped to TEST_RUN_TAG
    const page1Res = await fetch(
      `${BASE_URL}/api/admin/leads?search=${TEST_RUN_TAG}&page=1&limit=2&sortBy=createdAt&sortOrder=desc`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(page1Res.status, 200);
    const page1Body = (await page1Res.json()) as {
      leads: Array<{ id: string }>;
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };
    assert.equal(page1Body.pagination.total, 4);
    assert.equal(page1Body.pagination.totalPages, 2);
    assert.equal(page1Body.pagination.hasNextPage, true);
    assert.equal(page1Body.pagination.hasPreviousPage, false);
    assert.equal(page1Body.leads.length, 2);

    const page2Res = await fetch(
      `${BASE_URL}/api/admin/leads?search=${TEST_RUN_TAG}&page=2&limit=2&sortBy=createdAt&sortOrder=desc`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(page2Res.status, 200);
    const page2Body = (await page2Res.json()) as {
      leads: Array<{ id: string }>;
      pagination: { hasNextPage: boolean; hasPreviousPage: boolean };
    };
    assert.equal(page2Body.leads.length, 2);
    assert.equal(page2Body.pagination.hasNextPage, false);
    assert.equal(page2Body.pagination.hasPreviousPage, true);
    const combinedIds = [
      ...page1Body.leads.map((l) => l.id),
      ...page2Body.leads.map((l) => l.id),
    ];
    assert.equal(new Set(combinedIds).size, 4);

    // 6. Filtering by interestStatus and visitorType
    const interestedAnonRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=${TEST_RUN_TAG}&interestStatus=INTERESTED&visitorType=ANONYMOUS`,
      { headers: { Cookie: adminCookie } }
    );
    const interestedAnonBody = (await interestedAnonRes.json()) as {
      leads: Array<{ id: string; isAnonymous: boolean; interestStatus: string }>;
    };
    assert.equal(interestedAnonBody.leads.length, 1);
    assert.equal(interestedAnonBody.leads[0].id, createdLeadIds[1]);
    assert.equal(interestedAnonBody.leads[0].isAnonymous, true);

    const registeredRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=${TEST_RUN_TAG}&visitorType=REGISTERED`,
      { headers: { Cookie: adminCookie } }
    );
    const registeredBody = (await registeredRes.json()) as {
      leads: Array<{
        id: string;
        isAnonymous: boolean;
        linkedUser: { id: string; email: string } | null;
      }>;
    };
    assert.equal(registeredBody.leads.length, 1);
    assert.equal(registeredBody.leads[0].id, createdLeadIds[3]);
    assert.equal(registeredBody.leads[0].isAnonymous, false);
    assert.equal(registeredBody.leads[0].linkedUser?.id, customerUserId);

    const pendingRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=${TEST_RUN_TAG}&interestStatus=PENDING`,
      { headers: { Cookie: adminCookie } }
    );
    const pendingBody = (await pendingRes.json()) as {
      leads: Array<{ id: string }>;
    };
    assert.equal(pendingBody.leads.length, 1);
    assert.equal(pendingBody.leads[0].id, createdLeadIds[0]);

    const declinedRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=${TEST_RUN_TAG}&interestStatus=NOT_INTERESTED`,
      { headers: { Cookie: adminCookie } }
    );
    const declinedBody = (await declinedRes.json()) as {
      leads: Array<{ id: string }>;
    };
    assert.equal(declinedBody.leads.length, 1);
    assert.equal(declinedBody.leads[0].id, createdLeadIds[2]);

    // 7. Search by name, email, raw phone, and normalized phone digits + alternate sort + empty result
    const searchEmailRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=${encodeURIComponent(`aarav.lead.${TEST_RUN_TAG}`)}`,
      { headers: { Cookie: adminCookie } }
    );
    const searchEmailBody = (await searchEmailRes.json()) as {
      leads: Array<{ id: string }>;
    };
    assert.equal(searchEmailBody.leads[0]?.id, createdLeadIds[1]);

    const searchNormalizedPhoneRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=447700900456`,
      { headers: { Cookie: adminCookie } }
    );
    const searchNormalizedPhoneBody =
      (await searchNormalizedPhoneRes.json()) as {
        leads: Array<{ id: string }>;
      };
    assert.ok(
      searchNormalizedPhoneBody.leads.some((l) => l.id === createdLeadIds[2])
    );

    const searchRawPhoneRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=98100-11223`,
      { headers: { Cookie: adminCookie } }
    );
    const searchRawPhoneBody = (await searchRawPhoneRes.json()) as {
      leads: Array<{ id: string }>;
    };
    assert.ok(searchRawPhoneBody.leads.some((l) => l.id === createdLeadIds[0]));

    const sortInterestedAscRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=${TEST_RUN_TAG}&sortBy=interestedAt&sortOrder=asc`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(sortInterestedAscRes.status, 200);
    const sortInterestedAscBody = (await sortInterestedAscRes.json()) as {
      leads: Array<{ id: string; interestedAt: string | null }>;
    };
    assert.equal(sortInterestedAscBody.leads.length, 4);
    assert.equal(sortInterestedAscBody.leads[0].id, createdLeadIds[1]);

    const emptyRes = await fetch(
      `${BASE_URL}/api/admin/leads?search=NoMatchingLead_${TEST_RUN_TAG}`,
      { headers: { Cookie: adminCookie } }
    );
    const emptyBody = (await emptyRes.json()) as {
      leads: unknown[];
      pagination: { total: number; totalPages: number; hasNextPage: boolean };
    };
    assert.deepEqual(emptyBody.leads, []);
    assert.equal(emptyBody.pagination.total, 0);
    assert.equal(emptyBody.pagination.totalPages, 0);
    assert.equal(emptyBody.pagination.hasNextPage, false);

    // 8. Detail endpoint tests (valid anonymous, valid registered, 400 invalid UUID, 404 nonexistent)
    const detailAnonRes = await fetch(
      `${BASE_URL}/api/admin/leads/${createdLeadIds[1]}`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(detailAnonRes.status, 200);
    assert.equal(detailAnonRes.headers.get("cache-control"), "no-store");
    const detailAnonText = await detailAnonRes.text();
    assert.equal(detailAnonText.includes("claimTokenHash"), false);
    assert.equal(detailAnonText.includes("passwordHash"), false);
    const detailAnonBody = JSON.parse(detailAnonText) as {
      lead: {
        id: string;
        isAnonymous: boolean;
        linkedUser: null;
        fullName: string;
        phoneNormalized: string;
        dietaryPreference: string;
        allergies: Array<{ allergenName: string; severity: string }>;
        nutritionEstimate: {
          estimatedBmr: number;
          estimatedTdee: number;
          estimatedDailyCalories: number;
          estimatedProteinGrams: number;
          estimatedCarbsGrams: number;
          estimatedFatGrams: number;
          macroFormulaVersion: string;
          macroCalories: { total: number };
        };
      };
    };
    assert.equal(detailAnonBody.lead.id, createdLeadIds[1]);
    assert.equal(detailAnonBody.lead.isAnonymous, true);
    assert.equal(detailAnonBody.lead.linkedUser, null);
    assert.equal(detailAnonBody.lead.dietaryPreference, "JAIN");
    assert.equal(detailAnonBody.lead.allergies.length, 1);
    assert.equal(
      detailAnonBody.lead.allergies[0].allergenName,
      `LeadCustomNut_${TEST_RUN_TAG}`
    );
    assert.equal(
      detailAnonBody.lead.nutritionEstimate.macroFormulaVersion,
      "MAUSHUU_MACRO_V1"
    );
    assert.ok(detailAnonBody.lead.nutritionEstimate.estimatedProteinGrams > 0);
    assert.ok(detailAnonBody.lead.nutritionEstimate.macroCalories.total > 0);

    const detailRegRes = await fetch(
      `${BASE_URL}/api/admin/leads/${createdLeadIds[3]}`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(detailRegRes.status, 200);
    const detailRegBody = (await detailRegRes.json()) as {
      lead: {
        isAnonymous: boolean;
        linkedUser: { id: string; email: string; status: string } | null;
      };
    };
    assert.equal(detailRegBody.lead.isAnonymous, false);
    assert.equal(detailRegBody.lead.linkedUser?.id, customerUserId);
    assert.equal(detailRegBody.lead.linkedUser?.email, nonAdminEmail);

    const badDetailRes = await fetch(`${BASE_URL}/api/admin/leads/not-a-uuid`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(badDetailRes.status, 400);
    assert.equal(badDetailRes.headers.get("cache-control"), "no-store");

    const missingDetailRes = await fetch(
      `${BASE_URL}/api/admin/leads/00000000-0000-4000-8000-000000000099`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(missingDetailRes.status, 404);
    assert.equal(missingDetailRes.headers.get("cache-control"), "no-store");

    // 9. Verify AuditLog recorded list and detail accesses without copying questionnaire PII
    const auditRows = await prisma.auditLog.findMany({
      where: {
        actorId: adminUserId,
        action: { in: ["ADMIN_LEADS_LISTED", "ADMIN_LEAD_VIEWED"] },
      },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(auditRows.some((r) => r.action === "ADMIN_LEADS_LISTED"));
    const detailAudit = auditRows.find(
      (r) =>
        r.action === "ADMIN_LEAD_VIEWED" && r.entityId === createdLeadIds[1]
    );
    assert.ok(detailAudit);
    const detailAuditJson = JSON.stringify(detailAudit.newValue);
    assert.equal(detailAuditJson.includes("Aarav Interested"), false);
    assert.equal(detailAuditJson.includes("98200-22334"), false);
  });

  it("restricts automatic questionnaire linking during login to CUSTOMER accounts only", async () => {
    const anonRes = await fetch(`${BASE_URL}/api/customer-requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: `StaffLoginGuard ${TEST_RUN_TAG}`,
        phone: "98400-44556",
        age: 31,
        gender: "MALE",
        heightCm: 174,
        currentWeightKg: 70,
        fitnessGoal: "MAINTENANCE",
        activityLevel: "MODERATELY_ACTIVE",
        dietaryPreference: "VEGETARIAN",
        allergies: [],
        consentAccepted: true,
      }),
    });
    assert.equal(anonRes.status, 201);
    const anonCookies = extractCookiePairs(anonRes);
    const anonBody = (await anonRes.json()) as { submissionId: string };
    createdRequirementIds.push(anonBody.submissionId);
    const claimCookieHeader = formatCookieHeader({
      maushuu_req_claim: anonCookies.maushuu_req_claim,
    });

    const beforeRow = await prisma.customerRequirement.findUnique({
      where: { id: anonBody.submissionId },
      select: { userId: true, claimTokenHash: true },
    });
    assert.equal(beforeRow?.userId, null);
    assert.ok(beforeRow?.claimTokenHash);

    // Non-customer roles must NEVER claim anonymous submissions on login
    const staffLogins: Array<[RoleName, string, string]> = [
      [RoleName.ADMIN, adminEmail, adminPassword],
      [RoleName.KITCHEN, kitchenEmail, sharedStaffPassword],
      [RoleName.DELIVERY, deliveryEmail, sharedStaffPassword],
      [RoleName.MANAGER, managerEmail, sharedStaffPassword],
      [RoleName.CUSTOMER_SUPPORT, supportEmail, sharedStaffPassword],
    ];

    for (const [role, email, password] of staffLogins) {
      const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: claimCookieHeader,
        },
        body: JSON.stringify({ email, password }),
      });
      assert.equal(loginRes.status, 200);
      const loginBody = (await loginRes.json()) as {
        linkedRequirements: unknown[];
      };
      assert.deepEqual(
        loginBody.linkedRequirements,
        [],
        `${role} login must not link anonymous requirements`
      );

      const dbAfterStaff = await prisma.customerRequirement.findUnique({
        where: { id: anonBody.submissionId },
        select: { userId: true, claimTokenHash: true },
      });
      assert.equal(dbAfterStaff?.userId, null);
      assert.equal(dbAfterStaff?.claimTokenHash, beforeRow?.claimTokenHash);
    }

    // CUSTOMER login MUST preserve auto-linking via maushuu_req_claim
    const customerLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: claimCookieHeader,
      },
      body: JSON.stringify({
        email: nonAdminEmail,
        password: sharedStaffPassword,
      }),
    });
    assert.equal(customerLoginRes.status, 200);
    const customerLoginBody = (await customerLoginRes.json()) as {
      linkedRequirements: Array<{ id: string; userId: string | null }>;
    };
    assert.equal(customerLoginBody.linkedRequirements.length, 1);
    assert.equal(
      customerLoginBody.linkedRequirements[0].id,
      anonBody.submissionId
    );
    assert.equal(
      customerLoginBody.linkedRequirements[0].userId,
      customerUserId
    );

    const dbAfterCustomer = await prisma.customerRequirement.findUnique({
      where: { id: anonBody.submissionId },
      select: { userId: true, claimTokenHash: true },
    });
    assert.equal(dbAfterCustomer?.userId, customerUserId);
    assert.equal(dbAfterCustomer?.claimTokenHash, null);
  });

  it("enforces rate limiting on admin lead endpoints", async () => {
    const adminCookie = formatCookieHeader({
      maushuu_session: sessionCookiesByRole.get(RoleName.ADMIN) ?? "",
    });

    let hitRateLimit = false;
    for (let i = 0; i < 65; i += 1) {
      const probe = await fetch(`${BASE_URL}/api/admin/leads?page=0`, {
        headers: { Cookie: adminCookie },
      });
      if (probe.status === 429) {
        hitRateLimit = true;
        assert.ok(probe.headers.get("retry-after"));
        assert.equal(probe.headers.get("cache-control"), "no-store");
        break;
      }
      assert.equal(probe.status, 400);
    }
    assert.equal(hitRateLimit, true);
  });
});

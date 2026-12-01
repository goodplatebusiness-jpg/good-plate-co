import "dotenv/config";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { RoleName, UserStatus } from "../app/generated/prisma/client.ts";
import { hashPassword } from "../lib/auth/password.ts";
import { createTestPrismaClient } from "./helpers/test-db.ts";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3099";
const TEST_RUN_TAG = `sec4g_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const prisma = createTestPrismaClient();

const createdRequirementIds: string[] = [];
const createdUserIds: string[] = [];
const createdEmails: string[] = [];

function extractCookiePairs(response: Response): Record<string, string> {
  const result: Record<string, string> = {};
  const headers = response.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const setCookies =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : response.headers.get("set-cookie")
        ? [response.headers.get("set-cookie") as string]
        : [];

  for (const raw of setCookies) {
    const firstPart = raw.split(";")[0]?.trim();
    if (!firstPart) continue;
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx === -1) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const value = firstPart.slice(eqIdx + 1).trim();
    result[name] = value;
  }
  return result;
}

function formatCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function createSeededUserWithSession(params: {
  roles: RoleName[];
  status?: UserStatus;
  emailVerifiedAt?: Date | null;
  phoneVerifiedAt?: Date | null;
  label: string;
}): Promise<{ userId: string; email: string; sessionToken: string }> {
  const email = `${params.label}.${TEST_RUN_TAG}@goodplate-test.invalid`;
  createdEmails.push(email);
  const passwordHash = await hashPassword("StrongTestPass123!");
  const roleRecords = await prisma.role.findMany({
    where: { name: { in: params.roles } },
    select: { id: true, name: true },
  });
  assert.equal(roleRecords.length, params.roles.length);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      status: params.status ?? UserStatus.ACTIVE,
      emailVerifiedAt: params.emailVerifiedAt ?? null,
      phoneVerifiedAt: params.phoneVerifiedAt ?? null,
      profile: {
        create: {
          firstName: "Test",
          lastName: params.label,
        },
      },
      userRoles: {
        create: roleRecords.map((r) => ({ roleId: r.id })),
      },
    },
    select: { id: true },
  });
  createdUserIds.push(user.id);

  const rawSessionToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto
    .createHash("sha256")
    .update(rawSessionToken, "utf8")
    .digest("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  await prisma.userSession.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
      absoluteExpiresAt: expiresAt,
      lastUsedAt: now,
    },
  });

  return { userId: user.id, email, sessionToken: rawSessionToken };
}

async function submitAnonymousRequirement(params: {
  email?: string;
  phone: string;
  fullName: string;
}): Promise<{
  requirementId: string;
  claimToken: string;
  claimCookie: string;
}> {
  const res = await fetch(`${BASE_URL}/api/customer-requirements`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: params.fullName,
      ...(params.email ? { email: params.email } : {}),
      phone: params.phone,
      dateOfBirth: "1994-03-20",
      gender: "FEMALE",
      heightCm: 165,
      currentWeightKg: 60,
      fitnessGoal: "GENERAL_WELLNESS",
      activityLevel: "MODERATELY_ACTIVE",
      dietaryPreference: "VEGETARIAN",
      allergies: [{ name: "Peanuts", severity: "SEVERE" }],
      additionalNotes: "Sensitive private health preference note.",
      consentAccepted: true,
    }),
  });
  assert.equal(res.status, 201);
  const cookies = extractCookiePairs(res);
  assert.ok(cookies.maushuu_req_claim);

  const body = (await res.json()) as {
    submissionId: string;
    claimToken: string;
  };
  createdRequirementIds.push(body.submissionId);

  return {
    requirementId: body.submissionId,
    claimToken: body.claimToken,
    claimCookie: cookies.maushuu_req_claim,
  };
}

describe("Phase 4G Critical Account-Linking Security Remediation", () => {
  after(async () => {
    try {
      const users = await prisma.user.findMany({
        where: {
          OR: [
            ...(createdUserIds.length > 0 ? [{ id: { in: createdUserIds } }] : []),
            ...(createdEmails.length > 0 ? [{ email: { in: createdEmails } }] : []),
          ],
        },
        select: { id: true },
      });
      const allUserIds = users.map((u) => u.id);

      if (createdRequirementIds.length > 0) {
        await prisma.customerRequirementAllergy.deleteMany({
          where: { customerRequirementId: { in: createdRequirementIds } },
        });
        await prisma.customerRequirement.deleteMany({
          where: { id: { in: createdRequirementIds } },
        });
      }
      if (allUserIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: { actorId: { in: allUserIds } },
        });
        await prisma.userSession.deleteMany({
          where: { userId: { in: allUserIds } },
        });
        await prisma.userRole.deleteMany({
          where: { userId: { in: allUserIds } },
        });
        await prisma.customerAllergy.deleteMany({
          where: { userId: { in: allUserIds } },
        });
        await prisma.customerProfile.deleteMany({
          where: { userId: { in: allUserIds } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: allUserIds } },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it("prevents unverified-email auto-linking on registration, preserves claimTokenHash & userId, leaks zero PII, and keeps anonymous flow intact", async () => {
    const victimEmail = `victim.${TEST_RUN_TAG}@goodplate-test.invalid`;
    createdEmails.push(victimEmail);

    const anon = await submitAnonymousRequirement({
      email: victimEmail,
      phone: "+91 9820771101",
      fullName: "Victim Visitor",
    });

    const beforeReg = await prisma.customerRequirement.findUniqueOrThrow({
      where: { id: anon.requirementId },
      select: { userId: true, claimTokenHash: true, linkedAt: true },
    });
    assert.equal(beforeReg.userId, null);
    assert.ok(beforeReg.claimTokenHash);

    // Attacker registers with victimEmail (no claim cookie, no claimToken)
    const attackerRegRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Attacker Account",
        email: victimEmail,
        password: "AttackerPassword123!",
      }),
    });
    assert.equal(attackerRegRes.status, 201);

    const attackerRegBody = (await attackerRegRes.json()) as {
      user: { id: string; email: string; phone: string | null };
      profile: { dateOfBirth: string | null } | null;
      linkedRequirements: unknown[];
    };
    assert.equal(attackerRegBody.user.email, victimEmail);
    assert.equal(attackerRegBody.linkedRequirements.length, 0);
    assert.equal(attackerRegBody.user.phone, null);
    assert.equal(attackerRegBody.profile?.dateOfBirth, null);

    // Requirement must remain completely unlinked with identical claimTokenHash
    const afterReg = await prisma.customerRequirement.findUniqueOrThrow({
      where: { id: anon.requirementId },
      select: { userId: true, claimTokenHash: true, linkedAt: true },
    });
    assert.equal(afterReg.userId, null);
    assert.equal(afterReg.linkedAt, null);
    assert.equal(afterReg.claimTokenHash, beforeReg.claimTokenHash);

    // Legitimate anonymous visitor's maushuu_req_claim cookie still works for PATCH /interest
    const interestRes = await fetch(
      `${BASE_URL}/api/customer-requirements/${anon.requirementId}/interest`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_req_claim: anon.claimCookie,
          }),
        },
        body: JSON.stringify({ interestStatus: "INTERESTED" }),
      }
    );
    assert.equal(interestRes.status, 200);
  });

  it("enforces role, verification, active status, origin, anti-enumeration, and ownership restrictions on POST /api/customer-requirements/link", async () => {
    const anon = await submitAnonymousRequirement({
      phone: "+91 9820771102",
      fullName: "Link Target Visitor",
    });

    // 1. Unauthenticated request -> 401
    const unauthRes = await fetch(`${BASE_URL}/api/customer-requirements/link`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requirementId: anon.requirementId,
        claimToken: anon.claimToken,
      }),
    });
    assert.equal(unauthRes.status, 401);

    // 2. All 5 staff roles (even when ACTIVE and verified) -> 403 STAFF_LINK_FORBIDDEN
    const staffRoles: RoleName[] = [
      RoleName.ADMIN,
      RoleName.MANAGER,
      RoleName.CUSTOMER_SUPPORT,
      RoleName.KITCHEN,
      RoleName.DELIVERY,
    ];
    for (const role of staffRoles) {
      const staff = await createSeededUserWithSession({
        roles: [role],
        emailVerifiedAt: new Date(),
        label: `staff_${role.toLowerCase()}`,
      });
      const staffRes = await fetch(`${BASE_URL}/api/customer-requirements/link`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({ maushuu_session: staff.sessionToken }),
        },
        body: JSON.stringify({
          requirementId: anon.requirementId,
          claimToken: anon.claimToken,
        }),
      });
      assert.equal(staffRes.status, 403, `Expected 403 for ${role}`);
      const staffBody = (await staffRes.json()) as {
        error: { code: string };
      };
      assert.equal(staffBody.error.code, "STAFF_LINK_FORBIDDEN");
    }

    // 3. Exclusive CUSTOMER with NO verified email or phone -> 403 UNVERIFIED_CUSTOMER_ACCOUNT
    const unverifiedCust = await createSeededUserWithSession({
      roles: [RoleName.CUSTOMER],
      emailVerifiedAt: null,
      phoneVerifiedAt: null,
      label: "unverified_cust",
    });
    const unverifiedRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_session: unverifiedCust.sessionToken,
          }),
        },
        body: JSON.stringify({
          requirementId: anon.requirementId,
          claimToken: anon.claimToken,
        }),
      }
    );
    assert.equal(unverifiedRes.status, 403);
    const unverifiedBody = (await unverifiedRes.json()) as {
      error: { code: string };
    };
    assert.equal(unverifiedBody.error.code, "UNVERIFIED_CUSTOMER_ACCOUNT");

    // 4. Inactive (SUSPENDED) verified CUSTOMER -> rejected
    const inactiveCust = await createSeededUserWithSession({
      roles: [RoleName.CUSTOMER],
      status: UserStatus.SUSPENDED,
      emailVerifiedAt: new Date(),
      label: "inactive_cust",
    });
    const inactiveRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: formatCookieHeader({
            maushuu_session: inactiveCust.sessionToken,
          }),
        },
        body: JSON.stringify({
          requirementId: anon.requirementId,
          claimToken: anon.claimToken,
        }),
      }
    );
    assert.ok(inactiveRes.status === 401 || inactiveRes.status === 403);

    // 5. Verified ACTIVE CUSTOMER with invalid cross-origin Origin header -> 403 INVALID_ORIGIN
    const verifiedCust = await createSeededUserWithSession({
      roles: [RoleName.CUSTOMER],
      phoneVerifiedAt: new Date(),
      label: "verified_cust",
    });
    const badOriginRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil-attacker.example",
          Cookie: formatCookieHeader({
            maushuu_session: verifiedCust.sessionToken,
          }),
        },
        body: JSON.stringify({
          requirementId: anon.requirementId,
          claimToken: anon.claimToken,
        }),
      }
    );
    assert.equal(badOriginRes.status, 403);
    const badOriginBody = (await badOriginRes.json()) as {
      error: { code: string };
    };
    assert.equal(badOriginBody.error.code, "INVALID_ORIGIN");

    // 6. Invalid claim token and nonexistent requirement UUID return uniform 403 INVALID_REQUIREMENT_CLAIM
    const badTokenRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: BASE_URL,
          Cookie: formatCookieHeader({
            maushuu_session: verifiedCust.sessionToken,
          }),
        },
        body: JSON.stringify({
          requirementId: anon.requirementId,
          claimToken: "0".repeat(64),
        }),
      }
    );
    assert.equal(badTokenRes.status, 403);
    const badTokenBody = (await badTokenRes.json()) as {
      error: { code: string };
    };
    assert.equal(badTokenBody.error.code, "INVALID_REQUIREMENT_CLAIM");

    const missingUuidRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: BASE_URL,
          Cookie: formatCookieHeader({
            maushuu_session: verifiedCust.sessionToken,
          }),
        },
        body: JSON.stringify({
          requirementId: crypto.randomUUID(),
          claimToken: "0".repeat(64),
        }),
      }
    );
    assert.equal(missingUuidRes.status, 403);
    const missingUuidBody = (await missingUuidRes.json()) as {
      error: { code: string };
    };
    assert.equal(missingUuidBody.error.code, "INVALID_REQUIREMENT_CLAIM");

    // 7. Valid same-origin request by ACTIVE verified CUSTOMER succeeds and clears claimTokenHash
    const validLinkRes = await fetch(
      `${BASE_URL}/api/customer-requirements/link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: BASE_URL,
          Cookie: formatCookieHeader({
            maushuu_session: verifiedCust.sessionToken,
          }),
        },
        body: JSON.stringify({
          requirementId: anon.requirementId,
          claimToken: anon.claimToken,
        }),
      }
    );
    assert.equal(validLinkRes.status, 200);

    const linkedRow = await prisma.customerRequirement.findUniqueOrThrow({
      where: { id: anon.requirementId },
      select: { userId: true, claimTokenHash: true, linkedAt: true },
    });
    assert.equal(linkedRow.userId, verifiedCust.userId);
    assert.equal(linkedRow.claimTokenHash, null);
    assert.ok(linkedRow.linkedAt instanceof Date);

    // 8. Second verified ACTIVE CUSTOMER cannot steal an already-linked requirement
    const otherCust = await createSeededUserWithSession({
      roles: [RoleName.CUSTOMER],
      emailVerifiedAt: new Date(),
      label: "other_verified_cust",
    });
    const stealRes = await fetch(`${BASE_URL}/api/customer-requirements/link`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE_URL,
        Cookie: formatCookieHeader({
          maushuu_session: otherCust.sessionToken,
        }),
      },
      body: JSON.stringify({
        requirementId: anon.requirementId,
        claimToken: anon.claimToken,
      }),
    });
    assert.equal(stealRes.status, 403);
    const stealBody = (await stealRes.json()) as { error: { code: string } };
    assert.equal(stealBody.error.code, "INVALID_REQUIREMENT_CLAIM");
  });

  it("prevents two concurrent verified CUSTOMER linking attempts from both succeeding", async () => {
    const anon = await submitAnonymousRequirement({
      phone: "+91 9820771103",
      fullName: "Concurrent Race Visitor",
    });

    const racerA = await createSeededUserWithSession({
      roles: [RoleName.CUSTOMER],
      emailVerifiedAt: new Date(),
      label: "racer_a",
    });
    const racerB = await createSeededUserWithSession({
      roles: [RoleName.CUSTOMER],
      emailVerifiedAt: new Date(),
      label: "racer_b",
    });

    const [resA, resB] = await Promise.all([
      fetch(`${BASE_URL}/api/customer-requirements/link`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: BASE_URL,
          Cookie: formatCookieHeader({ maushuu_session: racerA.sessionToken }),
        },
        body: JSON.stringify({
          requirementId: anon.requirementId,
          claimToken: anon.claimToken,
        }),
      }),
      fetch(`${BASE_URL}/api/customer-requirements/link`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: BASE_URL,
          Cookie: formatCookieHeader({ maushuu_session: racerB.sessionToken }),
        },
        body: JSON.stringify({
          requirementId: anon.requirementId,
          claimToken: anon.claimToken,
        }),
      }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 403]);

    const winnerId = resA.status === 200 ? racerA.userId : racerB.userId;
    const dbRow = await prisma.customerRequirement.findUniqueOrThrow({
      where: { id: anon.requirementId },
      select: { userId: true, claimTokenHash: true },
    });
    assert.equal(dbRow.userId, winnerId);
    assert.equal(dbRow.claimTokenHash, null);
  });
});

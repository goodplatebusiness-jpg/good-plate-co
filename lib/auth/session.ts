import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import {
  PermissionAction,
  Prisma,
  RoleName,
  UserStatus,
} from "../../app/generated/prisma/client";
import { prisma } from "../prisma";

export const SESSION_COOKIE_NAME = "maushuu_session";
export const REQUIREMENT_CLAIM_COOKIE_NAME = "maushuu_req_claim";

export const SLIDING_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
export const SLIDING_RENEWAL_THRESHOLD_MS = 24 * 60 * 60 * 1000;
export const CUSTOMER_ABSOLUTE_SESSION_MS = 180 * 24 * 60 * 60 * 1000;
export const STAFF_ABSOLUTE_SESSION_MS = 90 * 24 * 60 * 60 * 1000;
export const REQUIREMENT_CLAIM_COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export interface AuthenticatedContext {
  sessionId: string;
  userId: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  mustChangePassword: boolean;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: RoleName[];
  permissions: Set<string>;
  profile: {
    id: string;
    firstName: string;
    lastName: string;
    dateOfBirth: Date | null;
  } | null;
}

export interface RequirementClaimCookiePayload {
  requirementId: string;
  claimToken: string;
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function formatPermissionKey(
  action: PermissionAction,
  resource: string
): string {
  return `${action}:${resource}`;
}

export function computeAbsoluteExpiry(roles: readonly RoleName[], now: Date): Date {
  const hasStaffOrAdminRole = roles.some((role) => role !== RoleName.CUSTOMER);
  const ttlMs = hasStaffOrAdminRole
    ? STAFF_ABSOLUTE_SESSION_MS
    : CUSTOMER_ABSOLUTE_SESSION_MS;
  return new Date(now.getTime() + ttlMs);
}

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function createUserSession(
  db: DbClient,
  params: {
    userId: string;
    roles: readonly RoleName[];
    ipAddress?: string | null;
    userAgent?: string | null;
  }
): Promise<{
  rawToken: string;
  expiresAt: Date;
  absoluteExpiresAt: Date;
  sessionId: string;
}> {
  const now = new Date();
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const absoluteExpiresAt = computeAbsoluteExpiry(params.roles, now);
  const slidingExpiry = new Date(now.getTime() + SLIDING_SESSION_MS);
  const expiresAt =
    slidingExpiry.getTime() < absoluteExpiresAt.getTime()
      ? slidingExpiry
      : absoluteExpiresAt;

  const session = await db.userSession.create({
    data: {
      userId: params.userId,
      tokenHash,
      expiresAt,
      absoluteExpiresAt,
      lastUsedAt: now,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ? params.userAgent.slice(0, 512) : null,
    },
    select: {
      id: true,
      expiresAt: true,
      absoluteExpiresAt: true,
    },
  });

  return {
    rawToken,
    expiresAt: session.expiresAt,
    absoluteExpiresAt: session.absoluteExpiresAt,
    sessionId: session.id,
  };
}

export function attachSessionCookie(
  response: NextResponse,
  rawToken: string,
  expiresAt: Date
): void {
  response.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function attachRequirementClaimCookie(
  response: NextResponse,
  requirementId: string,
  claimToken: string
): void {
  response.cookies.set(
    REQUIREMENT_CLAIM_COOKIE_NAME,
    `${requirementId}.${claimToken}`,
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: REQUIREMENT_CLAIM_COOKIE_MAX_AGE_SECONDS,
    }
  );
}

export function clearRequirementClaimCookie(response: NextResponse): void {
  response.cookies.set(REQUIREMENT_CLAIM_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEX_TOKEN_REGEX = /^[0-9a-f]{32,128}$/i;

export function parseRequirementClaimCookie(
  request: NextRequest
): RequirementClaimCookiePayload | null {
  const raw = request.cookies.get(REQUIREMENT_CLAIM_COOKIE_NAME)?.value;
  if (!raw) return null;

  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return null;

  const requirementId = raw.slice(0, dotIdx).trim();
  const claimToken = raw.slice(dotIdx + 1).trim();

  if (!UUID_REGEX.test(requirementId) || !HEX_TOKEN_REGEX.test(claimToken)) {
    return null;
  }

  return { requirementId, claimToken };
}

export async function getAuthenticatedSession(
  request: NextRequest
): Promise<AuthenticatedContext | null> {
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value?.trim();
  if (!rawToken || !HEX_TOKEN_REGEX.test(rawToken)) {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const session = await prisma.userSession.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      absoluteExpiresAt: true,
      lastUsedAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          phone: true,
          status: true,
          mustChangePassword: true,
          lockedUntil: true,
          emailVerifiedAt: true,
          phoneVerifiedAt: true,
          lastLoginAt: true,
          createdAt: true,
          profile: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              dateOfBirth: true,
            },
          },
          userRoles: {
            select: {
              role: {
                select: {
                  name: true,
                  rolePermissions: {
                    select: {
                      permission: {
                        select: {
                          action: true,
                          resource: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session) return null;
  if (session.revokedAt !== null) return null;
  if (session.expiresAt.getTime() <= now.getTime()) return null;
  if (session.absoluteExpiresAt.getTime() <= now.getTime()) return null;

  const { user } = session;
  if (user.status !== UserStatus.ACTIVE) return null;
  if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
    return null;
  }

  // Silently renew sliding expiry if lastUsedAt is older than 24h
  if (now.getTime() - session.lastUsedAt.getTime() > SLIDING_RENEWAL_THRESHOLD_MS) {
    const candidateExpiry = new Date(now.getTime() + SLIDING_SESSION_MS);
    const renewedExpiry =
      candidateExpiry.getTime() < session.absoluteExpiresAt.getTime()
        ? candidateExpiry
        : session.absoluteExpiresAt;

    await prisma.userSession.update({
      where: { id: session.id },
      data: {
        lastUsedAt: now,
        expiresAt: renewedExpiry,
      },
    });
  }

  const roles = user.userRoles.map((ur) => ur.role.name);
  const permissions = new Set<string>();
  for (const ur of user.userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permissions.add(
        formatPermissionKey(rp.permission.action, rp.permission.resource)
      );
    }
  }

  return {
    sessionId: session.id,
    userId: user.id,
    email: user.email,
    phone: user.phone,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    emailVerifiedAt: user.emailVerifiedAt,
    phoneVerifiedAt: user.phoneVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    roles,
    permissions,
    profile: user.profile,
  };
}

export async function revokeSessionByRequest(
  request: NextRequest
): Promise<boolean> {
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value?.trim();
  if (!rawToken || !HEX_TOKEN_REGEX.test(rawToken)) {
    return false;
  }

  const tokenHash = hashToken(rawToken);
  const result = await prisma.userSession.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });

  return result.count > 0;
}

import type { NextRequest } from "next/server";
import { RoleName, UserStatus } from "@/app/generated/prisma/client";
import { verifyDummyPassword, verifyPassword } from "@/lib/auth/password";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  attachSessionCookie,
  clearRequirementClaimCookie,
  createUserSession,
  parseRequirementClaimCookie,
} from "@/lib/auth/session";
import {
  NO_STORE_HEADERS,
  extractClientIp,
  isAllowedOrigin,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "@/lib/http/responses";
import { prisma } from "@/lib/prisma";
import {
  RequirementServiceError,
  linkRequirementsToUser,
  prevalidateExplicitRequirementClaim,
} from "@/lib/services/customer-requirements";
import { validateLoginInput } from "@/lib/validation/auth";

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit("login", clientIp);
  if (!rateLimit.allowed) {
    return jsonError(
      429,
      "RATE_LIMIT_EXCEEDED",
      "Too many login attempts. Please try again later.",
      { retryAfterSeconds: rateLimit.retryAfterSeconds },
      {
        ...NO_STORE_HEADERS,
        "Retry-After": String(rateLimit.retryAfterSeconds),
      }
    );
  }

  if (!isAllowedOrigin(request)) {
    return jsonError(
      403,
      "INVALID_ORIGIN",
      "Cross-origin requests are not permitted.",
      undefined,
      NO_STORE_HEADERS
    );
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validation = validateLoginInput(parsed.data);
  if (!validation.ok) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Email and password are required.",
      { fieldErrors: validation.fieldErrors },
      NO_STORE_HEADERS
    );
  }

  const input = validation.data;
  const cookieClaim = parseRequirementClaimCookie(request);

  try {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: {
        id: true,
        email: true,
        phone: true,
        passwordHash: true,
        status: true,
        mustChangePassword: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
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
              },
            },
          },
        },
      },
    });

    if (!user || !user.passwordHash) {
      await verifyDummyPassword(input.password);
      return jsonError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password.",
        undefined,
        NO_STORE_HEADERS
      );
    }

    if (user.status !== UserStatus.ACTIVE) {
      return jsonError(
        403,
        "ACCOUNT_NOT_ACTIVE",
        "Your account is not active.",
        undefined,
        NO_STORE_HEADERS
      );
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
      return jsonError(
        423,
        "ACCOUNT_LOCKED",
        "Too many failed login attempts. Please try again later.",
        { lockedUntil: user.lockedUntil.toISOString() },
        NO_STORE_HEADERS
      );
    }

    const passwordValid = await verifyPassword(
      user.passwordHash,
      input.password
    );
    if (!passwordValid) {
      const priorAttempts =
        user.lockedUntil && user.lockedUntil.getTime() <= now.getTime()
          ? 0
          : user.failedLoginAttempts;
      const nextAttempts = priorAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(now.getTime() + LOCKOUT_DURATION_MS)
        : null;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        },
      });

      if (shouldLock && lockedUntil) {
        return jsonError(
          423,
          "ACCOUNT_LOCKED",
          "Account temporarily locked due to too many failed login attempts.",
          { lockedUntil: lockedUntil.toISOString() },
          NO_STORE_HEADERS
        );
      }

      return jsonError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password.",
        undefined,
        NO_STORE_HEADERS
      );
    }

    const roles = user.userRoles.map((ur) => ur.role.name);
    const isCustomerOnlyAccount =
      roles.includes(RoleName.CUSTOMER) &&
      roles.every((role) => role === RoleName.CUSTOMER);
    const userAgent = request.headers.get("user-agent");

    if (isCustomerOnlyAccount) {
      await prevalidateExplicitRequirementClaim({
        requirementId: input.requirementId,
        claimToken: input.claimToken,
        cookieClaim,
      });
    }

    const loginResult = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
        },
      });

      const { linkedRequirements } = isCustomerOnlyAccount
        ? await linkRequirementsToUser(tx, {
            userId: user.id,
            explicitRequirementId: input.requirementId,
            explicitClaimToken: input.claimToken,
            cookieClaim,
          })
        : { linkedRequirements: [] };

      const session = await createUserSession(tx, {
        userId: user.id,
        roles,
        ipAddress: clientIp,
        userAgent,
      });

      return { linkedRequirements, session };
    });

    const response = jsonOk(
      {
        user: {
          id: user.id,
          email: user.email,
          phone: user.phone,
          status: user.status,
          emailVerifiedAt: user.emailVerifiedAt,
          phoneVerifiedAt: user.phoneVerifiedAt,
          lastLoginAt: now.toISOString(),
          createdAt: user.createdAt.toISOString(),
        },
        profile: user.profile
          ? {
              id: user.profile.id,
              firstName: user.profile.firstName,
              lastName: user.profile.lastName,
              dateOfBirth: user.profile.dateOfBirth
                ? user.profile.dateOfBirth.toISOString().slice(0, 10)
                : null,
            }
          : null,
        roles,
        linkedRequirements: loginResult.linkedRequirements,
      },
      200,
      NO_STORE_HEADERS
    );

    attachSessionCookie(
      response,
      loginResult.session.rawToken,
      loginResult.session.expiresAt
    );

    if (loginResult.linkedRequirements.length > 0) {
      clearRequirementClaimCookie(response);
    }

    return response;
  } catch (error) {
    if (error instanceof RequirementServiceError) {
      return jsonError(
        error.status,
        error.code,
        error.message,
        error.details,
        NO_STORE_HEADERS
      );
    }

    console.error("Login failed:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred during login.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

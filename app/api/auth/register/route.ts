import type { NextRequest } from "next/server";
import { Prisma, RoleName, UserStatus } from "@/app/generated/prisma/client";
import { hashPassword } from "@/lib/auth/password";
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
import { validateRegisterInput } from "@/lib/validation/auth";

class ConflictError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ConflictError";
    this.code = code;
  }
}

export async function POST(request: NextRequest) {
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit("register", clientIp);
  if (!rateLimit.allowed) {
    return jsonError(
      429,
      "RATE_LIMIT_EXCEEDED",
      "Too many registration attempts. Please try again later.",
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

  const validation = validateRegisterInput(parsed.data);
  if (!validation.ok) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Please correct the registration fields.",
      { fieldErrors: validation.fieldErrors },
      NO_STORE_HEADERS
    );
  }

  const input = validation.data;
  const cookieClaim = parseRequirementClaimCookie(request);

  try {
    await prevalidateExplicitRequirementClaim({
      requirementId: input.requirementId,
      claimToken: input.claimToken,
      cookieClaim,
    });

    const passwordHash = await hashPassword(input.password);
    const userAgent = request.headers.get("user-agent");

    const result = await prisma.$transaction(async (tx) => {
      const existingEmail = await tx.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (existingEmail) {
        throw new ConflictError(
          "EMAIL_ALREADY_EXISTS",
          "An account with this email address already exists."
        );
      }

      if (input.phone) {
        const existingPhone = await tx.user.findUnique({
          where: { phone: input.phone },
          select: { id: true },
        });
        if (existingPhone) {
          throw new ConflictError(
            "PHONE_ALREADY_EXISTS",
            "An account with this phone number already exists."
          );
        }
      }

      const customerRole = await tx.role.findUnique({
        where: { name: RoleName.CUSTOMER },
        select: { id: true, name: true },
      });
      if (!customerRole) {
        throw new Error("CUSTOMER role is not seeded in the database.");
      }

      const now = new Date();
      const createdUser = await tx.user.create({
        data: {
          email: input.email,
          phone: input.phone,
          passwordHash,
          status: UserStatus.ACTIVE,
          passwordChangedAt: now,
          lastLoginAt: now,
          profile: {
            create: {
              firstName: input.firstName,
              lastName: input.lastName,
              dateOfBirth: input.dateOfBirth,
            },
          },
          userRoles: {
            create: {
              roleId: customerRole.id,
            },
          },
        },
        select: {
          id: true,
          email: true,
          phone: true,
          status: true,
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
        },
      });

      const { linkedRequirements } = await linkRequirementsToUser(tx, {
        userId: createdUser.id,
        explicitRequirementId: input.requirementId,
        explicitClaimToken: input.claimToken,
        cookieClaim,
      });

      let finalPhone = createdUser.phone;
      let finalProfile = createdUser.profile;

      if (linkedRequirements.length > 0) {
        const latestLinked = linkedRequirements[linkedRequirements.length - 1];

        if (!finalPhone && latestLinked.phone) {
          const phoneInUse = await tx.user.findUnique({
            where: { phone: latestLinked.phone },
            select: { id: true },
          });
          if (!phoneInUse) {
            await tx.user.update({
              where: { id: createdUser.id },
              data: { phone: latestLinked.phone },
            });
            finalPhone = latestLinked.phone;
          }
        }

        if (
          finalProfile &&
          finalProfile.dateOfBirth === null &&
          latestLinked.dateOfBirth
        ) {
          const updatedProfile = await tx.customerProfile.update({
            where: { id: finalProfile.id },
            data: { dateOfBirth: new Date(`${latestLinked.dateOfBirth}T00:00:00.000Z`) },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              dateOfBirth: true,
            },
          });
          finalProfile = updatedProfile;
        }
      }

      const session = await createUserSession(tx, {
        userId: createdUser.id,
        roles: [RoleName.CUSTOMER],
        ipAddress: clientIp,
        userAgent,
      });

      await tx.auditLog.create({
        data: {
          actorId: createdUser.id,
          actorType: RoleName.CUSTOMER,
          action: "CUSTOMER_REGISTERED",
          entityId: createdUser.id,
          entityType: "User",
          newValue: {
            email: createdUser.email,
            linkedRequirementIds: linkedRequirements.map((r) => r.id),
          },
          ipAddress: clientIp,
        },
      });

      return {
        user: {
          id: createdUser.id,
          email: createdUser.email,
          phone: finalPhone,
          status: createdUser.status,
          emailVerifiedAt: createdUser.emailVerifiedAt,
          phoneVerifiedAt: createdUser.phoneVerifiedAt,
          createdAt: createdUser.createdAt.toISOString(),
        },
        profile: finalProfile
          ? {
              id: finalProfile.id,
              firstName: finalProfile.firstName,
              lastName: finalProfile.lastName,
              dateOfBirth: finalProfile.dateOfBirth
                ? finalProfile.dateOfBirth.toISOString().slice(0, 10)
                : null,
            }
          : null,
        roles: [RoleName.CUSTOMER],
        linkedRequirements,
        session,
      };
    });

    const response = jsonOk(
      {
        user: result.user,
        profile: result.profile,
        roles: result.roles,
        linkedRequirements: result.linkedRequirements,
      },
      201,
      NO_STORE_HEADERS
    );

    attachSessionCookie(
      response,
      result.session.rawToken,
      result.session.expiresAt
    );
    clearRequirementClaimCookie(response);

    return response;
  } catch (error) {
    if (error instanceof ConflictError) {
      return jsonError(
        409,
        error.code,
        error.message,
        undefined,
        NO_STORE_HEADERS
      );
    }
    if (error instanceof RequirementServiceError) {
      return jsonError(
        error.status,
        error.code,
        error.message,
        error.details,
        NO_STORE_HEADERS
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        409,
        "DUPLICATE_ACCOUNT",
        "An account with that email or phone number already exists.",
        undefined,
        NO_STORE_HEADERS
      );
    }

    console.error("Registration failed:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred during registration.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

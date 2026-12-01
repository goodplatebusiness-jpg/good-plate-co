import type { NextRequest } from "next/server";
import { PermissionAction } from "@/app/generated/prisma/client";
import { requirePermission } from "@/lib/auth/rbac";
import { NO_STORE_HEADERS, jsonError, jsonOk } from "@/lib/http/responses";
import { prisma } from "@/lib/prisma";
import {
  CUSTOMER_REQUIREMENT_INCLUDE,
  serializeCustomerRequirement,
} from "@/lib/services/customer-requirements";

export async function GET(request: NextRequest) {
  const permResult = await requirePermission(
    request,
    PermissionAction.READ,
    "customer.profile"
  );
  if (!permResult.ok) {
    return permResult.response;
  }

  const { auth } = permResult;

  try {
    const [allergies, requirements, subscriptions] = await Promise.all([
      prisma.customerAllergy.findMany({
        where: { userId: auth.userId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          allergenId: true,
          severity: true,
          notes: true,
          createdAt: true,
          allergen: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
      prisma.customerRequirement.findMany({
        where: { userId: auth.userId },
        orderBy: { createdAt: "desc" },
        include: CUSTOMER_REQUIREMENT_INCLUDE,
      }),
      prisma.subscription.findMany({
        where: { userId: auth.userId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          planId: true,
          startDate: true,
          endDate: true,
          status: true,
          createdAt: true,
          plan: {
            select: {
              id: true,
              name: true,
              category: true,
              price: true,
              durationDays: true,
            },
          },
        },
      }),
    ]);

    const serializedRequirements = requirements.map(
      serializeCustomerRequirement
    );

    return jsonOk(
      {
        user: {
          id: auth.userId,
          email: auth.email,
          phone: auth.phone,
          status: auth.status,
          emailVerifiedAt: auth.emailVerifiedAt
            ? auth.emailVerifiedAt.toISOString()
            : null,
          phoneVerifiedAt: auth.phoneVerifiedAt
            ? auth.phoneVerifiedAt.toISOString()
            : null,
          lastLoginAt: auth.lastLoginAt
            ? auth.lastLoginAt.toISOString()
            : null,
          createdAt: auth.createdAt.toISOString(),
        },
        profile: auth.profile
          ? {
              id: auth.profile.id,
              firstName: auth.profile.firstName,
              lastName: auth.profile.lastName,
              dateOfBirth: auth.profile.dateOfBirth
                ? auth.profile.dateOfBirth.toISOString().slice(0, 10)
                : null,
            }
          : null,
        roles: auth.roles,
        allergies: allergies.map((a) => ({
          id: a.id,
          allergenId: a.allergenId,
          name: a.allergen.name,
          severity: a.severity,
          notes: a.notes,
          createdAt: a.createdAt.toISOString(),
        })),
        requirements: serializedRequirements,
        latestRequirement: serializedRequirements[0] ?? null,
        subscriptions: subscriptions.map((sub) => ({
          id: sub.id,
          planId: sub.planId,
          status: sub.status,
          startDate: sub.startDate.toISOString(),
          endDate: sub.endDate ? sub.endDate.toISOString() : null,
          createdAt: sub.createdAt.toISOString(),
          plan: {
            id: sub.plan.id,
            name: sub.plan.name,
            category: sub.plan.category,
            price: Number(sub.plan.price).toFixed(2),
            durationDays: sub.plan.durationDays,
          },
        })),
      },
      200,
      NO_STORE_HEADERS
    );
  } catch (error) {
    console.error("Failed to fetch customer profile:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unable to retrieve customer profile.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

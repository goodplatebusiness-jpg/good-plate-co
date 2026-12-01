import type { NextRequest } from "next/server";
import { MealCategoryType } from "@/app/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const categoryParam = request.nextUrl.searchParams
    .get("category")
    ?.trim()
    .toUpperCase();

  if (categoryParam) {
    if (categoryParam === MealCategoryType.NON_VEGETARIAN) {
      return jsonError(
        400,
        "CATEGORY_UNAVAILABLE",
        "Only vegetarian meal plans are available in the current release."
      );
    }
    if (categoryParam !== MealCategoryType.VEGETARIAN) {
      return jsonError(
        400,
        "INVALID_CATEGORY",
        "Unsupported meal category filter. Only VEGETARIAN is currently available."
      );
    }
  }

  try {
    const plans = await prisma.mealPlan.findMany({
      where: {
        isActive: true,
        category: MealCategoryType.VEGETARIAN,
      },
      orderBy: { durationDays: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        category: true,
        price: true,
        durationDays: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            planMeals: {
              where: {
                isAvailable: true,
                meal: {
                  isActive: true,
                  category: MealCategoryType.VEGETARIAN,
                },
              },
            },
          },
        },
      },
    });

    return jsonOk({
      availableCategories: [MealCategoryType.VEGETARIAN],
      plans: plans.map((plan) => ({
        id: plan.id,
        name: plan.name,
        description: plan.description,
        category: plan.category,
        price: Number(plan.price).toFixed(2),
        durationDays: plan.durationDays,
        availableVegetarianMealsCount: plan._count.planMeals,
        createdAt: plan.createdAt.toISOString(),
        updatedAt: plan.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("Failed to fetch subscription plans:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unable to retrieve subscription plans."
    );
  }
}

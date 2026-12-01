import type { NextRequest } from "next/server";
import { MealCategoryType } from "@/app/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { prisma } from "@/lib/prisma";

const VALID_SLOTS = ["BREAKFAST", "LUNCH", "SNACK", "DINNER"] as const;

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
        "Only vegetarian meals are available in the current release."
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

  const slotParam = request.nextUrl.searchParams
    .get("slot")
    ?.trim()
    .toUpperCase();

  if (
    slotParam &&
    !VALID_SLOTS.includes(slotParam as (typeof VALID_SLOTS)[number])
  ) {
    return jsonError(
      400,
      "INVALID_SLOT",
      `Invalid meal slot filter. Allowed values: ${VALID_SLOTS.join(", ")}.`
    );
  }

  try {
    const meals = await prisma.meal.findMany({
      where: {
        isActive: true,
        category: MealCategoryType.VEGETARIAN,
        ...(slotParam
          ? {
              mealCategoryMaps: {
                some: {
                  category: {
                    name: slotParam,
                  },
                },
              },
            }
          : {}),
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        category: true,
        calories: true,
        protein: true,
        carbs: true,
        fat: true,
        mealCategoryMaps: {
          select: {
            category: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    return jsonOk({
      availableCategories: [MealCategoryType.VEGETARIAN],
      total: meals.length,
      meals: meals.map((meal) => ({
        id: meal.id,
        name: meal.name,
        description: meal.description,
        category: meal.category,
        calories: meal.calories,
        protein: meal.protein,
        carbs: meal.carbs,
        fat: meal.fat,
        categories: meal.mealCategoryMaps.map((m) => m.category.name),
      })),
    });
  } catch (error) {
    console.error("Failed to fetch vegetarian meals:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unable to retrieve vegetarian meals."
    );
  }
}

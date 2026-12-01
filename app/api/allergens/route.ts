import { jsonError, jsonOk } from "@/lib/http/responses";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const allergens = await prisma.allergen.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
      },
    });

    return jsonOk({ allergens });
  } catch (error) {
    console.error("Failed to fetch allergens:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unable to retrieve allergens."
    );
  }
}

import { prisma } from "@/lib/prisma";
import { NO_STORE_HEADERS, jsonError, jsonOk } from "@/lib/http/responses";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return jsonOk(
      {
        status: "ok",
        database: "connected",
      },
      200,
      NO_STORE_HEADERS
    );
  } catch (error) {
    console.error(
      "Health check failed:",
      error instanceof Error ? error.name : "UnknownError"
    );
    return jsonError(
      503,
      "SERVICE_UNAVAILABLE",
      "Database connectivity check failed.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

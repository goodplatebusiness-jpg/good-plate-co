import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { NO_STORE_HEADERS, jsonError, jsonOk } from "@/lib/http/responses";
import { runBusinessEmailRecoveryCycle } from "@/lib/email";

export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: NextRequest): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) {
    return false;
  }

  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return false;
  }

  const providedSecret = authHeader.slice("Bearer ".length).trim();
  const expectedBuf = Buffer.from(configuredSecret, "utf8");
  const providedBuf = Buffer.from(providedSecret, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return jsonError(
      401,
      "UNAUTHORIZED",
      "Unauthorized cron invocation.",
      undefined,
      NO_STORE_HEADERS
    );
  }

  try {
    const report = await runBusinessEmailRecoveryCycle();
    return jsonOk({ report }, 200, NO_STORE_HEADERS);
  } catch (error) {
    console.error(
      "Scheduled email recovery failed:",
      error instanceof Error ? error.message : String(error)
    );
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Email recovery cycle failed.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

import type { NextRequest } from "next/server";
import {
  clearSessionCookie,
  revokeSessionByRequest,
} from "@/lib/auth/session";
import {
  NO_STORE_HEADERS,
  isAllowedOrigin,
  jsonError,
  jsonOk,
} from "@/lib/http/responses";

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return jsonError(
      403,
      "INVALID_ORIGIN",
      "Cross-origin requests are not permitted.",
      undefined,
      NO_STORE_HEADERS
    );
  }

  try {
    await revokeSessionByRequest(request);
    const response = jsonOk({ loggedOut: true }, 200, NO_STORE_HEADERS);
    clearSessionCookie(response);
    return response;
  } catch (error) {
    console.error("Logout failed:", error);
    return jsonError(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unable to complete logout.",
      undefined,
      NO_STORE_HEADERS
    );
  }
}

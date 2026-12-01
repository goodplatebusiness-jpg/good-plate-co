import type { NextRequest, NextResponse } from "next/server";
import { PermissionAction } from "../../app/generated/prisma/client";
import { jsonError, NO_STORE_HEADERS } from "../http/responses";
import {
  formatPermissionKey,
  getAuthenticatedSession,
  type AuthenticatedContext,
} from "./session";

export function hasPermission(
  auth: AuthenticatedContext,
  action: PermissionAction,
  resource: string
): boolean {
  if (auth.permissions.has(formatPermissionKey(action, resource))) {
    return true;
  }
  return auth.permissions.has(
    formatPermissionKey(PermissionAction.MANAGE, resource)
  );
}

export async function requireAuth(
  request: NextRequest
): Promise<
  { ok: true; auth: AuthenticatedContext } | { ok: false; response: NextResponse }
> {
  const auth = await getAuthenticatedSession(request);
  if (!auth) {
    return {
      ok: false,
      response: jsonError(
        401,
        "UNAUTHORIZED",
        "Authentication is required to access this resource.",
        undefined,
        NO_STORE_HEADERS
      ),
    };
  }

  return { ok: true, auth };
}

export async function requirePermission(
  request: NextRequest,
  action: PermissionAction,
  resource: string
): Promise<
  { ok: true; auth: AuthenticatedContext } | { ok: false; response: NextResponse }
> {
  const authResult = await requireAuth(request);
  if (!authResult.ok) {
    return authResult;
  }

  if (!hasPermission(authResult.auth, action, resource)) {
    return {
      ok: false,
      response: jsonError(
        403,
        "FORBIDDEN",
        "You do not have permission to perform this action.",
        undefined,
        NO_STORE_HEADERS
      ),
    };
  }

  return authResult;
}

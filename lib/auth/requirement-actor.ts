import crypto from "node:crypto";
import { RoleName, UserStatus } from "../../app/generated/prisma/client.ts";
import type {
  AuthenticatedContext,
  RequirementClaimCookiePayload,
} from "./session.ts";

export type RequirementActorAction =
  | "read"
  | "interest"
  | "whatsapp_consent"
  | "whatsapp_dispatch"
  | "requirement_link";

export interface RequirementActorAuthFailure {
  ok: false;
  status: 401 | 403;
  code: string;
  message: string;
}

export interface RequirementOwnershipTarget {
  id: string;
  userId: string | null;
  claimTokenHash: string | null;
}

const STAFF_FORBIDDEN_ERROR: Record<
  RequirementActorAction,
  { code: string; message: string }
> = {
  read: {
    code: "STAFF_READ_FORBIDDEN",
    message:
      "Staff accounts cannot access customer requirement results via customer endpoints.",
  },
  interest: {
    code: "STAFF_INTEREST_FORBIDDEN",
    message: "Staff accounts cannot update customer interest status.",
  },
  whatsapp_consent: {
    code: "STAFF_CONSENT_FORBIDDEN",
    message: "Staff accounts cannot grant WhatsApp consent on behalf of a customer.",
  },
  whatsapp_dispatch: {
    code: "STAFF_DISPATCH_FORBIDDEN",
    message: "Staff accounts cannot trigger WhatsApp welcome dispatch.",
  },
  requirement_link: {
    code: "STAFF_LINK_FORBIDDEN",
    message: "Staff accounts cannot link customer requirements.",
  },
};

const UNAUTHORIZED_CLAIM_MESSAGE: Record<RequirementActorAction, string> = {
  read: "You are not authorized to access this requirement.",
  interest: "You are not authorized to update this requirement.",
  whatsapp_consent:
    "You are not authorized to grant WhatsApp consent for this requirement.",
  whatsapp_dispatch:
    "You are not authorized to dispatch WhatsApp messages for this requirement.",
  requirement_link: "You are not authorized to link this requirement.",
};

export function hashRequirementClaimToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function timingSafeHashEqual(hashA: string, hashB: string): boolean {
  const bufA = Buffer.from(hashA, "utf8");
  const bufB = Buffer.from(hashB, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Returns true strictly when the user has at least one role and EVERY assigned
 * role is RoleName.CUSTOMER (rejecting ADMIN, MANAGER, CUSTOMER_SUPPORT,
 * KITCHEN, DELIVERY, and any mixed role combinations).
 */
export function isExclusiveCustomerRole(roles: readonly RoleName[]): boolean {
  return (
    roles.length > 0 && roles.every((role) => role === RoleName.CUSTOMER)
  );
}

/**
 * Validates that an authenticated user is an ACTIVE, verified, exclusive CUSTOMER
 * (rejecting all staff roles, mixed roles, inactive accounts, and unverified accounts).
 */
export function validateVerifiedExclusiveCustomer(
  auth: AuthenticatedContext,
  action: RequirementActorAction
): { ok: true } | RequirementActorAuthFailure {
  if (!isExclusiveCustomerRole(auth.roles)) {
    const err = STAFF_FORBIDDEN_ERROR[action];
    return {
      ok: false,
      status: 403,
      code: err.code,
      message: err.message,
    };
  }

  if (auth.status !== UserStatus.ACTIVE) {
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_NOT_ACTIVE",
      message: "Your account is not active.",
    };
  }

  if (auth.emailVerifiedAt === null && auth.phoneVerifiedAt === null) {
    return {
      ok: false,
      status: 403,
      code: "UNVERIFIED_CUSTOMER_ACCOUNT",
      message:
        "A verified email or phone number is required to perform this action.",
    };
  }

  return { ok: true };
}

/**
 * Pre-DB actor and claim validation.
 * Rejects staff roles, inactive users, and unverified CUSTOMER accounts BEFORE
 * evaluating any claim token or querying requirement ownership.
 */
export function validateRequirementActorPreCheck(params: {
  auth: AuthenticatedContext | null;
  requirementId: string;
  explicitClaimToken?: string;
  cookieClaim?: RequirementClaimCookiePayload | null;
  action: RequirementActorAction;
}):
  | { ok: true; candidateClaimToken: string | null }
  | RequirementActorAuthFailure {
  const { auth, requirementId, explicitClaimToken, cookieClaim, action } =
    params;

  if (auth !== null) {
    const customerCheck = validateVerifiedExclusiveCustomer(auth, action);
    if (!customerCheck.ok) {
      return customerCheck;
    }
  }

  let candidateClaimToken: string | null = null;
  const trimmedExplicit = explicitClaimToken?.trim();
  if (trimmedExplicit) {
    candidateClaimToken = trimmedExplicit;
  } else if (cookieClaim) {
    if (cookieClaim.requirementId === requirementId) {
      candidateClaimToken = cookieClaim.claimToken;
    } else if (auth === null) {
      return {
        ok: false,
        status: 403,
        code: "INVALID_REQUIREMENT_CLAIM",
        message: UNAUTHORIZED_CLAIM_MESSAGE[action],
      };
    }
  }

  if (auth === null && !candidateClaimToken) {
    return {
      ok: false,
      status: 401,
      code: "MISSING_REQUIREMENT_CLAIM",
      message: "A valid requirement claim cookie or token is required.",
    };
  }

  return {
    ok: true,
    candidateClaimToken,
  };
}

/**
 * Authorizes an actor against a loaded CustomerRequirement record (or null).
 * Uses a uniform 403 INVALID_REQUIREMENT_CLAIM response for missing or
 * inaccessible requirements to avoid exposing requirement IDs.
 */
export function authorizeRequirementActorForRecord(params: {
  auth: AuthenticatedContext | null;
  requirementId: string;
  explicitClaimToken?: string;
  cookieClaim?: RequirementClaimCookiePayload | null;
  record: RequirementOwnershipTarget | null;
  action: RequirementActorAction;
}): { ok: true } | RequirementActorAuthFailure {
  const preCheck = validateRequirementActorPreCheck({
    auth: params.auth,
    requirementId: params.requirementId,
    explicitClaimToken: params.explicitClaimToken,
    cookieClaim: params.cookieClaim,
    action: params.action,
  });
  if (!preCheck.ok) {
    return preCheck;
  }

  const uniformFailure: RequirementActorAuthFailure = {
    ok: false,
    status: 403,
    code: "INVALID_REQUIREMENT_CLAIM",
    message: UNAUTHORIZED_CLAIM_MESSAGE[params.action],
  };

  const { record, auth, requirementId } = params;
  if (!record || record.id !== requirementId) {
    return uniformFailure;
  }

  if (auth !== null) {
    // Linked requirement: exact userId ownership ONLY (claimToken never overrides)
    if (record.userId !== null) {
      if (record.userId !== auth.userId) {
        return uniformFailure;
      }
      return { ok: true };
    }

    // Unlinked requirement: require matching claimToken (never email matching)
    if (
      !preCheck.candidateClaimToken ||
      !record.claimTokenHash ||
      !timingSafeHashEqual(
        hashRequirementClaimToken(preCheck.candidateClaimToken),
        record.claimTokenHash
      )
    ) {
      return uniformFailure;
    }

    return { ok: true };
  }

  // Anonymous caller: requirement must be unlinked and claimToken must match
  if (
    record.userId !== null ||
    !preCheck.candidateClaimToken ||
    !record.claimTokenHash ||
    !timingSafeHashEqual(
      hashRequirementClaimToken(preCheck.candidateClaimToken),
      record.claimTokenHash
    )
  ) {
    return uniformFailure;
  }

  return { ok: true };
}

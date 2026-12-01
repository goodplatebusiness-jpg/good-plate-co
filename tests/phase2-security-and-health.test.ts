import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { isAllowedOrigin } from "../lib/http/responses.ts";
import {
  authorizeRequirementActorForRecord,
  validateRequirementActorPreCheck,
} from "../lib/auth/requirement-actor.ts";
import { RoleName, UserStatus } from "../app/generated/prisma/client.ts";

const ORIGINAL_TRUST_PROXY = process.env.TRUST_PROXY;
const ORIGINAL_ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS;

afterEach(() => {
  if (ORIGINAL_TRUST_PROXY === undefined) {
    delete process.env.TRUST_PROXY;
  } else {
    process.env.TRUST_PROXY = ORIGINAL_TRUST_PROXY;
  }

  if (ORIGINAL_ALLOWED_ORIGINS === undefined) {
    delete process.env.ALLOWED_ORIGINS;
  } else {
    process.env.ALLOWED_ORIGINS = ORIGINAL_ALLOWED_ORIGINS;
  }
});

describe("isAllowedOrigin proxy and CSRF checks", () => {
  it("ignores spoofed x-forwarded-host when TRUST_PROXY is not true", () => {
    delete process.env.TRUST_PROXY;
    delete process.env.ALLOWED_ORIGINS;

    const req = {
      headers: new Headers({
        origin: "https://evil.example.com",
        host: "goodplate.example.com",
        "x-forwarded-host": "evil.example.com",
      }),
    };

    assert.equal(isAllowedOrigin(req), false);
  });

  it("uses x-forwarded-host when TRUST_PROXY is true", () => {
    process.env.TRUST_PROXY = "true";
    delete process.env.ALLOWED_ORIGINS;

    const req = {
      headers: new Headers({
        origin: "https://preview.goodplate.example.com",
        host: "internal-backend.vercel.app",
        "x-forwarded-host": "preview.goodplate.example.com",
      }),
    };

    assert.equal(isAllowedOrigin(req), true);
  });

  it("allows matching host and rejects cross-origin requests", () => {
    delete process.env.TRUST_PROXY;
    delete process.env.ALLOWED_ORIGINS;

    assert.equal(
      isAllowedOrigin({
        headers: new Headers({
          origin: "https://goodplate.example.com",
          host: "goodplate.example.com",
        }),
      }),
      true
    );

    assert.equal(
      isAllowedOrigin({
        headers: new Headers({
          origin: "https://attacker.example.com",
          host: "goodplate.example.com",
        }),
      }),
      false
    );
  });

  it("allows origins configured in ALLOWED_ORIGINS", () => {
    delete process.env.TRUST_PROXY;
    process.env.ALLOWED_ORIGINS = "https://preview.goodplate.example.com";

    assert.equal(
      isAllowedOrigin({
        headers: new Headers({
          origin: "https://preview.goodplate.example.com",
          host: "backend.vercel.app",
        }),
      }),
      true
    );
  });
});

describe("requirement-actor read action authorization", () => {
  const requirementId = "11111111-1111-4111-8111-111111111111";

  it("returns STAFF_READ_FORBIDDEN for staff accounts on read action", () => {
    const result = validateRequirementActorPreCheck({
      auth: {
        sessionId: "sess-1",
        userId: "user-1",
        email: "admin@example.com",
        phone: null,
        roles: [RoleName.ADMIN],
        permissions: new Set<string>(),
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: null,
        lastLoginAt: null,
        createdAt: new Date(),
        profile: null,
      },
      requirementId,
      action: "read",
    });

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 403);
      assert.equal(result.code, "STAFF_READ_FORBIDDEN");
      assert.match(result.message, /access customer requirement results/i);
    }
  });

  it("returns read-specific unauthorized message when claim fails on read action", () => {
    const result = authorizeRequirementActorForRecord({
      auth: null,
      requirementId,
      explicitClaimToken: "0".repeat(64),
      record: null,
      action: "read",
    });

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 403);
      assert.equal(result.code, "INVALID_REQUIREMENT_CLAIM");
      assert.equal(
        result.message,
        "You are not authorized to access this requirement."
      );
    }
  });
});

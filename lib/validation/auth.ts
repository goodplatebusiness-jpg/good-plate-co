import type { ValidationResult } from "./customer-requirement.ts";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_ALLOWED_REGEX = /^[+\d\s()-]{7,20}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEX_TOKEN_REGEX = /^[0-9a-f]{32,128}$/i;

export interface ValidatedRegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  dateOfBirth: Date | null;
  requirementId?: string;
  claimToken?: string;
}

export interface ValidatedLoginInput {
  email: string;
  password: string;
  requirementId?: string;
  claimToken?: string;
}

export interface ValidatedLinkRequirementInput {
  requirementId?: string;
  claimToken?: string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function splitFullName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = fullName.trim().replace(/\s+/g, " ").split(" ");
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

function validateOptionalClaimFields(
  body: Record<string, unknown>,
  fieldErrors: Record<string, string>
): { requirementId?: string; claimToken?: string } {
  let requirementId: string | undefined;
  let claimToken: string | undefined;

  if (
    body.requirementId !== undefined &&
    body.requirementId !== null &&
    body.requirementId !== ""
  ) {
    if (
      typeof body.requirementId !== "string" ||
      !UUID_REGEX.test(body.requirementId.trim())
    ) {
      fieldErrors.requirementId = "requirementId must be a valid UUID.";
    } else {
      requirementId = body.requirementId.trim();
    }
  }

  if (
    body.claimToken !== undefined &&
    body.claimToken !== null &&
    body.claimToken !== ""
  ) {
    if (
      typeof body.claimToken !== "string" ||
      !HEX_TOKEN_REGEX.test(body.claimToken.trim())
    ) {
      fieldErrors.claimToken = "claimToken format is invalid.";
    } else {
      claimToken = body.claimToken.trim();
    }
  }

  return { requirementId, claimToken };
}

export function validateRegisterInput(
  body: unknown
): ValidationResult<ValidatedRegisterInput> {
  if (!isPlainRecord(body)) {
    return {
      ok: false,
      fieldErrors: { body: "Request body must be a JSON object." },
    };
  }

  const fieldErrors: Record<string, string> = {};

  let email = "";
  if (typeof body.email !== "string") {
    fieldErrors.email = "Email address is required.";
  } else {
    const normalized = body.email.trim().toLowerCase();
    if (
      normalized.length === 0 ||
      normalized.length > 254 ||
      !EMAIL_REGEX.test(normalized)
    ) {
      fieldErrors.email = "A valid email address is required.";
    } else {
      email = normalized;
    }
  }

  let password = "";
  if (typeof body.password !== "string") {
    fieldErrors.password = "Password is required.";
  } else {
    if (body.password.length < 8 || body.password.length > 128) {
      fieldErrors.password =
        "Password must be between 8 and 128 characters long.";
    } else if (!/[a-zA-Z]/.test(body.password) || !/\d/.test(body.password)) {
      fieldErrors.password =
        "Password must contain at least one letter and one number.";
    } else {
      password = body.password;
    }
  }

  let firstName = "";
  let lastName = "";

  if (typeof body.fullName === "string" && body.fullName.trim().length > 0) {
    const cleaned = body.fullName.trim().replace(/\s+/g, " ");
    if (cleaned.length < 2 || cleaned.length > 120) {
      fieldErrors.fullName =
        "Full name must be between 2 and 120 characters long.";
    } else {
      const split = splitFullName(cleaned);
      firstName = split.firstName;
      lastName = split.lastName;
    }
  } else if (
    typeof body.firstName === "string" &&
    body.firstName.trim().length > 0
  ) {
    const fn = body.firstName.trim();
    if (fn.length < 1 || fn.length > 60) {
      fieldErrors.firstName =
        "First name must be between 1 and 60 characters long.";
    } else {
      firstName = fn;
    }
    if (body.lastName !== undefined && body.lastName !== null) {
      if (typeof body.lastName !== "string") {
        fieldErrors.lastName = "Last name must be a string.";
      } else {
        const ln = body.lastName.trim();
        if (ln.length > 60) {
          fieldErrors.lastName = "Last name must not exceed 60 characters.";
        } else {
          lastName = ln;
        }
      }
    }
  } else {
    fieldErrors.fullName = "Full name (or firstName) is required.";
  }

  let phone: string | null = null;
  if (body.phone !== undefined && body.phone !== null && body.phone !== "") {
    if (typeof body.phone !== "string") {
      fieldErrors.phone = "Phone number must be a string.";
    } else {
      const trimmedPhone = body.phone.trim();
      const digitsOnly = trimmedPhone.replace(/\D/g, "");
      if (
        !PHONE_ALLOWED_REGEX.test(trimmedPhone) ||
        digitsOnly.length < 7 ||
        digitsOnly.length > 15
      ) {
        fieldErrors.phone = "Phone number must contain 7 to 15 digits.";
      } else {
        phone = trimmedPhone;
      }
    }
  }

  let dateOfBirth: Date | null = null;
  if (
    body.dateOfBirth !== undefined &&
    body.dateOfBirth !== null &&
    body.dateOfBirth !== ""
  ) {
    if (
      typeof body.dateOfBirth !== "string" ||
      !ISO_DATE_REGEX.test(body.dateOfBirth.trim())
    ) {
      fieldErrors.dateOfBirth =
        "Date of birth must be a valid ISO date string (YYYY-MM-DD).";
    } else {
      const [y, m, d] = body.dateOfBirth.trim().split("-").map(Number);
      const parsed = new Date(Date.UTC(y, m - 1, d));
      if (
        parsed.getUTCFullYear() !== y ||
        parsed.getUTCMonth() !== m - 1 ||
        parsed.getUTCDate() !== d ||
        parsed.getTime() > Date.now()
      ) {
        fieldErrors.dateOfBirth = "Date of birth is invalid.";
      } else {
        dateOfBirth = parsed;
      }
    }
  }

  const { requirementId, claimToken } = validateOptionalClaimFields(
    body,
    fieldErrors
  );

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      email,
      password,
      firstName,
      lastName,
      phone,
      dateOfBirth,
      requirementId,
      claimToken,
    },
  };
}

export function validateLoginInput(
  body: unknown
): ValidationResult<ValidatedLoginInput> {
  if (!isPlainRecord(body)) {
    return {
      ok: false,
      fieldErrors: { body: "Request body must be a JSON object." },
    };
  }

  const fieldErrors: Record<string, string> = {};

  let email = "";
  if (typeof body.email !== "string") {
    fieldErrors.email = "Email address is required.";
  } else {
    const normalized = body.email.trim().toLowerCase();
    if (
      normalized.length === 0 ||
      normalized.length > 254 ||
      !EMAIL_REGEX.test(normalized)
    ) {
      fieldErrors.email = "A valid email address is required.";
    } else {
      email = normalized;
    }
  }

  let password = "";
  if (
    typeof body.password !== "string" ||
    body.password.length === 0 ||
    body.password.length > 128
  ) {
    fieldErrors.password = "Password is required.";
  } else {
    password = body.password;
  }

  const { requirementId, claimToken } = validateOptionalClaimFields(
    body,
    fieldErrors
  );

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      email,
      password,
      requirementId,
      claimToken,
    },
  };
}

export function validateLinkRequirementInput(
  body: unknown
): ValidationResult<ValidatedLinkRequirementInput> {
  if (!isPlainRecord(body)) {
    return {
      ok: false,
      fieldErrors: { body: "Request body must be a JSON object." },
    };
  }

  const fieldErrors: Record<string, string> = {};
  const { requirementId, claimToken } = validateOptionalClaimFields(
    body,
    fieldErrors
  );

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      requirementId,
      claimToken,
    },
  };
}

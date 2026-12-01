import {
  RoleName,
  UserStatus,
  type PrismaClient,
} from "../../app/generated/prisma/client.ts";
import { hashPassword } from "./password.ts";
import { validateRegisterInput } from "../validation/auth.ts";

export type BootstrapAdminErrorCode =
  | "VALIDATION_ERROR"
  | "ADMIN_ROLE_MISSING"
  | "ADMIN_ALREADY_EXISTS"
  | "EMAIL_ALREADY_EXISTS"
  | "PHONE_ALREADY_EXISTS";

export class BootstrapAdminError extends Error {
  readonly code: BootstrapAdminErrorCode;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    code: BootstrapAdminErrorCode,
    message: string,
    fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = "BootstrapAdminError";
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export interface BootstrapAdminInput {
  email: string;
  password: string;
  firstName: string;
  lastName?: string;
  phone?: string | null;
}

export interface BootstrapAdminResult {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: RoleName;
}

export async function bootstrapInitialAdmin(
  db: PrismaClient,
  rawInput: BootstrapAdminInput
): Promise<BootstrapAdminResult> {
  const validation = validateRegisterInput({
    email: rawInput.email,
    password: rawInput.password,
    firstName: rawInput.firstName,
    lastName: rawInput.lastName ?? "",
    phone: rawInput.phone ?? null,
  });

  if (!validation.ok) {
    throw new BootstrapAdminError(
      "VALIDATION_ERROR",
      "Invalid admin bootstrap input.",
      validation.fieldErrors
    );
  }

  const input = validation.data;
  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('rbac:last_active_admin_guard'))`;

    const adminRole = await tx.role.findUnique({
      where: { name: RoleName.ADMIN },
      select: { id: true, name: true },
    });
    if (!adminRole) {
      throw new BootstrapAdminError(
        "ADMIN_ROLE_MISSING",
        "ADMIN role is not seeded in the database. Run prisma/seed.ts first."
      );
    }

    const existingAdmin = await tx.userRole.findFirst({
      where: { roleId: adminRole.id },
      select: { userId: true },
    });
    if (existingAdmin) {
      throw new BootstrapAdminError(
        "ADMIN_ALREADY_EXISTS",
        "An initial ADMIN account already exists. Aborting without creating a duplicate initial admin."
      );
    }

    const existingEmail = await tx.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existingEmail) {
      throw new BootstrapAdminError(
        "EMAIL_ALREADY_EXISTS",
        "An account with this email already exists. Aborting without promoting the existing account."
      );
    }

    if (input.phone) {
      const existingPhone = await tx.user.findUnique({
        where: { phone: input.phone },
        select: { id: true },
      });
      if (existingPhone) {
        throw new BootstrapAdminError(
          "PHONE_ALREADY_EXISTS",
          "An account with this phone number already exists."
        );
      }
    }

    const createdUser = await tx.user.create({
      data: {
        email: input.email,
        phone: input.phone,
        passwordHash,
        status: UserStatus.ACTIVE,
        passwordChangedAt: now,
        staffProfile: {
          create: {
            firstName: input.firstName,
            lastName: input.lastName,
            department: "Administration",
          },
        },
        userRoles: {
          create: {
            roleId: adminRole.id,
          },
        },
      },
      select: {
        id: true,
        email: true,
        staffProfile: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: createdUser.id,
        actorType: RoleName.ADMIN,
        action: "ADMIN_BOOTSTRAPPED",
        entityId: createdUser.id,
        entityType: "User",
        newValue: {
          email: createdUser.email,
          role: RoleName.ADMIN,
        },
      },
    });

    return {
      userId: createdUser.id,
      email: createdUser.email,
      firstName: createdUser.staffProfile?.firstName ?? input.firstName,
      lastName: createdUser.staffProfile?.lastName ?? input.lastName,
      role: RoleName.ADMIN,
    };
  });
}

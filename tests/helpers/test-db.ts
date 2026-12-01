import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../app/generated/prisma/client.ts";

const FORBIDDEN_TEST_DB_NAMES = new Set([
  "meal_service",
  "postgres",
  "production",
  "prod",
  "main",
]);

export function validateTestDatabaseUrl(
  testUrl: string | undefined,
  devUrl?: string | undefined
): string {
  const trimmed = testUrl?.trim();
  if (!trimmed) {
    throw new Error(
      "Refusing to run integration tests: TEST_DATABASE_URL is required. Never fall back to DATABASE_URL."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("TEST_DATABASE_URL must be a valid PostgreSQL connection URL.");
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error("TEST_DATABASE_URL must use the postgresql:// or postgres:// scheme.");
  }

  const dbName = parsed.pathname.replace(/^\/+/, "").toLowerCase();
  if (!dbName) {
    throw new Error("TEST_DATABASE_URL must specify a database name.");
  }

  if (FORBIDDEN_TEST_DB_NAMES.has(dbName) || !dbName.includes("test")) {
    throw new Error(
      `Refusing to run integration tests against non-test database "${dbName}". TEST_DATABASE_URL must target an isolated database whose name contains "test" (e.g. meal_service_test).`
    );
  }

  if (devUrl && devUrl.trim().length > 0) {
    try {
      const devParsed = new URL(devUrl.trim());
      const devDbName = devParsed.pathname.replace(/^\/+/, "").toLowerCase();
      if (!devDbName.includes("test")) {
        if (trimmed === devUrl.trim() || dbName === devDbName) {
          throw new Error(
            "Refusing to run integration tests: TEST_DATABASE_URL must not match DATABASE_URL."
          );
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("must not match DATABASE_URL")) {
        throw err;
      }
    }
  }

  return trimmed;
}

export function resolveIsolatedTestDatabaseUrl(): string {
  return validateTestDatabaseUrl(
    process.env.TEST_DATABASE_URL,
    process.env.DATABASE_URL
  );
}

export function createTestPrismaClient(): PrismaClient {
  const connectionString = resolveIsolatedTestDatabaseUrl();
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}

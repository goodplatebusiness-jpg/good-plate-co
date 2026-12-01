import { PrismaClient } from "../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const rawPoolMax = Number.parseInt(process.env.PG_POOL_MAX ?? "5", 10);
const poolMax =
  Number.isSafeInteger(rawPoolMax) && rawPoolMax >= 1 && rawPoolMax <= 20
    ? rawPoolMax
    : 5;

const adapter = new PrismaPg({
  connectionString,
  max: poolMax,
});

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
  });

globalForPrisma.prisma = prisma;
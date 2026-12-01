import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../app/generated/prisma/client.ts";
import { collectEmailSecretsForRedaction } from "../lib/email/config.ts";
import {
  DEFAULT_EMAIL_RECOVERY_BATCH_SIZE,
  MAX_EMAIL_RECOVERY_BATCH_SIZE,
  runBusinessEmailRecoveryCycle,
} from "../lib/email/business-lead-notification.ts";
import { sanitizeErrorText } from "../lib/whatsapp/errors.ts";

const DEFAULT_WATCH_INTERVAL_MS = 60_000;
const MIN_WATCH_INTERVAL_MS = 5_000;
const MAX_WATCH_INTERVAL_MS = 3_600_000;

interface ParsedCliArgs {
  mode: "once" | "watch";
  intervalMs: number;
  batchSize: number;
}

function parseIntArg(
  rawValue: string,
  flagName: string,
  min: number,
  max: number
): number {
  if (!/^\d+$/.test(rawValue)) {
    throw new Error(`${flagName} must be an integer between ${min} and ${max}.`);
  }
  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${flagName} must be between ${min} and ${max}.`);
  }
  return parsed;
}

function parseCliArgs(argv: readonly string[]): ParsedCliArgs {
  let mode: "once" | "watch" = "once";
  let intervalMs = DEFAULT_WATCH_INTERVAL_MS;
  let batchSize = DEFAULT_EMAIL_RECOVERY_BATCH_SIZE;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "--once") {
      mode = "once";
    } else if (arg === "--watch") {
      mode = "watch";
    } else if (arg.startsWith("--interval-ms=")) {
      intervalMs = parseIntArg(
        arg.slice("--interval-ms=".length),
        "--interval-ms",
        MIN_WATCH_INTERVAL_MS,
        MAX_WATCH_INTERVAL_MS
      );
    } else if (arg === "--interval-ms") {
      const next = argv[++i] ?? "";
      intervalMs = parseIntArg(
        next,
        "--interval-ms",
        MIN_WATCH_INTERVAL_MS,
        MAX_WATCH_INTERVAL_MS
      );
    } else if (arg.startsWith("--batch-size=")) {
      batchSize = parseIntArg(
        arg.slice("--batch-size=".length),
        "--batch-size",
        1,
        MAX_EMAIL_RECOVERY_BATCH_SIZE
      );
    } else if (arg === "--batch-size") {
      const next = argv[++i] ?? "";
      batchSize = parseIntArg(
        next,
        "--batch-size",
        1,
        MAX_EMAIL_RECOVERY_BATCH_SIZE
      );
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  return { mode, intervalMs, batchSize };
}

function logSanitizedError(prefix: string, err: unknown): void {
  const secrets = [
    process.env.DATABASE_URL?.trim(),
    process.env.TEST_DATABASE_URL?.trim(),
    ...collectEmailSecretsForRedaction(),
  ];
  const raw = err instanceof Error ? err.message : String(err);
  const clean = sanitizeErrorText(raw, secrets);
  console.error(JSON.stringify({ level: "error", event: prefix, message: clean }));
}

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run business-email-worker.");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  let shuttingDown = false;
  let activeCycle: Promise<void> | null = null;
  let sleepTimer: ReturnType<typeof setTimeout> | null = null;
  let resolveSleep: (() => void) | null = null;

  const requestShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(
      JSON.stringify({
        level: "info",
        event: "business_email_worker_shutdown_requested",
        signal,
      })
    );
    if (sleepTimer) {
      clearTimeout(sleepTimer);
      sleepTimer = null;
    }
    if (resolveSleep) {
      const wakeup = resolveSleep;
      resolveSleep = null;
      wakeup();
    }
  };

  process.on("SIGINT", () => requestShutdown("SIGINT"));
  process.on("SIGTERM", () => requestShutdown("SIGTERM"));

  const runCycle = async () => {
    const report = await runBusinessEmailRecoveryCycle({
      db: prisma,
      env: process.env,
      batchSize: args.batchSize,
    });
    console.log(
      JSON.stringify({
        level: "info",
        event: "business_email_recovery_cycle_completed",
        ...report,
      })
    );
  };

  try {
    if (args.mode === "once") {
      activeCycle = runCycle();
      await activeCycle;
      activeCycle = null;
      return;
    }

    console.log(
      JSON.stringify({
        level: "info",
        event: "business_email_worker_watch_started",
        intervalMs: args.intervalMs,
        batchSize: args.batchSize,
      })
    );

    while (!shuttingDown) {
      try {
        activeCycle = runCycle();
        await activeCycle;
      } catch (cycleErr) {
        logSanitizedError("business_email_recovery_cycle_failed", cycleErr);
      } finally {
        activeCycle = null;
      }

      if (shuttingDown) break;

      await new Promise<void>((resolve) => {
        resolveSleep = resolve;
        sleepTimer = setTimeout(() => {
          sleepTimer = null;
          resolveSleep = null;
          resolve();
        }, args.intervalMs);
      });
    }
  } finally {
    if (activeCycle) {
      await activeCycle.catch((err) =>
        logSanitizedError("business_email_recovery_shutdown_error", err)
      );
    }
    await prisma.$disconnect();
    console.log(
      JSON.stringify({
        level: "info",
        event: "business_email_worker_stopped",
      })
    );
  }
}

main().catch((err) => {
  logSanitizedError("business_email_worker_fatal_error", err);
  process.exitCode = 1;
});

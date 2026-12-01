import "dotenv/config";
import { pathToFileURL } from "node:url";
import { runBusinessEmailRecoveryCycle } from "../lib/email/index.ts";

/**
 * CLI entry point for scheduled / cron execution of failed business email recovery.
 * Fails closed when EMAIL_ENABLED is not "true" and exits non-zero on config/runtime errors.
 */
async function main(): Promise<void> {
  const report = await runBusinessEmailRecoveryCycle();
  console.log(JSON.stringify(report));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error(
        "Email recovery cycle failed:",
        err instanceof Error ? err.message : String(err)
      );
      process.exit(1);
    });
}

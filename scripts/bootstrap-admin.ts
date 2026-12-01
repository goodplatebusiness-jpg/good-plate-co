import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as inputStream, stdout as outputStream } from "node:process";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../app/generated/prisma/client.ts";
import {
  BootstrapAdminError,
  bootstrapInitialAdmin,
} from "../lib/auth/bootstrap-admin.ts";

async function promptHidden(promptLabel: string): Promise<string> {
  if (!inputStream.isTTY || !outputStream.isTTY) {
    throw new Error(
      "BOOTSTRAP_ADMIN_PASSWORD is required when running non-interactively."
    );
  }

  outputStream.write(promptLabel);
  return new Promise<string>((resolve, reject) => {
    const wasRaw = inputStream.isRaw;
    inputStream.setRawMode(true);
    inputStream.resume();

    let value = "";
    const cleanup = () => {
      inputStream.removeListener("data", onData);
      inputStream.setRawMode(Boolean(wasRaw));
      inputStream.pause();
    };

    const onData = (chunk: Buffer) => {
      const str = chunk.toString("utf8");
      for (const ch of str) {
        if (ch === "\r" || ch === "\n") {
          outputStream.write("\n");
          cleanup();
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          outputStream.write("\n");
          cleanup();
          reject(new Error("Bootstrap cancelled by user."));
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
          }
          continue;
        }
        value += ch;
      }
    };

    inputStream.on("data", onData);
  });
}

async function resolveInputFromEnvOrPrompt() {
  const envEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
  const envPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const envFirstName = process.env.BOOTSTRAP_ADMIN_FIRST_NAME?.trim();
  const envLastName = process.env.BOOTSTRAP_ADMIN_LAST_NAME?.trim() ?? "";
  const envPhone = process.env.BOOTSTRAP_ADMIN_PHONE?.trim() || null;

  if (envEmail && envPassword && envFirstName) {
    return {
      email: envEmail,
      password: envPassword,
      firstName: envFirstName,
      lastName: envLastName,
      phone: envPhone,
    };
  }

  if (!inputStream.isTTY || !outputStream.isTTY) {
    throw new Error(
      "Missing required environment variables: BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD, BOOTSTRAP_ADMIN_FIRST_NAME."
    );
  }

  const rl = readline.createInterface({
    input: inputStream,
    output: outputStream,
  });

  try {
    const email =
      envEmail || (await rl.question("Admin Email: ")).trim();
    const firstName =
      envFirstName || (await rl.question("Admin First Name: ")).trim();
    const lastName =
      envLastName || (await rl.question("Admin Last Name (optional): ")).trim();
    const phoneInput =
      envPhone ?? (await rl.question("Admin Phone (optional): ")).trim();
    rl.close();

    const password = envPassword ?? (await promptHidden("Admin Password (hidden): "));
    const confirm = envPassword ?? (await promptHidden("Confirm Password (hidden): "));
    if (!envPassword && password !== confirm) {
      throw new Error("Passwords do not match.");
    }

    return {
      email,
      password,
      firstName,
      lastName,
      phone: phoneInput.length > 0 ? phoneInput : null,
    };
  } catch (error) {
    rl.close();
    throw error;
  }
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set.");
  }

  const credentials = await resolveInputFromEnvOrPrompt();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const created = await bootstrapInitialAdmin(prisma, credentials);
    console.log(
      JSON.stringify({
        created: true,
        userId: created.userId,
        email: created.email,
        firstName: created.firstName,
        lastName: created.lastName,
        role: created.role,
      })
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  if (err instanceof BootstrapAdminError) {
    console.error(
      JSON.stringify({
        created: false,
        code: err.code,
        message: err.message,
        ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
      })
    );
  } else {
    console.error(
      JSON.stringify({
        created: false,
        code: "BOOTSTRAP_FAILED",
        message: err instanceof Error ? err.message : String(err),
      })
    );
  }
  process.exitCode = 1;
});

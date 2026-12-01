import argon2 from "argon2";

const ARGON2_OPTIONS: argon2.HashOptions & { raw?: false } = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
  raw: false,
};

const MAX_CONCURRENT_ARGON2 = 4;
let activeCount = 0;
const waitQueue: Array<() => void> = [];

async function withArgon2Slot<T>(task: () => Promise<T>): Promise<T> {
  if (activeCount >= MAX_CONCURRENT_ARGON2) {
    await new Promise<void>((resolve) => {
      waitQueue.push(resolve);
    });
  }

  activeCount += 1;
  try {
    return await task();
  } finally {
    activeCount -= 1;
    const next = waitQueue.shift();
    if (next) {
      next();
    }
  }
}

export async function hashPassword(password: string): Promise<string> {
  return withArgon2Slot(() => argon2.hash(password, ARGON2_OPTIONS));
}

export async function verifyPassword(
  hash: string,
  password: string
): Promise<boolean> {
  try {
    return await withArgon2Slot(() => argon2.verify(hash, password));
  } catch {
    return false;
  }
}

let dummyHashPromise: Promise<string> | null = null;

async function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword("dummy-timing-check-password-only");
  }
  return dummyHashPromise;
}

export async function verifyDummyPassword(password: string): Promise<void> {
  const dummyHash = await getDummyHash();
  await verifyPassword(dummyHash, password);
}

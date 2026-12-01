interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const BUCKET_CONFIG = {
  login: { maxRequests: 30, windowMs: 15 * 60 * 1000 },
  register: { maxRequests: 20, windowMs: 15 * 60 * 1000 },
  requirements: { maxRequests: 15, windowMs: 15 * 60 * 1000 },
  requirementRead: { maxRequests: 60, windowMs: 15 * 60 * 1000 },
  requirementInterest: { maxRequests: 20, windowMs: 15 * 60 * 1000 },
  whatsappConsent: { maxRequests: 10, windowMs: 15 * 60 * 1000 },
  adminLeads: { maxRequests: 60, windowMs: 15 * 60 * 1000 },
} as const;

export const RATE_LIMIT_CONFIG = BUCKET_CONFIG;
export type RateLimitBucket = keyof typeof BUCKET_CONFIG;

const MAX_STORE_ENTRIES_BEFORE_PRUNE = 1000;
const PRUNE_INTERVAL_MS = 60 * 1000;
const MAX_WINDOW_MS = Math.max(
  BUCKET_CONFIG.login.windowMs,
  BUCKET_CONFIG.register.windowMs,
  BUCKET_CONFIG.requirements.windowMs,
  BUCKET_CONFIG.requirementInterest.windowMs,
  BUCKET_CONFIG.whatsappConsent.windowMs,
  BUCKET_CONFIG.adminLeads.windowMs
);

const globalForRateLimit = globalThis as unknown as {
  __maushuuRateLimits?: Map<string, RateLimitEntry>;
  __maushuuRateLimitsLastPruneAt?: number;
};

const store =
  globalForRateLimit.__maushuuRateLimits ??
  (globalForRateLimit.__maushuuRateLimits = new Map<string, RateLimitEntry>());

function pruneExpiredEntries(now: number): void {
  const lastPrune = globalForRateLimit.__maushuuRateLimitsLastPruneAt ?? 0;
  if (
    store.size <= MAX_STORE_ENTRIES_BEFORE_PRUNE &&
    now - lastPrune < PRUNE_INTERVAL_MS
  ) {
    return;
  }

  globalForRateLimit.__maushuuRateLimitsLastPruneAt = now;
  const globalCutoff = now - MAX_WINDOW_MS;

  for (const [key, entry] of store.entries()) {
    const bucket = key.split(":", 1)[0] as RateLimitBucket | undefined;
    const windowMs =
      bucket && bucket in BUCKET_CONFIG
        ? BUCKET_CONFIG[bucket].windowMs
        : MAX_WINDOW_MS;
    const cutoff = Math.max(globalCutoff, now - windowMs);
    const active = entry.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      store.delete(key);
    } else if (active.length !== entry.timestamps.length) {
      store.set(key, { timestamps: active });
    }
  }
}

export function checkRateLimit(
  bucket: RateLimitBucket,
  ipAddress: string,
  now: number = Date.now()
): RateLimitResult {
  pruneExpiredEntries(now);

  const { maxRequests, windowMs } = BUCKET_CONFIG[bucket];
  const key = `${bucket}:${ipAddress}`;
  const cutoff = now - windowMs;

  const existing = store.get(key);
  const recent = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (recent.length >= maxRequests) {
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    store.set(key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  store.set(key, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - recent.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitForTests(): void {
  store.clear();
  globalForRateLimit.__maushuuRateLimitsLastPruneAt = 0;
}

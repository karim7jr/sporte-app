import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

const MEMORY_CLEANUP_THRESHOLD = 2000;
const memoryRateStore = new Map<string, number[]>();
const memoryLockoutStore = new Map<
  string,
  { failures: number; lockedUntil: number; firstFailureAt: number }
>();
const memoryQuotaStore = new Map<string, number>();

let cachedRedis: Redis | null | undefined;
const ratelimiters = new Map<string, Ratelimit>();

const PROMO_MAX_INVALID_ATTEMPTS = 5;
const PROMO_FAILURE_WINDOW_SEC = 15 * 60;
const PROMO_LOCKOUT_DURATION_SEC = 15 * 60;

function getUpstashRedis(): Redis | null {
  if (cachedRedis !== undefined) return cachedRedis;
  const url = (process.env.UPSTASH_REDIS_REST_URL ?? '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();
  if (!url || !token) {
    cachedRedis = null;
    return null;
  }
  cachedRedis = new Redis({ url, token });
  return cachedRedis;
}

function getUpstashLimiter(
  bucket: string,
  maxRequests: number,
  windowSec: number
): Ratelimit | null {
  const redis = getUpstashRedis();
  if (!redis) return null;
  const key = `${bucket}:${maxRequests}:${windowSec}`;
  const existing = ratelimiters.get(key);
  if (existing) return existing;
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(maxRequests, `${windowSec} s`),
    prefix: `sf_rl:${bucket}`,
  });
  ratelimiters.set(key, limiter);
  return limiter;
}

function checkFallbackMemoryRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: true; remaining: number } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  if (memoryRateStore.size > MEMORY_CLEANUP_THRESHOLD) {
    for (const [k, timestamps] of memoryRateStore.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) memoryRateStore.delete(k);
      else memoryRateStore.set(k, fresh);
    }
  }
  const prev = memoryRateStore.get(key) ?? [];
  const active = prev.filter((t) => t > cutoff);
  if (active.length >= maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    memoryRateStore.set(key, active);
    return { allowed: false, retryAfterSec };
  }
  active.push(now);
  memoryRateStore.set(key, active);
  return { allowed: true, remaining: Math.max(0, maxRequests - active.length) };
}

export async function checkDistributedRateLimit(input: {
  bucket: string;
  identifier: string;
  maxRequests: number;
  windowSec?: number;
}): Promise<
  | { allowed: true; remaining: number; provider: 'upstash' | 'memory' }
  | { allowed: false; retryAfterSec: number; provider: 'upstash' | 'memory' }
> {
  const windowSec = Math.max(1, Math.round(input.windowSec ?? 60));
  const limiter = getUpstashLimiter(input.bucket, input.maxRequests, windowSec);
  if (limiter) {
    try {
      const res = await limiter.limit(input.identifier);
      if (!res.success) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil((res.reset - Date.now()) / 1000)
        );
        return { allowed: false, retryAfterSec, provider: 'upstash' };
      }
      return {
        allowed: true,
        remaining: Math.max(0, res.remaining),
        provider: 'upstash',
      };
    } catch {
      // Fall through to memory limiter if Redis is temporarily unreachable
    }
  }

  const mem = checkFallbackMemoryRateLimit(
    `${input.bucket}:${input.identifier}`,
    input.maxRequests,
    windowSec * 1000
  );
  return mem.allowed
    ? { allowed: true, remaining: mem.remaining, provider: 'memory' }
    : { allowed: false, retryAfterSec: mem.retryAfterSec, provider: 'memory' };
}

export async function getPromoLockoutStatus(identifier: string): Promise<{
  locked: boolean;
  retryAfterSec: number;
}> {
  const redis = getUpstashRedis();
  if (redis) {
    try {
      const lockKey = `sf_promo_lock:${identifier}`;
      const ttl = await redis.ttl(lockKey);
      if (ttl > 0) {
        return { locked: true, retryAfterSec: ttl };
      }
      return { locked: false, retryAfterSec: 0 };
    } catch {
      // Fallback below
    }
  }

  const rec = memoryLockoutStore.get(identifier);
  if (rec && rec.lockedUntil > Date.now()) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((rec.lockedUntil - Date.now()) / 1000)),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

export async function recordPromoInvalidAttempt(identifier: string): Promise<{
  lockedNow: boolean;
  retryAfterSec: number;
}> {
  const redis = getUpstashRedis();
  if (redis) {
    try {
      const failKey = `sf_promo_fail:${identifier}`;
      const lockKey = `sf_promo_lock:${identifier}`;
      const count = await redis.incr(failKey);
      if (count === 1) {
        await redis.expire(failKey, PROMO_FAILURE_WINDOW_SEC);
      }
      if (count >= PROMO_MAX_INVALID_ATTEMPTS) {
        await redis.set(lockKey, '1', { ex: PROMO_LOCKOUT_DURATION_SEC });
        return { lockedNow: true, retryAfterSec: PROMO_LOCKOUT_DURATION_SEC };
      }
      return { lockedNow: false, retryAfterSec: 0 };
    } catch {
      // Fallback below
    }
  }

  const now = Date.now();
  const prev = memoryLockoutStore.get(identifier);
  const withinWindow =
    prev && now - prev.firstFailureAt < PROMO_FAILURE_WINDOW_SEC * 1000;
  const failures = withinWindow ? prev.failures + 1 : 1;
  const firstFailureAt = withinWindow ? prev.firstFailureAt : now;
  const lockedUntil =
    failures >= PROMO_MAX_INVALID_ATTEMPTS
      ? now + PROMO_LOCKOUT_DURATION_SEC * 1000
      : 0;
  memoryLockoutStore.set(identifier, { failures, lockedUntil, firstFailureAt });
  if (lockedUntil > now) {
    return { lockedNow: true, retryAfterSec: PROMO_LOCKOUT_DURATION_SEC };
  }
  return { lockedNow: false, retryAfterSec: 0 };
}

export async function clearPromoInvalidAttempts(
  identifier: string
): Promise<void> {
  memoryLockoutStore.delete(identifier);
  const redis = getUpstashRedis();
  if (redis) {
    try {
      await redis.del(`sf_promo_fail:${identifier}`, `sf_promo_lock:${identifier}`);
    } catch {
      // Best-effort cleanup
    }
  }
}

export function getUtcDayKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export async function consumeAssistantDailyQuota(input: {
  uid: string;
  limit: number;
  firestoreFallback?: (args: {
    uid: string;
    limit: number;
    dayKey: string;
  }) => Promise<{
    allowed: boolean;
    used: number;
    limit: number;
    remaining: number;
  }>;
}): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  resetAtIso: string;
}> {
  const now = new Date();
  const dayKey = now.toISOString().slice(0, 10);
  const endOfUtcDay = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const secondsUntilReset = Math.max(
    60,
    Math.ceil((endOfUtcDay - now.getTime()) / 1000)
  );
  const resetAtIso = new Date(endOfUtcDay).toISOString();

  const redis = getUpstashRedis();
  if (redis) {
    try {
      const key = `sf_ai_quota:${input.uid}:${dayKey}`;
      const currentRaw = await redis.get<number>(key);
      const current = typeof currentRaw === 'number' ? currentRaw : Number(currentRaw ?? 0);
      if (current >= input.limit) {
        return {
          allowed: false,
          used: current,
          limit: input.limit,
          remaining: 0,
          resetAtIso,
        };
      }
      const next = await redis.incr(key);
      if (next === 1) {
        await redis.expire(key, secondsUntilReset);
      }
      if (next > input.limit) {
        return {
          allowed: false,
          used: input.limit,
          limit: input.limit,
          remaining: 0,
          resetAtIso,
        };
      }
      return {
        allowed: true,
        used: next,
        limit: input.limit,
        remaining: Math.max(0, input.limit - next),
        resetAtIso,
      };
    } catch {
      // Fall through to Firestore fallback
    }
  }

  if (input.firestoreFallback) {
    try {
      const fb = await input.firestoreFallback({
        uid: input.uid,
        limit: input.limit,
        dayKey,
      });
      return { ...fb, resetAtIso };
    } catch {
      // Fall through to memory fallback
    }
  }

  const memKey = `${input.uid}:${dayKey}`;
  const prev = memoryQuotaStore.get(memKey) ?? 0;
  if (prev >= input.limit) {
    return {
      allowed: false,
      used: prev,
      limit: input.limit,
      remaining: 0,
      resetAtIso,
    };
  }
  const next = prev + 1;
  memoryQuotaStore.set(memKey, next);
  return {
    allowed: true,
    used: next,
    limit: input.limit,
    remaining: Math.max(0, input.limit - next),
    resetAtIso,
  };
}

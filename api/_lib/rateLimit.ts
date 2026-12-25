import type { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';

const MEMORY_CLEANUP_THRESHOLD = 2000;
const memoryRateStore = new Map<string, number[]>();
const memoryLockoutStore = new Map<
  string,
  { failures: number; lockedUntil: number; firstFailureAt: number }
>();
const memoryQuotaStore = new Map<string, number>();

let cachedRedis: Redis | null | undefined;
let cachedRatelimitCtor: typeof Ratelimit | null | undefined;
let redisBackoffUntil = 0;
const ratelimiters = new Map<string, Ratelimit>();

const PROMO_MAX_INVALID_ATTEMPTS = 5;
const PROMO_FAILURE_WINDOW_SEC = 15 * 60;
const PROMO_LOCKOUT_DURATION_SEC = 15 * 60;
const UPSTASH_OPERATION_TIMEOUT_MS = 2500;
const UPSTASH_BACKOFF_DURATION_MS = 60_000;

export function isValidUpstashRestUrl(rawUrl: string | undefined | null): boolean {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (
    trimmed.includes('<') ||
    trimmed.includes('>') ||
    trimmed.includes('your-') ||
    trimmed.includes('example.com')
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

async function withRedisTimeout<T>(op: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      op(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Upstash Redis request timed out'));
        }, UPSTASH_OPERATION_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function getUpstashRedisAsync(): Promise<Redis | null> {
  if (Date.now() < redisBackoffUntil) return null;
  if (cachedRedis !== undefined) return cachedRedis;
  const url = (process.env.UPSTASH_REDIS_REST_URL ?? '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();
  if (!token || !isValidUpstashRestUrl(url)) {
    cachedRedis = null;
    return null;
  }
  try {
    const redisMod = (await import('@upstash/redis')) as {
      Redis?: typeof Redis;
      default?: { Redis?: typeof Redis };
    };
    const RedisCtor = redisMod.Redis ?? redisMod.default?.Redis;
    if (typeof RedisCtor !== 'function') {
      console.error('[rateLimit] @upstash/redis did not export Redis constructor.');
      cachedRedis = null;
      return null;
    }
    cachedRedis = new RedisCtor({ url, token });
  } catch (err) {
    console.error('[rateLimit] Failed to lazily initialize Upstash Redis:', err);
    redisBackoffUntil = Date.now() + UPSTASH_BACKOFF_DURATION_MS;
    cachedRedis = null;
  }
  return cachedRedis;
}

async function getUpstashLimiterAsync(
  bucket: string,
  maxRequests: number,
  windowSec: number
): Promise<Ratelimit | null> {
  const redis = await getUpstashRedisAsync();
  if (!redis) return null;
  const key = `${bucket}:${maxRequests}:${windowSec}`;
  const existing = ratelimiters.get(key);
  if (existing) return existing;

  try {
    if (cachedRatelimitCtor === undefined) {
      const rlMod = (await import('@upstash/ratelimit')) as {
        Ratelimit?: typeof Ratelimit;
        default?: { Ratelimit?: typeof Ratelimit };
      };
      const Ctor = rlMod.Ratelimit ?? rlMod.default?.Ratelimit;
      cachedRatelimitCtor = typeof Ctor === 'function' ? Ctor : null;
    }
    if (!cachedRatelimitCtor) {
      console.error('[rateLimit] @upstash/ratelimit did not export Ratelimit class.');
      return null;
    }
    const limiter = new cachedRatelimitCtor({
      redis,
      limiter: cachedRatelimitCtor.slidingWindow(maxRequests, `${windowSec} s`),
      prefix: `sf_rl:${bucket}`,
    });
    ratelimiters.set(key, limiter);
    return limiter;
  } catch (err) {
    console.error('[rateLimit] Failed to lazily initialize Upstash Ratelimit:', err);
    redisBackoffUntil = Date.now() + UPSTASH_BACKOFF_DURATION_MS;
    return null;
  }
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
  const limiter = await getUpstashLimiterAsync(
    input.bucket,
    input.maxRequests,
    windowSec
  );
  if (limiter) {
    try {
      const res = await withRedisTimeout(() => limiter.limit(input.identifier));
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
      redisBackoffUntil = Date.now() + UPSTASH_BACKOFF_DURATION_MS;
      // Fall through to memory limiter if Redis is invalid or unreachable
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
  const redis = await getUpstashRedisAsync();
  if (redis) {
    try {
      const lockKey = `sf_promo_lock:${identifier}`;
      const ttl = await withRedisTimeout(() => redis.ttl(lockKey));
      if (ttl > 0) {
        return { locked: true, retryAfterSec: ttl };
      }
      return { locked: false, retryAfterSec: 0 };
    } catch {
      redisBackoffUntil = Date.now() + UPSTASH_BACKOFF_DURATION_MS;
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
  const redis = await getUpstashRedisAsync();
  if (redis) {
    try {
      const failKey = `sf_promo_fail:${identifier}`;
      const lockKey = `sf_promo_lock:${identifier}`;
      const count = await withRedisTimeout(() => redis.incr(failKey));
      if (count === 1) {
        await withRedisTimeout(() =>
          redis.expire(failKey, PROMO_FAILURE_WINDOW_SEC)
        );
      }
      if (count >= PROMO_MAX_INVALID_ATTEMPTS) {
        await withRedisTimeout(() =>
          redis.set(lockKey, '1', { ex: PROMO_LOCKOUT_DURATION_SEC })
        );
        return { lockedNow: true, retryAfterSec: PROMO_LOCKOUT_DURATION_SEC };
      }
      return { lockedNow: false, retryAfterSec: 0 };
    } catch {
      redisBackoffUntil = Date.now() + UPSTASH_BACKOFF_DURATION_MS;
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
  const redis = await getUpstashRedisAsync();
  if (redis) {
    try {
      await withRedisTimeout(() =>
        redis.del(`sf_promo_fail:${identifier}`, `sf_promo_lock:${identifier}`)
      );
    } catch {
      redisBackoffUntil = Date.now() + UPSTASH_BACKOFF_DURATION_MS;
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

  const redis = await getUpstashRedisAsync();
  if (redis) {
    try {
      const key = `sf_ai_quota:${input.uid}:${dayKey}`;
      const currentRaw = await withRedisTimeout(() => redis.get<number>(key));
      const current =
        typeof currentRaw === 'number' ? currentRaw : Number(currentRaw ?? 0);
      if (current >= input.limit) {
        return {
          allowed: false,
          used: current,
          limit: input.limit,
          remaining: 0,
          resetAtIso,
        };
      }
      const next = await withRedisTimeout(() => redis.incr(key));
      if (next === 1) {
        await withRedisTimeout(() => redis.expire(key, secondsUntilReset));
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
      redisBackoffUntil = Date.now() + UPSTASH_BACKOFF_DURATION_MS;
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

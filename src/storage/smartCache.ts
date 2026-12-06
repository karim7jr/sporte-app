const CACHE_PREFIX = 'strength_fitness_cache_v1:';

interface CacheEnvelope<T> {
  value: T;
  expiresAt: number;
  cachedAt: number;
}

function getSafeStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getCached<T>(key: string): T | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof parsed.expiresAt !== 'number'
    ) {
      storage.removeItem(`${CACHE_PREFIX}${key}`);
      return null;
    }
    if (Date.now() > parsed.expiresAt) {
      storage.removeItem(`${CACHE_PREFIX}${key}`);
      return null;
    }
    return parsed.value;
  } catch {
    return null;
  }
}

export function setCached<T>(key: string, value: T, ttlMs: number): void {
  const storage = getSafeStorage();
  if (!storage || ttlMs <= 0) return;
  try {
    const envelope: CacheEnvelope<T> = {
      value,
      cachedAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
    };
    storage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(envelope));
  } catch {
    // Ignore quota exceeded or restricted storage errors
  }
}

export function invalidateCache(key: string): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.removeItem(`${CACHE_PREFIX}${key}`);
  } catch {
    // Ignore storage access errors
  }
}

export function invalidateCachePrefix(prefix: string): void {
  const storage = getSafeStorage();
  if (!storage) return;
  const fullPrefix = `${CACHE_PREFIX}${prefix}`;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(fullPrefix)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => storage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}

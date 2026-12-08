import crypto from 'node:crypto';

const RATE_LIMIT_CLEANUP_THRESHOLD = 1500;
const rateLimitStore = new Map<string, number[]>();

export function isProdMode(): boolean {
  const nodeEnv = (process.env.NODE_ENV ?? '').trim().toLowerCase();
  if (nodeEnv === 'production') return true;
  if (nodeEnv === 'development' || nodeEnv === 'test') return false;
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV === 'production' ||
      process.env.K_SERVICE ||
      process.env.K_REVISION
  );
}

export const SECURITY_RESPONSE_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  ...(isProdMode()
    ? {
        'Strict-Transport-Security':
          'max-age=31536000; includeSubDomains; preload',
      }
    : {}),
};

function getConfiguredAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const rawList = [
    process.env.ALLOWED_ORIGINS ?? '',
    process.env.APP_URL ?? '',
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '',
  ];
  for (const item of rawList) {
    for (const token of item.split(/[\s,;]+/)) {
      const trimmed = token.trim().replace(/\/+$/, '');
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          allowed.add(parsed.origin.toLowerCase());
        }
      } catch {
        // Ignore invalid origin tokens
      }
    }
  }
  return allowed;
}

export function isTrustedOrigin(
  originHeader: string | null | undefined,
  hostHeader?: string | null
): boolean {
  if (!originHeader) return true;
  let parsed: URL;
  try {
    parsed = new URL(originHeader);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }

  const normalizedOrigin = parsed.origin.toLowerCase();
  const normalizedHost = (hostHeader ?? '').split(',')[0].trim().toLowerCase();
  if (normalizedHost && parsed.host.toLowerCase() === normalizedHost) {
    return true;
  }

  if (getConfiguredAllowedOrigins().has(normalizedOrigin)) {
    return true;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    parsed.protocol === 'https:' &&
    (hostname.endsWith('.run.app') || hostname.endsWith('.vercel.app'))
  ) {
    return true;
  }

  if (
    !isProdMode() &&
    (hostname === 'localhost' || hostname === '127.0.0.1')
  ) {
    return true;
  }

  return false;
}

export function buildCorsHeaders(
  originHeader?: string | null,
  hostHeader?: string | null
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Request-Id',
    Vary: 'Origin',
  };
  if (originHeader && isTrustedOrigin(originHeader, hostHeader)) {
    headers['Access-Control-Allow-Origin'] = originHeader;
  }
  return headers;
}

export function generateRequestId(): string {
  return `req_${crypto.randomBytes(6).toString('hex')}`;
}

export function checkMemoryRateLimit(
  key: string,
  maxRequests: number,
  windowMs = 60_000
): { allowed: true; remaining: number } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  if (rateLimitStore.size > RATE_LIMIT_CLEANUP_THRESHOLD) {
    for (const [k, timestamps] of rateLimitStore.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) rateLimitStore.delete(k);
      else rateLimitStore.set(k, fresh);
    }
  }

  const prev = rateLimitStore.get(key) ?? [];
  const active = prev.filter((t) => t > cutoff);
  if (active.length >= maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitStore.set(key, active);
    return { allowed: false, retryAfterSec };
  }
  active.push(now);
  rateLimitStore.set(key, active);
  return { allowed: true, remaining: Math.max(0, maxRequests - active.length) };
}

export function sanitizePlainJsonObject(
  input: unknown
): Record<string, unknown> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype' ||
      key.startsWith('$')
    ) {
      continue;
    }
    clean[key] = val;
  }
  return clean;
}

export function publicErrorMessage(err: unknown, fallback: string): string {
  if (isProdMode()) {
    return fallback;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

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

export const INLINE_PREPAINT_SCRIPT_SHA256 =
  'sha256-07rhG6VSkmDN4TzqqIqMtWP1+UCz3gXuIaCQKNDAKEU=';

export function buildContentSecurityPolicy(options?: {
  upgradeInsecureRequests?: boolean;
  allowAiStudioFraming?: boolean;
}): string {
  const frameAncestors = options?.allowAiStudioFraming
    ? "frame-ancestors 'self' https://aistudio.google.com"
    : "frame-ancestors 'self'";
  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    frameAncestors,
    "form-action 'self'",
    `script-src 'self' '${INLINE_PREPAINT_SCRIPT_SHA256}' https://apis.google.com https://pagead2.googlesyndication.com https://partner.googleadservices.com https://tpc.googlesyndication.com https://www.googletagservices.com https://*.adtrafficquality.google`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.googleusercontent.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google",
    "connect-src 'self' https://*.googleapis.com https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://serious-ability-5drm3.firebaseapp.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://*.adtrafficquality.google",
    "frame-src 'self' https://serious-ability-5drm3.firebaseapp.com https://accounts.google.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ];
  if (options?.upgradeInsecureRequests !== false) {
    directives.push('upgrade-insecure-requests');
  }
  return `${directives.join('; ')};`;
}

export const SECURITY_RESPONSE_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy':
    'camera=(), microphone=(), geolocation=(self), bluetooth=(self)',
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
  if (!originHeader) return false;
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
  if (getConfiguredAllowedOrigins().has(normalizedOrigin)) {
    return true;
  }

  const normalizedHost = (hostHeader ?? '').split(',')[0].trim().toLowerCase();
  const hostname = parsed.hostname.toLowerCase();
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  if (normalizedHost && parsed.host.toLowerCase() === normalizedHost) {
    if (!isProdMode() || isLocal || parsed.protocol === 'https:') {
      return true;
    }
  }

  if (!isProdMode() && isLocal) {
    return true;
  }

  return false;
}

export function checkOriginOrBearerPolicy(params: {
  method: string;
  originHeader: string | null | undefined;
  refererHeader?: string | null | undefined;
  hostHeader?: string | null;
  hasBearerAuth: boolean;
  isWebhook?: boolean;
}): { allowed: true } | { allowed: false; reason: string } {
  if (params.isWebhook) {
    return { allowed: true };
  }
  if (params.originHeader) {
    return isTrustedOrigin(params.originHeader, params.hostHeader)
      ? { allowed: true }
      : { allowed: false, reason: 'ORIGIN_NOT_ALLOWED' };
  }

  const upperMethod = (params.method || 'GET').toUpperCase();
  const isStateChanging =
    upperMethod === 'POST' ||
    upperMethod === 'PUT' ||
    upperMethod === 'PATCH' ||
    upperMethod === 'DELETE';

  if (!isStateChanging) {
    return { allowed: true };
  }

  // Missing Origin on state-changing requests:
  // Do NOT treat missing Origin as automatically trusted.
  // Require a verified Bearer token (or a same-site trusted Referer in non-token flows).
  if (params.hasBearerAuth) {
    return { allowed: true };
  }

  if (params.refererHeader) {
    try {
      const refOrigin = new URL(params.refererHeader).origin;
      if (isTrustedOrigin(refOrigin, params.hostHeader)) {
        return { allowed: true };
      }
    } catch {
      return { allowed: false, reason: 'ORIGIN_REQUIRED' };
    }
  }

  return { allowed: false, reason: 'ORIGIN_REQUIRED' };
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

const MAX_SANITIZE_DEPTH = 12;

function sanitizeJsonValue(value: unknown, depth: number): unknown {
  if (depth > MAX_SANITIZE_DEPTH) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonValue(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype' ||
        key.startsWith('$')
      ) {
        continue;
      }
      clean[key] = sanitizeJsonValue(val, depth + 1);
    }
    return clean;
  }
  return value;
}

export function sanitizePlainJsonObject(
  input: unknown
): Record<string, unknown> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }
  return sanitizeJsonValue(input, 0) as Record<string, unknown>;
}

export function publicErrorMessage(err: unknown, fallback: string): string {
  if (isProdMode()) {
    return fallback;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

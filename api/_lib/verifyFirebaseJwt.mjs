import crypto from 'node:crypto';

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_CERT_CACHE_TTL_MS = 60 * 60 * 1000;
const MIN_CERT_CACHE_TTL_MS = 60 * 1000;
const MAX_CERT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CERT_REFRESH_COOLDOWN_MS = 30 * 1000;
const CERT_FETCH_TIMEOUT_MS = 5000;
const CLOCK_SKEW_LEEWAY_SEC = 60;
const DEFAULT_PROJECT_ID = 'serious-ability-5drm3';

/**
 * @typedef {({ ok: true; uid: string; email: string | null; emailVerified: true } | { ok: false; status: number; errorCode: string; error: string })} JwtVerifyResult
 */

/** @type {{ certs: Record<string, string>; expiresAt: number } | null} */
let certCache = null;
let lastForceRefreshAt = 0;

/**
 * @param {string} segment
 * @returns {Buffer | null}
 */
function decodeBase64Url(segment) {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) return null;
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  try {
    return Buffer.from(normalized + '='.repeat(padLen), 'base64');
  } catch {
    return null;
  }
}

/**
 * @param {string | null} cacheControl
 * @returns {number}
 */
function parseMaxAgeMs(cacheControl) {
  if (!cacheControl) return DEFAULT_CERT_CACHE_TTL_MS;
  const match = /max-age\s*=\s*(\d+)/i.exec(cacheControl);
  if (!match) return DEFAULT_CERT_CACHE_TTL_MS;
  const sec = Number.parseInt(match[1], 10);
  if (!Number.isFinite(sec) || sec <= 0) return DEFAULT_CERT_CACHE_TTL_MS;
  return Math.min(Math.max(sec * 1000, MIN_CERT_CACHE_TTL_MS), MAX_CERT_CACHE_TTL_MS);
}

/**
 * @param {boolean} [forceRefresh]
 * @returns {Promise<Record<string, string> | null>}
 */
async function fetchGooglePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  if (forceRefresh && now - lastForceRefreshAt < CERT_REFRESH_COOLDOWN_MS && certCache) {
    return certCache.certs;
  }
  if (forceRefresh) {
    lastForceRefreshAt = now;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CERT_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return certCache?.certs ?? null;
    const raw = await res.json();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return certCache?.certs ?? null;
    }
    /** @type {Record<string, string>} */
    const certs = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'string' && v.includes('BEGIN CERTIFICATE')) {
        certs[k] = v;
      }
    }
    if (Object.keys(certs).length === 0) {
      return certCache?.certs ?? null;
    }
    const ttlMs = parseMaxAgeMs(res.headers.get('cache-control'));
    certCache = { certs, expiresAt: now + ttlMs };
    return certs;
  } catch {
    return certCache?.certs ?? null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verifies a Firebase Auth ID token using Google's public X.509 certificates
 * (RS256) with zero service-account keys, zero IAM roles, and zero billing.
 * Official spec: https://firebase.google.com/docs/auth/admin/verify-id-tokens
 *
 * @param {string} idToken
 * @param {string} [expectedProjectId]
 * @returns {Promise<JwtVerifyResult>}
 */
export async function verifyFirebaseIdTokenWithPublicCerts(idToken, expectedProjectId) {
  const projectId =
    (expectedProjectId ?? '').trim() ||
    (process.env.FIREBASE_PROJECT_ID ?? '').trim() ||
    (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '').trim() ||
    DEFAULT_PROJECT_ID;

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid or expired authentication token.',
    };
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const headerBuf = decodeBase64Url(headerB64);
  const payloadBuf = decodeBase64Url(payloadB64);
  const sigBuf = decodeBase64Url(sigB64);
  if (!headerBuf || !payloadBuf || !sigBuf || sigBuf.length === 0) {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid or expired authentication token.',
    };
  }

  /** @type {Record<string, unknown>} */
  let header;
  /** @type {Record<string, unknown>} */
  let payload;
  try {
    const parsedHeader = JSON.parse(headerBuf.toString('utf8'));
    const parsedPayload = JSON.parse(payloadBuf.toString('utf8'));
    if (
      !parsedHeader ||
      typeof parsedHeader !== 'object' ||
      Array.isArray(parsedHeader) ||
      !parsedPayload ||
      typeof parsedPayload !== 'object' ||
      Array.isArray(parsedPayload)
    ) {
      return {
        ok: false,
        status: 401,
        errorCode: 'INVALID_AUTH_TOKEN',
        error: 'Invalid or expired authentication token.',
      };
    }
    header = parsedHeader;
    payload = parsedPayload;
  } catch {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid or expired authentication token.',
    };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid or expired authentication token.',
    };
  }

  let certs = await fetchGooglePublicCerts(false);
  let certPem =
    certs && Object.prototype.hasOwnProperty.call(certs, header.kid)
      ? certs[header.kid]
      : undefined;
  if (!certPem) {
    certs = await fetchGooglePublicCerts(true);
    certPem =
      certs && Object.prototype.hasOwnProperty.call(certs, header.kid)
        ? certs[header.kid]
        : undefined;
  }
  if (!certs) {
    return {
      ok: false,
      status: 503,
      errorCode: 'AUTH_CERTS_UNAVAILABLE',
      error: 'الخدمة غير متاحة مؤقتاً، يرجى المحاولة بعد لحظات',
    };
  }
  if (!certPem) {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid or expired authentication token.',
    };
  }

  let validSig = false;
  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    validSig = verifier.verify(certPem, sigBuf);
  } catch {
    validSig = false;
  }
  if (!validSig) {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid or expired authentication token.',
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : Number.NaN;
  const iat = typeof payload.iat === 'number' ? payload.iat : Number.NaN;
  const authTime =
    typeof payload.auth_time === 'number' ? payload.auth_time : Number.NaN;

  if (!Number.isFinite(exp) || exp <= nowSec) {
    return {
      ok: false,
      status: 401,
      errorCode: 'AUTH_TOKEN_EXPIRED',
      error: 'Your sign-in session expired. Please refresh or sign in again.',
    };
  }
  if (
    !Number.isFinite(iat) ||
    iat > nowSec + CLOCK_SKEW_LEEWAY_SEC ||
    (Number.isFinite(authTime) && authTime > nowSec + CLOCK_SKEW_LEEWAY_SEC)
  ) {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid or expired authentication token.',
    };
  }

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.aud !== projectId || payload.iss !== expectedIssuer) {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid or expired authentication token.',
    };
  }

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    return {
      ok: false,
      status: 401,
      errorCode: 'INVALID_AUTH_TOKEN',
      error: 'Invalid authentication token.',
    };
  }

  if (payload.email_verified !== true) {
    return {
      ok: false,
      status: 403,
      errorCode: 'EMAIL_NOT_VERIFIED',
      error: 'A verified Google email address is required.',
    };
  }

  return {
    ok: true,
    uid,
    email: typeof payload.email === 'string' ? payload.email : null,
    emailVerified: true,
  };
}

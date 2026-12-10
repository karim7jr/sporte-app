import type {
  AssistantQuotaDeps,
  AuthUserContext,
  PaymentBackendDeps,
} from './backendCore.js';
import {
  activateOneTimeTrialInFirestore,
  cancelUserSubscriptionInFirestore,
  consumeFirestoreAssistantQuota,
  findUidByStripeCustomerId,
  getUserSubscriptionRecord,
  redeemFreeAccessCodeInFirestore,
  saveStripeSubscriptionInFirestore,
  validateFreeAccessCodeInFirestore,
  verifyFirebaseBearerToken,
} from './firebaseAdmin.js';
import { logWarn } from './logger.js';
import {
  checkDistributedRateLimit,
  clearPromoInvalidAttempts,
  consumeAssistantDailyQuota,
  getPromoLockoutStatus,
  recordPromoInvalidAttempt,
} from './rateLimit.js';
import {
  buildCorsHeaders,
  checkOriginOrBearerPolicy,
  generateRequestId,
  isTrustedOrigin,
  publicErrorMessage,
  sanitizePlainJsonObject,
  SECURITY_RESPONSE_HEADERS,
} from './securityShared.js';

const MAX_JSON_BODY_BYTES = 128 * 1024;

export {
  buildCorsHeaders,
  isTrustedOrigin,
  publicErrorMessage,
  sanitizePlainJsonObject,
  SECURITY_RESPONSE_HEADERS,
};

export interface SecurityGuardSuccess {
  ok: true;
  requestId: string;
  origin: string | null;
  host: string | null;
  ip: string;
  auth: AuthUserContext | null;
}

export async function enforceApiSecurity(
  request: Request,
  bucket: string,
  maxRequestsPerMinute: number,
  options?: {
    requireAuth?: boolean;
    isWebhook?: boolean;
    keyByIpOnly?: boolean;
    hourlyLimit?: number;
  }
): Promise<SecurityGuardSuccess | { ok: false; response: Response }> {
  const requestId = getRequestId(request);
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host');
  const authHeader = request.headers.get('authorization');
  const hasBearerAuth = Boolean(authHeader && /^Bearer\s+.+/i.test(authHeader.trim()));

  const originCheck = checkOriginOrBearerPolicy({
    method: request.method,
    originHeader: origin,
    refererHeader: referer,
    hostHeader: host,
    hasBearerAuth,
    isWebhook: options?.isWebhook,
  });

  if (originCheck.allowed === false) {
    logWarn('api_origin_rejected', {
      requestId,
      bucket,
      origin,
      host,
      reason: originCheck.reason,
    });
    return {
      ok: false,
      response: jsonResponse(
        {
          errorCode: originCheck.reason,
          error:
            originCheck.reason === 'ORIGIN_REQUIRED'
              ? 'Missing Origin header or authentication token on state-changing request.'
              : 'Cross-origin request rejected.',
        },
        403,
        { requestId, origin, host }
      ),
    };
  }

  let verifiedAuth: AuthUserContext | null = null;
  if (options?.requireAuth || hasBearerAuth) {
    const authRes = await verifyFirebaseBearerToken(authHeader);
    if (authRes.ok === false) {
      if (options?.requireAuth) {
        logWarn('api_auth_rejected', {
          requestId,
          bucket,
          errorCode: authRes.errorCode,
        });
        return {
          ok: false,
          response: jsonResponse(
            {
              errorCode: authRes.errorCode,
              error: authRes.error,
            },
            authRes.status,
            { requestId, origin, host }
          ),
        };
      }
    } else {
      verifiedAuth = { uid: authRes.uid, email: authRes.email };
    }
  }

  const ip = getClientIp(request);
  const rateIdentifier =
    options?.keyByIpOnly || !verifiedAuth?.uid
      ? `ip:${ip}`
      : `uid:${verifiedAuth.uid}`;

  const rate = await checkDistributedRateLimit({
    bucket,
    identifier: rateIdentifier,
    maxRequests: maxRequestsPerMinute,
    windowSec: 60,
  });

  if (rate.allowed === false) {
    logWarn('api_rate_limited', {
      requestId,
      bucket,
      identifier: rateIdentifier,
      retryAfterSec: rate.retryAfterSec,
      provider: rate.provider,
    });
    return {
      ok: false,
      response: new Response(
        JSON.stringify({
          errorCode: 'RATE_LIMITED',
          retryAfterSec: rate.retryAfterSec,
          error: 'Too many requests. Please slow down and try again shortly.',
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'Retry-After': String(rate.retryAfterSec),
            'X-Request-Id': requestId,
            ...SECURITY_RESPONSE_HEADERS,
            ...buildCorsHeaders(origin, host),
          },
        }
      ),
    };
  }

  if (options?.hourlyLimit && options.hourlyLimit > 0) {
    const hourlyRate = await checkDistributedRateLimit({
      bucket: `${bucket}_hourly`,
      identifier: rateIdentifier,
      maxRequests: options.hourlyLimit,
      windowSec: 3600,
    });

    if (hourlyRate.allowed === false) {
      logWarn('api_hourly_rate_limited', {
        requestId,
        bucket,
        identifier: rateIdentifier,
        retryAfterSec: hourlyRate.retryAfterSec,
        provider: hourlyRate.provider,
      });
      return {
        ok: false,
        response: new Response(
          JSON.stringify({
            errorCode: 'HOURLY_RATE_LIMITED',
            retryAfterSec: hourlyRate.retryAfterSec,
            error: `Hourly limit reached (${options.hourlyLimit} requests/hour). Please try again in ${Math.max(1, Math.ceil(hourlyRate.retryAfterSec / 60))} minute(s).`,
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'Retry-After': String(hourlyRate.retryAfterSec),
              'X-Request-Id': requestId,
              ...SECURITY_RESPONSE_HEADERS,
              ...buildCorsHeaders(origin, host),
            },
          }
        ),
      };
    }
  }

  return {
    ok: true,
    requestId,
    origin,
    host,
    ip,
    auth: verifiedAuth,
  };
}

export function getVercelPaymentDeps(): PaymentBackendDeps {
  return {
    getPromoLockoutStatus,
    recordPromoInvalidAttempt,
    clearPromoInvalidAttempts,
    validateFreeCodeInDb: validateFreeAccessCodeInFirestore,
    activateOneTimeTrial: activateOneTimeTrialInFirestore,
    redeemFreeAccessCode: redeemFreeAccessCodeInFirestore,
    saveStripeSubscription: saveStripeSubscriptionInFirestore,
    findUidByStripeCustomerId,
    cancelUserSubscription: cancelUserSubscriptionInFirestore,
  };
}

export function getVercelAssistantDeps(): AssistantQuotaDeps {
  return {
    isUserActivePro: async (uid: string) => {
      const res = await getUserSubscriptionRecord(uid);
      return res.ok ? res.isActivePro : false;
    },
    consumeQuota: async ({ uid, limit }) =>
      consumeAssistantDailyQuota({
        uid,
        limit,
        firestoreFallback: consumeFirestoreAssistantQuota,
      }),
  };
}

export function getRequestId(request: Request): string {
  const raw = (request.headers.get('x-request-id') ?? '').trim();
  if (/^[a-zA-Z0-9_-]{8,64}$/.test(raw)) {
    return raw;
  }
  return generateRequestId();
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = (request.headers.get('x-real-ip') ?? '').trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export function corsPreflightResponse(request?: Request): Response {
  const origin = request?.headers.get('origin');
  const host =
    request?.headers.get('x-forwarded-host') || request?.headers.get('host');
  if (origin && !isTrustedOrigin(origin, host)) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...SECURITY_RESPONSE_HEADERS,
      ...buildCorsHeaders(origin, host),
      'Cache-Control': 'no-store',
    },
  });
}

export function jsonResponse(
  body: unknown,
  status = 200,
  meta?: {
    requestId?: string;
    origin?: string | null;
    host?: string | null;
    extraHeaders?: Record<string, string>;
  }
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(meta?.requestId ? { 'X-Request-Id': meta.requestId } : {}),
      ...SECURITY_RESPONSE_HEADERS,
      ...buildCorsHeaders(meta?.origin, meta?.host),
      ...(meta?.extraHeaders ?? {}),
    },
  });
}

export async function readJsonBody(
  request: Request,
  meta?: { requestId?: string; origin?: string | null; host?: string | null }
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: Response }
> {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  if (
    contentType &&
    !contentType.includes('application/json') &&
    !contentType.includes('text/plain')
  ) {
    return {
      ok: false,
      response: jsonResponse(
        {
          errorCode: 'UNSUPPORTED_MEDIA_TYPE',
          error: 'Expected application/json request payload.',
        },
        415,
        meta
      ),
    };
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    return {
      ok: false,
      response: jsonResponse(
        {
          errorCode: 'PAYLOAD_TOO_LARGE',
          error: 'Request payload exceeds maximum allowed size.',
        },
        413,
        meta
      ),
    };
  }

  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, 'utf8') > MAX_JSON_BODY_BYTES) {
      return {
        ok: false,
        response: jsonResponse(
          {
            errorCode: 'PAYLOAD_TOO_LARGE',
            error: 'Request payload exceeds maximum allowed size.',
          },
          413,
          meta
        ),
      };
    }
    if (!raw.trim()) {
      return { ok: true, data: {} };
    }
    const parsed = JSON.parse(raw) as unknown;
    const sanitized = sanitizePlainJsonObject(parsed);
    if (!sanitized) {
      return {
        ok: false,
        response: jsonResponse(
          {
            errorCode: 'INVALID_JSON',
            error: 'Request body must be a JSON object.',
          },
          400,
          meta
        ),
      };
    }
    return { ok: true, data: sanitized };
  } catch {
    return {
      ok: false,
      response: jsonResponse(
        {
          errorCode: 'INVALID_JSON',
          error: 'Invalid JSON request payload.',
        },
        400,
        meta
      ),
    };
  }
}

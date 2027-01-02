import {
  API_ROUTE_POLICIES,
  type ApiRouteKey,
  type ApiRouteLogEvent,
  type AssistantQuotaDeps,
  type AuthUserContext,
  executeApiOperation,
  type PaymentBackendDeps,
  resolveSafeBaseUrl,
} from './backendCore.js';
import { logError, logInfo, logWarn } from './logger.js';
import {
  buildCorsHeaders,
  checkMemoryRateLimit,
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
    memoryRateLimitOnly?: boolean;
  }
): Promise<SecurityGuardSuccess | { ok: false; response: Response }> {
  const requestId = getRequestId(request);
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host');
  const authHeader = request.headers.get('authorization');
  const hasBearerAuth = Boolean(
    authHeader && /^Bearer\s+.+/i.test(authHeader.trim())
  );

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
    try {
      const fbAdmin = await import('./firebaseAdmin.js');
      const authRes = await fbAdmin.verifyFirebaseBearerToken(authHeader);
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
    } catch (authLoadErr) {
      console.error('[http] Failed to load firebaseAdmin for token verification, trying public cert verifier:', authLoadErr);
      logError('api_auth_loader_failed', authLoadErr, { requestId, bucket });
      try {
        const match = /^Bearer\s+(.+)$/i.exec((authHeader ?? '').trim());
        const idToken = match?.[1]?.trim() ?? '';
        const { verifyFirebaseIdTokenWithPublicCerts } = await import(
          './verifyFirebaseJwt.mjs'
        );
        const fallbackRes = await verifyFirebaseIdTokenWithPublicCerts(idToken);
        if (fallbackRes.ok) {
          verifiedAuth = { uid: fallbackRes.uid, email: fallbackRes.email };
        } else if (options?.requireAuth) {
          return {
            ok: false,
            response: jsonResponse(
              {
                errorCode: fallbackRes.errorCode,
                error: fallbackRes.error,
              },
              fallbackRes.status,
              { requestId, origin, host }
            ),
          };
        }
      } catch (fallbackErr) {
        logError('api_auth_fallback_failed', fallbackErr, { requestId, bucket });
        if (options?.requireAuth) {
          return {
            ok: false,
            response: jsonResponse(
              {
                errorCode: 'FIREBASE_ADMIN_UNCONFIGURED',
                error: 'الخدمة غير متاحة مؤقتاً بسبب إعدادات الخادم، يرجى المحاولة لاحقاً',
              },
              503,
              { requestId, origin, host }
            ),
          };
        }
      }
    }
  }

  const ip = getClientIp(request);
  const rateIdentifier =
    options?.keyByIpOnly || !verifiedAuth?.uid
      ? `ip:${ip}`
      : `uid:${verifiedAuth.uid}`;

  const runRateCheck = async (
    targetBucket: string,
    limit: number,
    windowSec: number
  ): Promise<
    | { allowed: true; remaining: number; provider: 'upstash' | 'memory' }
    | { allowed: false; retryAfterSec: number; provider: 'upstash' | 'memory' }
  > => {
    if (!options?.memoryRateLimitOnly) {
      try {
        const rl = await import('./rateLimit.js');
        return await rl.checkDistributedRateLimit({
          bucket: targetBucket,
          identifier: rateIdentifier,
          maxRequests: limit,
          windowSec,
        });
      } catch (rlErr) {
        console.error('[http] Distributed rate limit loader failed, using memory fallback:', rlErr);
      }
    }
    const mem = checkMemoryRateLimit(
      `${targetBucket}:${rateIdentifier}`,
      limit,
      windowSec * 1000
    );
    return mem.allowed
      ? { allowed: true, remaining: mem.remaining, provider: 'memory' }
      : { allowed: false, retryAfterSec: mem.retryAfterSec, provider: 'memory' };
  };

  const rate = await runRateCheck(bucket, maxRequestsPerMinute, 60);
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
    const hourlyRate = await runRateCheck(
      `${bucket}_hourly`,
      options.hourlyLimit,
      3600
    );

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
    getPromoLockoutStatus: async (identifier) => {
      const rl = await import('./rateLimit.js');
      return rl.getPromoLockoutStatus(identifier);
    },
    recordPromoInvalidAttempt: async (identifier) => {
      const rl = await import('./rateLimit.js');
      return rl.recordPromoInvalidAttempt(identifier);
    },
    clearPromoInvalidAttempts: async (identifier) => {
      const rl = await import('./rateLimit.js');
      return rl.clearPromoInvalidAttempts(identifier);
    },
    validateFreeCodeInDb: async (input) => {
      const fbAdmin = await import('./firebaseAdmin.js');
      return fbAdmin.validateFreeAccessCodeInFirestore(input);
    },
    activateOneTimeTrial: async (input) => {
      const fbAdmin = await import('./firebaseAdmin.js');
      return fbAdmin.activateOneTimeTrialInFirestore(input);
    },
    redeemFreeAccessCode: async (input) => {
      const fbAdmin = await import('./firebaseAdmin.js');
      return fbAdmin.redeemFreeAccessCodeInFirestore(input);
    },
    cancelUserSubscription: async (uid) => {
      const fbAdmin = await import('./firebaseAdmin.js');
      return fbAdmin.cancelUserSubscriptionInFirestore(uid);
    },
  };
}

export function getVercelAssistantDeps(): AssistantQuotaDeps {
  return {
    isUserActivePro: async (uid: string) => {
      try {
        const fbAdmin = await import('./firebaseAdmin.js');
        const res = await fbAdmin.getUserSubscriptionRecord(uid);
        return res.ok ? res.isActivePro : false;
      } catch (err) {
        console.error('[http] isUserActivePro check failed, defaulting to free tier:', err);
        return false;
      }
    },
    consumeQuota: async ({ uid, limit }) => {
      const rl = await import('./rateLimit.js');
      return rl.consumeAssistantDailyQuota({
        uid,
        limit,
        firestoreFallback: async (args) => {
          const fbAdmin = await import('./firebaseAdmin.js');
          return fbAdmin.consumeFirestoreAssistantQuota(args);
        },
      });
    },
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
  const vercelForwarded = request.headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) {
    const first = vercelForwarded.split(',')[0].trim();
    if (first) return first.slice(0, 64);
  }
  const cfIp = (request.headers.get('cf-connecting-ip') ?? '').trim();
  if (cfIp) return cfIp.slice(0, 64);
  const realIp = (request.headers.get('x-real-ip') ?? '').trim();
  if (realIp) return realIp.slice(0, 64);
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const hop = parts[parts.length - 1];
    if (hop) return hop.slice(0, 64);
  }
  return 'unknown';
}

export function corsPreflightResponse(request?: Request): Response {
  try {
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
  } catch (err) {
    console.error('[http] corsPreflightResponse failed:', err);
    return new Response(null, { status: 204 });
  }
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

export function serverErrorResponse(
  eventName: string,
  err: unknown,
  fallbackMessage: string,
  meta?: { requestId?: string; origin?: string | null; host?: string | null }
): Response {
  console.error(`[${eventName}]`, err);
  try {
    logError(eventName, err, { requestId: meta?.requestId });
  } catch {
    // Ignore secondary logger failures
  }
  return jsonResponse(
    {
      errorCode: 'INTERNAL_ERROR',
      error: fallbackMessage,
    },
    500,
    meta
  );
}

export async function readJsonBody(
  request: Request,
  meta?: { requestId?: string; origin?: string | null; host?: string | null }
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: Response }
> {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  if (contentType && !contentType.includes('application/json')) {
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

export function emitRouteLogs(logs?: ApiRouteLogEvent[]): void {
  if (!logs?.length) return;
  for (const entry of logs) {
    if (entry.level === 'error') {
      logError(entry.event, undefined, entry.meta);
    } else if (entry.level === 'warn') {
      logWarn(entry.event, entry.meta);
    } else {
      logInfo(entry.event, entry.meta);
    }
  }
}

export async function runVercelApiRoute(
  request: Request,
  routeKey: ApiRouteKey,
  options?: { parseBody?: boolean; errorEvent?: string }
): Promise<Response> {
  const policy = API_ROUTE_POLICIES[routeKey];
  const eventName = options?.errorEvent ?? `api_${routeKey}_failed`;
  try {
    const guard = await enforceApiSecurity(
      request,
      policy.bucket,
      policy.maxRequestsPerMinute,
      {
        requireAuth: policy.requireAuth,
        keyByIpOnly: policy.keyByIpOnly,
        hourlyLimit: policy.hourlyLimit,
        memoryRateLimitOnly: policy.memoryRateLimitOnly,
      }
    );
    if (guard.ok === false) return guard.response;

    let body: unknown = undefined;
    if (options?.parseBody) {
      const parsed = await readJsonBody(request, guard);
      if (parsed.ok === false) {
        return parsed.response;
      }
      body = parsed.data;
    }

    let baseUrl: string | undefined;
    if (routeKey === 'checkout_session') {
      const reqUrl = new URL(request.url, 'https://localhost');
      const host =
        request.headers.get('x-forwarded-host') ||
        request.headers.get('host') ||
        reqUrl.host;
      const proto =
        request.headers.get('x-forwarded-proto') ||
        reqUrl.protocol.replace(/:$/, '');
      baseUrl = resolveSafeBaseUrl(host, proto);
    }

    const result = await executeApiOperation(
      routeKey,
      {
        body,
        auth: guard.auth,
        ip: guard.ip,
        requestId: guard.requestId,
        baseUrl,
      },
      {
        getPaymentDeps: getVercelPaymentDeps,
        getAssistantDeps: getVercelAssistantDeps,
        cancelSubscription: async (uid) => {
          const { cancelUserSubscriptionInFirestore } = await import(
            './firebaseAdmin.js'
          );
          return cancelUserSubscriptionInFirestore(uid);
        },
        deleteServerAccountDocs: async (uid) => {
          const { deleteUserServerAccountDocs } = await import(
            './firebaseAdmin.js'
          );
          return deleteUserServerAccountDocs(uid);
        },
      }
    );
    emitRouteLogs(result.logs);
    return jsonResponse(result.body, result.status, {
      ...guard,
      extraHeaders: result.headers,
    });
  } catch (err) {
    if (routeKey === 'health') {
      console.error(`[${eventName}]`, err);
      try {
        logError(eventName, err);
      } catch {
        // Ignore logger errors
      }
      return jsonResponse(
        {
          ok: false,
          status: 'unhealthy',
          errorCode: 'INTERNAL_ERROR',
          error: policy.fallbackError,
          details: publicErrorMessage(err, policy.fallbackError),
        },
        500
      );
    }
    return serverErrorResponse(eventName, err, policy.fallbackError);
  }
}

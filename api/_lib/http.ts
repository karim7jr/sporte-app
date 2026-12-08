import { logWarn } from './logger.js';
import {
  buildCorsHeaders,
  checkMemoryRateLimit,
  generateRequestId,
  isTrustedOrigin,
  publicErrorMessage,
  sanitizePlainJsonObject,
  SECURITY_RESPONSE_HEADERS,
} from './securityShared.js';

const MAX_JSON_BODY_BYTES = 128 * 1024;

export {
  buildCorsHeaders,
  checkMemoryRateLimit,
  isTrustedOrigin,
  publicErrorMessage,
  sanitizePlainJsonObject,
  SECURITY_RESPONSE_HEADERS,
};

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

export function enforceApiSecurity(
  request: Request,
  bucket: string,
  maxRequestsPerMinute: number
):
  | { ok: true; requestId: string; origin: string | null; host: string | null }
  | { ok: false; response: Response } {
  const requestId = getRequestId(request);
  const origin = request.headers.get('origin');
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host');

  if (origin && !isTrustedOrigin(origin, host)) {
    logWarn('api_origin_rejected', {
      requestId,
      bucket,
      origin,
      host,
    });
    return {
      ok: false,
      response: jsonResponse(
        {
          errorCode: 'ORIGIN_NOT_ALLOWED',
          error: 'Cross-origin request rejected.',
        },
        403,
        { requestId, origin, host }
      ),
    };
  }

  const ip = getClientIp(request);
  const rate = checkMemoryRateLimit(`${bucket}:${ip}`, maxRequestsPerMinute, 60_000);
  if (!rate.allowed) {
    logWarn('api_rate_limited', {
      requestId,
      bucket,
      ip,
      retryAfterSec: rate.retryAfterSec,
    });
    return {
      ok: false,
      response: new Response(
        JSON.stringify({
          errorCode: 'RATE_LIMITED',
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

  return { ok: true, requestId, origin, host };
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
  meta?: { requestId?: string; origin?: string | null; host?: string | null }
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(meta?.requestId ? { 'X-Request-Id': meta.requestId } : {}),
      ...SECURITY_RESPONSE_HEADERS,
      ...buildCorsHeaders(meta?.origin, meta?.host),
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

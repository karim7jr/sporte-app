import {
  createCheckoutSessionPayload,
  resolveSafeBaseUrl,
} from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  getVercelPaymentDeps,
  jsonResponse,
  publicErrorMessage,
  readJsonBody,
} from '../_lib/http.js';
import { logError, logInfo } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await enforceApiSecurity(request, 'checkout_session', 12, {
    requireAuth: true,
  });
  if (guard.ok === false) return guard.response;

  try {
    const parsed = await readJsonBody(request, guard);
    if (parsed.ok === false) {
      return parsed.response;
    }
    const reqUrl = new URL(request.url, 'https://localhost');
    const host =
      request.headers.get('x-forwarded-host') ||
      request.headers.get('host') ||
      reqUrl.host;
    const proto =
      request.headers.get('x-forwarded-proto') ||
      reqUrl.protocol.replace(/:$/, '');
    const baseUrl = resolveSafeBaseUrl(host, proto);
    const result = await createCheckoutSessionPayload(
      parsed.data,
      baseUrl,
      guard.auth,
      getVercelPaymentDeps()
    );
    if (result.status === 200) {
      logInfo('checkout_session_created', {
        requestId: guard.requestId,
        uid: guard.auth?.uid,
        mode: (result.body as { mode?: string })?.mode,
      });
    } else if (result.status >= 500) {
      logError('api_checkout_upstream_error', undefined, {
        requestId: guard.requestId,
        status: result.status,
      });
    }
    return jsonResponse(result.body, result.status, {
      ...guard,
      extraHeaders: result.headers,
    });
  } catch (err) {
    logError('api_checkout_session_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to create checkout session.'),
      },
      500,
      guard
    );
  }
}

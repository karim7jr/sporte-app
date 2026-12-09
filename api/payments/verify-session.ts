import { verifyStripeSessionPayload } from '../_lib/backendCore.js';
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
  const guard = await enforceApiSecurity(request, 'verify_session', 15, {
    requireAuth: true,
  });
  if (guard.ok === false) return guard.response;

  try {
    const parsed = await readJsonBody(request, guard);
    if (parsed.ok === false) {
      return parsed.response;
    }
    const result = await verifyStripeSessionPayload(
      parsed.data,
      guard.auth,
      getVercelPaymentDeps()
    );
    if (result.status === 200 && (result.body as { verified?: boolean })?.verified) {
      logInfo('checkout_session_verified', {
        requestId: guard.requestId,
        uid: guard.auth?.uid,
      });
    }
    return jsonResponse(result.body, result.status, guard);
  } catch (err) {
    logError('api_verify_session_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to verify payment session.'),
      },
      500,
      guard
    );
  }
}

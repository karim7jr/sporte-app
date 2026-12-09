import { cancelUserSubscriptionInFirestore } from '../_lib/firebaseAdmin.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  publicErrorMessage,
} from '../_lib/http.js';
import { logError, logInfo } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await enforceApiSecurity(request, 'payments_cancel', 10, {
    requireAuth: true,
  });
  if (guard.ok === false) return guard.response;

  try {
    const uid = guard.auth?.uid;
    if (!uid) {
      return jsonResponse(
        { errorCode: 'AUTH_REQUIRED', error: 'Authentication required.' },
        401,
        guard
      );
    }
    const res = await cancelUserSubscriptionInFirestore(uid);
    if (res.ok === false) {
      return jsonResponse(
        {
          errorCode: res.errorCode,
          ...(res.missingEnvVar ? { missingEnvVar: res.missingEnvVar } : {}),
          error: res.error,
        },
        res.status,
        guard
      );
    }
    logInfo('subscription_cancelled', { requestId: guard.requestId, uid });
    return jsonResponse({ subscription: res.subscription }, 200, guard);
  } catch (err) {
    logError('api_payments_cancel_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to cancel subscription.'),
      },
      500,
      guard
    );
  }
}

import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  serverErrorResponse,
} from '../_lib/http.js';
import { logInfo } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  try {
    const guard = await enforceApiSecurity(request, 'payments_cancel', 10, {
      requireAuth: true,
    });
    if (guard.ok === false) return guard.response;

    const uid = guard.auth?.uid;
    if (!uid) {
      return jsonResponse(
        { errorCode: 'AUTH_REQUIRED', error: 'Authentication required.' },
        401,
        guard
      );
    }

    const { cancelUserSubscriptionInFirestore } = await import(
      '../_lib/firebaseAdmin.js'
    );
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
    return serverErrorResponse(
      'api_payments_cancel_failed',
      err,
      'Unable to cancel subscription.'
    );
  }
}

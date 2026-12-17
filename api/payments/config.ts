import { getPaymentsConfigPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  publicErrorMessage,
} from '../_lib/http.js';
import { logError } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function GET(request: Request) {
  const guard = await enforceApiSecurity(request, 'payments_config', 60, {
    requireAuth: false,
  });
  if (guard.ok === false) return guard.response;

  try {
    return jsonResponse(getPaymentsConfigPayload(), 200, guard);
  } catch (err) {
    logError('api_payments_config_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(
          err,
          'Unable to load payment gateway configuration.'
        ),
      },
      500,
      guard
    );
  }
}

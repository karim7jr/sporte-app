import { getPaymentsConfigPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  serverErrorResponse,
} from '../_lib/http.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function GET(request: Request) {
  try {
    const guard = await enforceApiSecurity(request, 'payments_config', 60, {
      requireAuth: false,
      memoryRateLimitOnly: true,
    });
    if (guard.ok === false) return guard.response;

    return jsonResponse(getPaymentsConfigPayload(), 200, guard);
  } catch (err) {
    return serverErrorResponse(
      'api_payments_config_failed',
      err,
      'Unable to load payment gateway configuration.'
    );
  }
}

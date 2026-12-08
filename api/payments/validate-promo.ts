import { validatePromoPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  publicErrorMessage,
  readJsonBody,
} from '../_lib/http.js';
import { logError } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = enforceApiSecurity(request, 'validate_promo', 15);
  if (guard.ok === false) return guard.response;

  try {
    const parsed = await readJsonBody(request, guard);
    if (parsed.ok === false) {
      return parsed.response;
    }
    const result = validatePromoPayload(parsed.data);
    return jsonResponse(result.body, result.status, guard);
  } catch (err) {
    logError('api_validate_promo_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to validate promo code.'),
      },
      500,
      guard
    );
  }
}

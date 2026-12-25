import { validatePromoPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  getVercelPaymentDeps,
  jsonResponse,
  readJsonBody,
  serverErrorResponse,
} from '../_lib/http.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  try {
    const guard = await enforceApiSecurity(request, 'validate_promo', 5, {
      requireAuth: true,
      keyByIpOnly: true,
    });
    if (guard.ok === false) return guard.response;

    const parsed = await readJsonBody(request, guard);
    if (parsed.ok === false) {
      return parsed.response;
    }

    const result = await validatePromoPayload(
      parsed.data,
      getVercelPaymentDeps(),
      {
        uid: guard.auth?.uid ?? null,
        lockoutKey: `ip:${guard.ip}`,
      }
    );
    return jsonResponse(result.body, result.status, {
      ...guard,
      extraHeaders: result.headers,
    });
  } catch (err) {
    return serverErrorResponse(
      'api_validate_promo_failed',
      err,
      'Unable to validate promo code.'
    );
  }
}

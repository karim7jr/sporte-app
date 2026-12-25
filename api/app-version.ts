import { getAppVersionPayload } from './_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  serverErrorResponse,
} from './_lib/http.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function GET(request: Request) {
  try {
    const guard = await enforceApiSecurity(request, 'app_version', 60, {
      memoryRateLimitOnly: true,
    });
    if (guard.ok === false) return guard.response;

    return jsonResponse(getAppVersionPayload(), 200, guard);
  } catch (err) {
    return serverErrorResponse(
      'api_app_version_failed',
      err,
      'Unable to retrieve application version metadata.'
    );
  }
}

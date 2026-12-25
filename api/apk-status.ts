import { getApkStatusPayload } from './_lib/backendCore.js';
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
    const guard = await enforceApiSecurity(request, 'apk_status', 60, {
      memoryRateLimitOnly: true,
    });
    if (guard.ok === false) return guard.response;

    return jsonResponse(getApkStatusPayload(), 200, guard);
  } catch (err) {
    return serverErrorResponse(
      'api_apk_status_failed',
      err,
      'Unable to check APK package status.'
    );
  }
}

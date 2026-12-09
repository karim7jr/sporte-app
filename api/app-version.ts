import { getAppVersionPayload } from './_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  publicErrorMessage,
} from './_lib/http.js';
import { logError } from './_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function GET(request: Request) {
  const guard = await enforceApiSecurity(request, 'app_version', 60);
  if (guard.ok === false) return guard.response;

  try {
    return jsonResponse(getAppVersionPayload(), 200, guard);
  } catch (err) {
    logError('api_app_version_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(
          err,
          'Unable to retrieve application version metadata.'
        ),
      },
      500,
      guard
    );
  }
}

import { getRuntimeHealthPayload } from './_lib/backendCore.js';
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
  const guard = await enforceApiSecurity(request, 'health', 120);
  if (guard.ok === false) return guard.response;

  try {
    return jsonResponse(getRuntimeHealthPayload(), 200, guard);
  } catch (err) {
    logError('api_health_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        ok: false,
        status: 'unhealthy',
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Health check failed.'),
      },
      500,
      guard
    );
  }
}

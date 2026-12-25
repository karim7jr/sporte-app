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
  try {
    const guard = await enforceApiSecurity(request, 'health', 120, {
      memoryRateLimitOnly: true,
    });
    if (guard.ok === false) return guard.response;

    return jsonResponse(getRuntimeHealthPayload(), 200, guard);
  } catch (err) {
    console.error('[api_health_failed]', err);
    try {
      logError('api_health_failed', err);
    } catch {
      // Ignore logger errors
    }
    return jsonResponse(
      {
        ok: false,
        status: 'unhealthy',
        errorCode: 'INTERNAL_ERROR',
        error: 'Health check failed.',
        details: publicErrorMessage(err, 'Health check failed.'),
      },
      500
    );
  }
}

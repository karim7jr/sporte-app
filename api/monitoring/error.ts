import { normalizeClientErrorReport } from '../_lib/backendCore.js';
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
  const guard = await enforceApiSecurity(request, 'monitoring_error', 20);
  if (guard.ok === false) return guard.response;

  try {
    const parsed = await readJsonBody(request, guard);
    if (parsed.ok === false) {
      return parsed.response;
    }
    const result = normalizeClientErrorReport(parsed.data);
    if (result.report) {
      logError('client_runtime_error', undefined, {
        requestId: guard.requestId,
        ...result.report,
      });
    }
    return jsonResponse(result.body, result.status, guard);
  } catch (err) {
    logError('api_monitoring_error_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to record error telemetry.'),
      },
      500,
      guard
    );
  }
}

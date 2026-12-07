import { getAppVersionPayload } from './_lib/backendCore.js';
import { corsPreflightResponse, jsonResponse } from './_lib/http.js';

export function OPTIONS() {
  return corsPreflightResponse();
}

export function GET() {
  try {
    return jsonResponse(getAppVersionPayload());
  } catch (err) {
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unable to retrieve application version metadata.',
      },
      500
    );
  }
}

import { getPaymentsConfigPayload } from '../_lib/backendCore.js';
import { corsPreflightResponse, jsonResponse } from '../_lib/http.js';

export function OPTIONS() {
  return corsPreflightResponse();
}

export function GET() {
  try {
    return jsonResponse(getPaymentsConfigPayload());
  } catch (err) {
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unable to load payment gateway configuration.',
      },
      500
    );
  }
}

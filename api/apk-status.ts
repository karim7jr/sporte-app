import { getApkStatusPayload } from './_lib/backendCore.js';
import { corsPreflightResponse, jsonResponse } from './_lib/http.js';

export function OPTIONS() {
  return corsPreflightResponse();
}

export function GET() {
  try {
    return jsonResponse(getApkStatusPayload());
  } catch (err) {
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unable to check APK package status.',
      },
      500
    );
  }
}

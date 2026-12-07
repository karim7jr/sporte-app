import { verifyStripeSessionPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  jsonResponse,
  readJsonBody,
} from '../_lib/http.js';

export function OPTIONS() {
  return corsPreflightResponse();
}

export async function POST(request: Request) {
  try {
    const parsed = await readJsonBody(request);
    if (parsed.ok === false) {
      return parsed.response;
    }
    const result = await verifyStripeSessionPayload(parsed.data);
    return jsonResponse(result.body, result.status);
  } catch (err) {
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unable to verify payment session.',
      },
      500
    );
  }
}

import { verifyStripeSessionPayload } from '../_lib/backendCore';
import {
  corsPreflightResponse,
  jsonResponse,
  readJsonBody,
} from '../_lib/http';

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
  } catch {
    return jsonResponse({ error: 'Unable to verify payment session.' }, 500);
  }
}

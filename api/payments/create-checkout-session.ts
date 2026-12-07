import {
  createCheckoutSessionPayload,
  resolveSafeBaseUrl,
} from '../_lib/backendCore.js';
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
    const reqUrl = new URL(request.url, 'https://localhost');
    const host =
      request.headers.get('x-forwarded-host') ||
      request.headers.get('host') ||
      reqUrl.host;
    const proto =
      request.headers.get('x-forwarded-proto') ||
      reqUrl.protocol.replace(/:$/, '');
    const baseUrl = resolveSafeBaseUrl(host, proto);
    const result = await createCheckoutSessionPayload(parsed.data, baseUrl);
    return jsonResponse(result.body, result.status);
  } catch (err) {
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unable to create checkout session.',
      },
      500
    );
  }
}

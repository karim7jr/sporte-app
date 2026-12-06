import {
  createCheckoutSessionPayload,
  resolveSafeBaseUrl,
} from '../_lib/backendCore';
import { jsonResponse, readJsonBody } from '../_lib/http';

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (parsed.ok === false) {
    return parsed.response;
  }
  const reqUrl = new URL(request.url);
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
}

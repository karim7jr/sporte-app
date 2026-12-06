import { getAppVersionPayload } from './_lib/backendCore';
import { jsonResponse } from './_lib/http';

export function GET() {
  return jsonResponse(getAppVersionPayload());
}

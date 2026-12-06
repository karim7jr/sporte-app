import { jsonResponse } from './_lib/http';

export function GET() {
  return jsonResponse({ ok: true });
}

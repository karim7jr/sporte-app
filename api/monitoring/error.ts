import { corsPreflightResponse, runVercelApiRoute } from '../_lib/http.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export function POST(request: Request) {
  return runVercelApiRoute(request, 'monitoring_error', { parseBody: true });
}

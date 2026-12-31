import { corsPreflightResponse, runVercelApiRoute } from '../_lib/http.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export function POST(request: Request) {
  return runVercelApiRoute(request, 'validate_promo', { parseBody: true });
}

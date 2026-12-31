import { corsPreflightResponse, runVercelApiRoute } from './_lib/http.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export function GET(request: Request) {
  return runVercelApiRoute(request, 'app_version', {
    errorEvent: 'api_version_failed',
  });
}

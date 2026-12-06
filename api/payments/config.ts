import { getPaymentsConfigPayload } from '../_lib/backendCore';
import { corsPreflightResponse, jsonResponse } from '../_lib/http';

export function OPTIONS() {
  return corsPreflightResponse();
}

export function GET() {
  return jsonResponse(getPaymentsConfigPayload());
}

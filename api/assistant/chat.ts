import { generateAssistantChatPayload } from '../_lib/backendCore.js';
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
    const result = await generateAssistantChatPayload(parsed.data);
    return jsonResponse(result.body, result.status);
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Failed to process Smart Assistant request.';
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: message,
      },
      500
    );
  }
}

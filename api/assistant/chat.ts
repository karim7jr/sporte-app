import { generateAssistantChatPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  publicErrorMessage,
  readJsonBody,
} from '../_lib/http.js';
import { logError, logWarn } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = enforceApiSecurity(request, 'assistant_chat', 20);
  if (guard.ok === false) return guard.response;

  try {
    const parsed = await readJsonBody(request, guard);
    if (parsed.ok === false) {
      return parsed.response;
    }
    const result = await generateAssistantChatPayload(parsed.data);
    if (result.status >= 500) {
      logError('api_assistant_upstream_error', undefined, {
        requestId: guard.requestId,
        status: result.status,
        errorCode: (result.body as { errorCode?: string })?.errorCode,
      });
    } else if (result.status >= 400) {
      logWarn('api_assistant_client_error', {
        requestId: guard.requestId,
        status: result.status,
      });
    }
    return jsonResponse(result.body, result.status, guard);
  } catch (err) {
    logError('api_assistant_chat_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(
          err,
          'Failed to process Smart Assistant request.'
        ),
      },
      500,
      guard
    );
  }
}

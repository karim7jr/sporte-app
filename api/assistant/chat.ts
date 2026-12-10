import { generateAssistantChatPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  getVercelAssistantDeps,
  jsonResponse,
  publicErrorMessage,
  readJsonBody,
} from '../_lib/http.js';
import { logError, logWarn } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await enforceApiSecurity(request, 'assistant_chat', 15, {
    requireAuth: true,
    hourlyLimit: 15,
  });
  if (guard.ok === false) return guard.response;

  try {
    const parsed = await readJsonBody(request, guard);
    if (parsed.ok === false) {
      return parsed.response;
    }
    const result = await generateAssistantChatPayload(
      parsed.data,
      guard.auth,
      getVercelAssistantDeps()
    );
    const bodyMeta = result.body as {
      errorCode?: string;
      error?: string;
      details?: string;
      model?: string;
    };
    if (result.status >= 500) {
      logError('api_assistant_upstream_error', undefined, {
        requestId: guard.requestId,
        status: result.status,
        errorCode: bodyMeta?.errorCode,
        model: bodyMeta?.model,
        details: bodyMeta?.details || bodyMeta?.error,
      });
    } else if (result.status >= 400) {
      logWarn('api_assistant_client_error', {
        requestId: guard.requestId,
        status: result.status,
        errorCode: bodyMeta?.errorCode,
        model: bodyMeta?.model,
        details: bodyMeta?.details || bodyMeta?.error,
      });
    }
    return jsonResponse(result.body, result.status, {
      ...guard,
      extraHeaders: result.headers,
    });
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

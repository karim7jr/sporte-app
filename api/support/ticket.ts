import { createSupportTicketPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  publicErrorMessage,
  readJsonBody,
} from '../_lib/http.js';
import { logError, logInfo } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await enforceApiSecurity(request, 'support_ticket', 10);
  if (guard.ok === false) return guard.response;

  try {
    const parsed = await readJsonBody(request, guard);
    if (parsed.ok === false) {
      return parsed.response;
    }
    const result = createSupportTicketPayload(parsed.data);
    if (result.status === 200) {
      logInfo('support_ticket_created', {
        requestId: guard.requestId,
        ticketId: (result.body as { ticketId?: string })?.ticketId,
      });
    }
    return jsonResponse(result.body, result.status, guard);
  } catch (err) {
    logError('api_support_ticket_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to create support ticket.'),
      },
      500,
      guard
    );
  }
}

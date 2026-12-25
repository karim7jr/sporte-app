import { createSupportTicketPayload } from '../_lib/backendCore.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  readJsonBody,
  serverErrorResponse,
} from '../_lib/http.js';
import { logInfo } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  try {
    const guard = await enforceApiSecurity(request, 'support_ticket', 10, {
      memoryRateLimitOnly: true,
    });
    if (guard.ok === false) return guard.response;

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
    return serverErrorResponse(
      'api_support_ticket_failed',
      err,
      'Unable to create support ticket.'
    );
  }
}

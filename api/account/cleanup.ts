import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  serverErrorResponse,
} from '../_lib/http.js';
import { logInfo } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  try {
    const guard = await enforceApiSecurity(request, 'account_cleanup', 5, {
      requireAuth: true,
    });
    if (guard.ok === false) return guard.response;

    const uid = guard.auth?.uid;
    if (!uid) {
      return jsonResponse(
        { errorCode: 'AUTH_REQUIRED', error: 'Authentication required.' },
        401,
        guard
      );
    }

    const { deleteUserServerAccountDocs } = await import(
      '../_lib/firebaseAdmin.js'
    );
    await deleteUserServerAccountDocs(uid);
    logInfo('account_server_docs_cleaned', { requestId: guard.requestId, uid });
    return jsonResponse({ deleted: true }, 200, guard);
  } catch (err) {
    return serverErrorResponse(
      'api_account_cleanup_failed',
      err,
      'Unable to clean up account server records.'
    );
  }
}

import { deleteUserServerAccountDocs } from '../_lib/firebaseAdmin.js';
import {
  corsPreflightResponse,
  enforceApiSecurity,
  jsonResponse,
  publicErrorMessage,
} from '../_lib/http.js';
import { logError, logInfo } from '../_lib/logger.js';

export function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await enforceApiSecurity(request, 'account_cleanup', 5, {
    requireAuth: true,
  });
  if (guard.ok === false) return guard.response;

  try {
    const uid = guard.auth?.uid;
    if (!uid) {
      return jsonResponse(
        { errorCode: 'AUTH_REQUIRED', error: 'Authentication required.' },
        401,
        guard
      );
    }
    await deleteUserServerAccountDocs(uid);
    logInfo('account_server_docs_cleaned', { requestId: guard.requestId, uid });
    return jsonResponse({ deleted: true }, 200, guard);
  } catch (err) {
    logError('api_account_cleanup_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to clean up account server records.'),
      },
      500,
      guard
    );
  }
}

import { getStrings } from '../domain/i18n';

export type CoachErrorsMap = ReturnType<typeof getStrings>['coach']['errors'];

export function getAuthErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return '';
}

export function getFriendlyAuthError(
  err: unknown,
  tErrors: CoachErrorsMap,
  phase: 'signin' | 'create'
): string {
  const code = getAuthErrorCode(err);
  const msg = (
    err instanceof Error ? err.message : String(err)
  ).toLowerCase();

  let base: string;
  if (
    code === 'account/server-cleanup-failed' ||
    msg.includes('server-cleanup-failed')
  ) {
    base = tErrors.serverCleanupFailed;
  } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    base = tErrors.popupBlocked;
  } else if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/redirect-cancelled-by-user' ||
    msg.includes('popup-closed-by-user') ||
    msg.includes('cancelled-popup-request') ||
    msg.includes('redirect-cancelled-by-user')
  ) {
    base = tErrors.popupClosed;
  } else if (
    code === 'auth/unauthorized-domain' ||
    msg.includes('unauthorized-domain')
  ) {
    base = tErrors.unauthorizedDomain;
  } else if (
    code === 'auth/web-storage-unsupported' ||
    msg.includes('web-storage-unsupported')
  ) {
    base = tErrors.webStorageUnsupported;
  } else if (
    code === 'auth/too-many-requests' ||
    msg.includes('too-many-requests')
  ) {
    base = tErrors.tooManyRequests;
  } else if (
    code === 'auth/account-exists-with-different-credential' ||
    msg.includes('account-exists-with-different-credential')
  ) {
    base = tErrors.accountExistsDifferentCred;
  } else if (
    code === 'auth/operation-not-allowed' ||
    msg.includes('operation-not-allowed')
  ) {
    base = tErrors.operationNotAllowed;
  } else if (
    code === 'auth/user-disabled' ||
    msg.includes('user-disabled')
  ) {
    base = tErrors.userDisabled;
  } else if (
    code === 'auth/invalid-credential' ||
    msg.includes('invalid-credential')
  ) {
    base = tErrors.invalidCredential;
  } else if (
    code === 'auth/requires-recent-login' ||
    msg.includes('requires-recent-login')
  ) {
    base = tErrors.requiresRecentLogin;
  } else if (
    code === 'auth/internal-error' ||
    msg.includes('internal-error')
  ) {
    base = tErrors.internalError;
  } else if (
    code === 'auth/network-request-failed' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('network-request-failed') ||
    msg.includes('client is offline') ||
    msg.includes("backend didn't respond") ||
    msg.includes('failed to get document') ||
    msg.includes('deadline-exceeded') ||
    msg.includes('unavailable') ||
    msg.includes('failed to fetch') ||
    msg.includes('network error')
  ) {
    base = tErrors.networkError;
  } else if (
    code === 'permission-denied' ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions')
  ) {
    base = tErrors.permissionDenied;
  } else {
    base = phase === 'signin' ? tErrors.genericSignIn : tErrors.genericCreate;
  }

  return code ? `${base} (${code})` : base;
}

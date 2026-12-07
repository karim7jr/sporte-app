export function isOfflineOrNetworkError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  return (
    (typeof navigator !== 'undefined' && !navigator.onLine) ||
    message.includes('client is offline') ||
    message.includes("backend didn't respond") ||
    message.includes('unavailable') ||
    message.includes('deadline-exceeded') ||
    message.includes('network-request-failed') ||
    message.includes('failed to fetch') ||
    message.includes('network error')
  );
}

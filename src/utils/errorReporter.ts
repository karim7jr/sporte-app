import { APP_VERSION } from '../domain/appVersion';

export type ClientErrorKind =
  | 'react_boundary'
  | 'window_error'
  | 'unhandled_rejection';

const MAX_REPORTS_PER_SESSION = 5;
let sentCount = 0;
const seenMessages = new Set<string>();
let handlersInstalled = false;

function sanitizeErrorText(raw: unknown, maxLen: number): string {
  const str =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
      ? raw
      : String(raw ?? '');
  return str
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isIgnoredRuntimeNoise(message: string, stack: string): boolean {
  const combined = `${message} ${stack}`;
  if (
    /WebSocket closed without opened/i.test(combined) ||
    /@vite\/client/i.test(combined) ||
    /ResizeObserver loop/i.test(combined) ||
    /chrome-extension:\/\/|moz-extension:\/\//i.test(combined)
  ) {
    return true;
  }
  return false;
}

export function reportClientError(
  kind: ClientErrorKind,
  err: unknown,
  extraStack?: string
): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return;
  }
  if (!navigator.onLine) return;
  if (sentCount >= MAX_REPORTS_PER_SESSION) return;

  const message = sanitizeErrorText(err, 300);
  if (!message) return;

  const stackRaw =
    extraStack || (err instanceof Error ? err.stack ?? '' : '');
  if (isIgnoredRuntimeNoise(message, stackRaw)) return;

  const dedupeKey = `${kind}:${message}`;
  if (seenMessages.has(dedupeKey)) return;
  seenMessages.add(dedupeKey);
  sentCount += 1;
  const payload = JSON.stringify({
    kind,
    message,
    route: window.location.pathname.slice(0, 120) || '/',
    release: APP_VERSION,
    ...(stackRaw ? { stackPreview: sanitizeErrorText(stackRaw, 500) } : {}),
  });

  try {
    if (typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon('/api/monitoring/error', blob)) {
        return;
      }
    }
    void fetch('/api/monitoring/error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Never let telemetry throw inside error handlers
  }
}

export function installGlobalErrorHandlers(): void {
  if (typeof window === 'undefined' || handlersInstalled) return;
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    reportClientError(
      'window_error',
      event.error ?? event.message ?? 'Uncaught window error'
    );
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(
      'unhandled_rejection',
      event.reason ?? 'Unhandled promise rejection'
    );
  });
}

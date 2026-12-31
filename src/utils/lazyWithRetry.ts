import { type ComponentType, lazy, type LazyExoticComponent } from 'react';

const RELOAD_GUARD_KEY = 'sf_chunk_reload_ts';
const RELOAD_COOLDOWN_MS = 15_000;

export function isDynamicImportError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : String(err ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Outdated Optimize Dep/i.test(
    msg
  );
}

export function isStaleModuleRuntimeError(err: unknown): boolean {
  if (isDynamicImportError(err)) return true;
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : String(err ?? '');
  return /Invalid hook call|Cannot read properties of null \(reading '(?:useEffect|useState|useMemo|useCallback|useRef|useContext|useLayoutEffect|useReducer|useId|useSyncExternalStore|useTransition|useDeferredValue|use)'\)/i.test(
    msg
  );
}

export function tryGuardedPageReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const prev = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    const now = Date.now();
    if (!Number.isFinite(prev) || now - prev > RELOAD_COOLDOWN_MS) {
      window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore storage errors and fall back to manual recovery UI
  }
  return false;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function importWithRetry<T>(
  importer: () => Promise<T>
): Promise<T> {
  const delays = [0, 350, 900];
  let lastError: unknown;

  for (let attempt = 0; attempt < delays.length; attempt += 1) {
    if (delays[attempt] > 0) {
      await wait(delays[attempt]);
    }
    try {
      return await importer();
    } catch (err) {
      lastError = err;
      if (!isDynamicImportError(err)) {
        throw err;
      }
    }
  }

  // All retries failed on a dynamic chunk/module fetch:
  // perform at most one guarded reload within cooldown to refresh stale chunk manifests or dev dep hashes.
  if (isDynamicImportError(lastError) && tryGuardedPageReload()) {
    // Hold promise pending briefly while browser navigates so ErrorBoundary doesn't flash
    await wait(5000);
  }

  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(() => importWithRetry(importer));
}

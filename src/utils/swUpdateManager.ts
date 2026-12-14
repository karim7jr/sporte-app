import {
  APP_BUILD_CODE,
  APP_VERSION,
  isNewerVersion,
} from '../domain/appVersion';
import { invalidateCachePrefix } from '../storage/smartCache';
import { tryGuardedPageReload } from './lazyWithRetry';

const BUILD_RELOAD_KEY = 'sf_reloaded_for_build_v1';
const CHECK_THROTTLE_MS = 30_000;

let lastCheckTimestamp = 0;

export async function clearAppRuntimeCaches(): Promise<void> {
  invalidateCachePrefix('app_version_info');
  invalidateCachePrefix('apk_status');

  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => !k.includes('history') && !k.includes('catalog'))
        .map((k) => caches.delete(k))
    );
  } catch {
    // Ignore cache storage restrictions
  }
}

export async function forceActivateLatestApp(): Promise<void> {
  try {
    await clearAppRuntimeCaches();

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update().catch(() => {});
        const waitingWorker = reg.waiting;
        if (waitingWorker) {
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              navigator.serviceWorker.removeEventListener(
                'controllerchange',
                finish
              );
              resolve();
            };
            navigator.serviceWorker.addEventListener('controllerchange', finish, {
              once: true,
            });
            try {
              waitingWorker.postMessage({ type: 'SKIP_WAITING' });
            } catch {
              finish();
            }
            window.setTimeout(finish, 1400);
          });
        } else {
          // Unregister any stale service worker when forcing a clean refresh
          await reg.unregister().catch(() => {});
        }
      }
    }
  } catch {
    // Proceed to reload even if SW cleanup is restricted
  } finally {
    window.location.reload();
  }
}

export async function checkLiveServerUpdateAndSyncSW(options?: {
  force?: boolean;
  allowAutoReload?: boolean;
}): Promise<{ serverNewer: boolean; swWaiting: boolean }> {
  const now = Date.now();
  if (!options?.force && now - lastCheckTimestamp < CHECK_THROTTLE_MS) {
    return { serverNewer: false, swWaiting: false };
  }
  lastCheckTimestamp = now;

  let swWaiting = false;
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          swWaiting = true;
          try {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          } catch {
            // Ignore postMessage failures
          }
        }
      }
    } catch {
      // Ignore restricted frame SW errors
    }
  }

  let serverNewer = false;
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    try {
      const res = await fetch(`/api/app-version?t=${now}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (res.ok && contentType.includes('application/json')) {
        const parsed = (await res.json()) as {
          version?: unknown;
          buildCode?: unknown;
        } | null;
        if (parsed && typeof parsed.version === 'string') {
          const buildCodeNum =
            typeof parsed.buildCode === 'number' ? parsed.buildCode : undefined;
          serverNewer = isNewerVersion(
            parsed.version,
            buildCodeNum,
            APP_VERSION,
            APP_BUILD_CODE
          );
          if (serverNewer && options?.allowAutoReload) {
            const targetKey = `${parsed.version}:${buildCodeNum ?? ''}`;
            let alreadyReloadedForTarget = false;
            try {
              alreadyReloadedForTarget =
                window.sessionStorage.getItem(BUILD_RELOAD_KEY) === targetKey;
              if (!alreadyReloadedForTarget) {
                window.sessionStorage.setItem(BUILD_RELOAD_KEY, targetKey);
              }
            } catch {
              // Proceed with guarded cooldown reload
            }

            if (!alreadyReloadedForTarget) {
              await clearAppRuntimeCaches();
              if (
                typeof navigator !== 'undefined' &&
                'serviceWorker' in navigator
              ) {
                const reg = await navigator.serviceWorker
                  .getRegistration()
                  .catch(() => undefined);
                if (reg && !reg.waiting) {
                  await reg.unregister().catch(() => {});
                }
              }
              tryGuardedPageReload();
            }
          }
        }
      }
    } catch {
      // Ignore transient network failures during background checks
    }
  }

  return { serverNewer, swWaiting };
}

export function attachAutoUpdateLifecycle(): () => void {
  if (typeof window === 'undefined') return () => {};

  const hadInitialController =
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    Boolean(navigator.serviceWorker.controller);

  let reloading = false;
  const handleControllerChange = () => {
    if (!hadInitialController || reloading) return;
    reloading = true;
    void clearAppRuntimeCaches().finally(() => {
      tryGuardedPageReload();
    });
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      handleControllerChange
    );
  }

  const handleVisibilityOrOnline = () => {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'hidden'
    ) {
      return;
    }
    void checkLiveServerUpdateAndSyncSW({ allowAutoReload: true });
  };

  document.addEventListener('visibilitychange', handleVisibilityOrOnline);
  window.addEventListener('online', handleVisibilityOrOnline);

  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
    window.removeEventListener('online', handleVisibilityOrOnline);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        handleControllerChange
      );
    }
  };
}

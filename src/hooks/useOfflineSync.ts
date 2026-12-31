import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { SavedWorkoutSession } from '../domain/types';
import {
  enqueueCompletedSessionSync,
  enqueueProgressSnapshotSync,
  flushPendingSyncQueue,
  loadPendingSyncQueue,
  readCachedHistory,
  syncCatalogToServiceWorkerCache,
  syncHistoryToServiceWorkerCache,
} from '../offline/offlineCacheService';
import { TraineeProgressDoc } from '../firebase/coachService';
import {
  attachAutoUpdateLifecycle,
  checkLiveServerUpdateAndSyncSW,
} from '../utils/swUpdateManager';

interface UseOfflineSyncOptions {
  workoutHistory: SavedWorkoutSession[];
  activeTraineeUid?: string;
  dataOwnerUid?: string;
  onHydrateCachedHistory?: (
    cachedSessions: SavedWorkoutSession[],
    ownerUid: string
  ) => void;
  onSyncFatalError?: (err: unknown) => void;
}

export function useOfflineSync({
  workoutHistory,
  activeTraineeUid,
  dataOwnerUid,
  onHydrateCachedHistory,
  onSyncFatalError,
}: UseOfflineSyncOptions) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [swReady, setSwReady] = useState(false);
  const [catalogCached, setCatalogCached] = useState(false);
  const [historyCachedCount, setHistoryCachedCount] = useState(0);
  const [pendingCount, setPendingCount] = useState<number>(() =>
    loadPendingSyncQueue(activeTraineeUid).length
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [justSyncedCount, setJustSyncedCount] = useState<number | null>(null);

  const syncingRef = useRef(false);
  const clearSyncedNoticeTimerRef = useRef<number | null>(null);
  const hydratedUidRef = useRef<string | null>(null);

  const refreshPendingCount = useCallback(
    (uidOverride?: string) => {
      const targetUid = uidOverride ?? activeTraineeUid;
      setPendingCount(loadPendingSyncQueue(targetUid).length);
    },
    [activeTraineeUid]
  );

  const triggerSync = useCallback(
    async (uidOverride?: string) => {
      const targetUid = uidOverride ?? activeTraineeUid;
      if (!targetUid) {
        setPendingCount(0);
        return;
      }
      if (syncingRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setPendingCount(loadPendingSyncQueue(targetUid).length);
        return;
      }
      const currentQueue = loadPendingSyncQueue(targetUid);
      if (currentQueue.length === 0) {
        setPendingCount(0);
        return;
      }

      syncingRef.current = true;
      setIsSyncing(true);
      try {
        const result = await flushPendingSyncQueue(targetUid);
        setPendingCount(result.remainingCount);
        if (result.syncedCount > 0) {
          setJustSyncedCount(result.syncedCount);
          if (clearSyncedNoticeTimerRef.current) {
            window.clearTimeout(clearSyncedNoticeTimerRef.current);
          }
          clearSyncedNoticeTimerRef.current = window.setTimeout(() => {
            setJustSyncedCount(null);
          }, 4500);
        }
        if (result.fatalError && onSyncFatalError) {
          onSyncFatalError(result.fatalError);
        }
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [activeTraineeUid, onSyncFatalError]
  );

  // Register Service Worker and hydrate catalog during idle after first paint
  useEffect(() => {
    let cancelled = false;
    let idleTimer: number | null = null;
    let idleHandle: number | null = null;

    const handleSwMessage = (event: MessageEvent) => {
      if (
        event.data?.type === 'STRENGTH_FITNESS_SYNC_PENDING' ||
        event.data?.type === 'QOWAFIT_SYNC_PENDING'
      ) {
        void triggerSync();
      }
    };
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    const runBackgroundCacheSetup = () => {
      if (cancelled) return;
      if (import.meta.env.DEV) {
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          void navigator.serviceWorker
            .register('/dev-sw.js', { scope: '/' })
            .then((reg) => {
              void reg.update().catch(() => {});
              if (!cancelled) setSwReady(true);
            })
            .catch(() => {
              // Ignore SW registration failure in restricted frames
            });
        }
      } else {
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          void navigator.serviceWorker
            .getRegistrations()
            .then((regs) =>
              Promise.all(
                regs
                  .filter((reg) => {
                    const url =
                      reg.active?.scriptURL ||
                      reg.waiting?.scriptURL ||
                      reg.installing?.scriptURL ||
                      '';
                    try {
                      return new URL(url).pathname.endsWith('/dev-sw.js');
                    } catch {
                      return url.endsWith('/dev-sw.js');
                    }
                  })
                  .map((reg) => reg.unregister().catch(() => false))
              )
            )
            .catch(() => {});
        }
        try {
          registerSW({
            immediate: true,
            onRegisteredSW(_swUrl, reg) {
              if (reg) {
                void reg.update().catch(() => {});
              }
              if (!cancelled) setSwReady(true);
            },
            onNeedRefresh() {
              void checkLiveServerUpdateAndSyncSW({
                force: true,
                allowAutoReload: true,
              });
            },
            onOfflineReady() {
              if (!cancelled) setSwReady(true);
            },
          });
        } catch {
          // Ignore registration issues in unsupported environments
        }
      }

      void checkLiveServerUpdateAndSyncSW({ allowAutoReload: true });

      void syncCatalogToServiceWorkerCache().then((ok) => {
        if (ok && !cancelled) setCatalogCached(true);
      });
    };

    const scheduleIdleSetup = () => {
      if (cancelled) return;
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(runBackgroundCacheSetup, {
          timeout: 3200,
        });
      } else {
        idleTimer = window.setTimeout(runBackgroundCacheSetup, 2200);
      }
    };

    if (typeof document !== 'undefined' && document.readyState === 'complete') {
      scheduleIdleSetup();
    } else if (typeof window !== 'undefined') {
      window.addEventListener('load', scheduleIdleSetup, { once: true });
    }

    const detachAutoUpdate = attachAutoUpdateLifecycle();

    return () => {
      cancelled = true;
      detachAutoUpdate();
      if (typeof window !== 'undefined') {
        window.removeEventListener('load', scheduleIdleSetup);
        const win = window as Window & { cancelIdleCallback?: (id: number) => void };
        if (idleHandle !== null) win.cancelIdleCallback?.(idleHandle);
        if (idleTimer !== null) window.clearTimeout(idleTimer);
      }
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [triggerSync]);

  // Hydrate cached history ONLY for the matching authenticated user uid
  useEffect(() => {
    setPendingCount(loadPendingSyncQueue(activeTraineeUid).length);
    if (!activeTraineeUid || dataOwnerUid !== activeTraineeUid) {
      if (!activeTraineeUid) {
        hydratedUidRef.current = null;
        setHistoryCachedCount(0);
      }
      return;
    }
    if (hydratedUidRef.current === activeTraineeUid) {
      return;
    }
    hydratedUidRef.current = activeTraineeUid;
    let cancelled = false;
    void readCachedHistory(activeTraineeUid).then((cached) => {
      if (!cancelled && cached.length > 0 && onHydrateCachedHistory) {
        onHydrateCachedHistory(cached, activeTraineeUid);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTraineeUid, dataOwnerUid, onHydrateCachedHistory]);

  // Mirror workout history changes into Service Worker Cache Storage scoped by uid
  useEffect(() => {
    if (!activeTraineeUid || dataOwnerUid !== activeTraineeUid) {
      return;
    }
    const ownerSnapshot = activeTraineeUid;
    const timer = window.setTimeout(() => {
      void syncHistoryToServiceWorkerCache(workoutHistory, ownerSnapshot).then(
        (ok) => {
          if (ok) {
            setHistoryCachedCount(workoutHistory.length);
          }
        }
      );
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [workoutHistory, activeTraineeUid, dataOwnerUid]);

  // Track online/offline state and flush pending changes upon reconnection
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void triggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleFocus = () => {
      const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setIsOnline(onlineNow);
      if (onlineNow) {
        void triggerSync();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleFocus);
    };
  }, [triggerSync]);

  // Automatically flush pending items when authenticated trainee becomes active online
  useEffect(() => {
    if (isOnline && activeTraineeUid) {
      void triggerSync();
    }
  }, [isOnline, activeTraineeUid, triggerSync]);

  useEffect(() => {
    return () => {
      if (clearSyncedNoticeTimerRef.current) {
        window.clearTimeout(clearSyncedNoticeTimerRef.current);
      }
    };
  }, []);

  const queueSessionSync = useCallback(
    (traineeUid: string, coachId: string, session: SavedWorkoutSession) => {
      const next = enqueueCompletedSessionSync(traineeUid, coachId, session);
      setPendingCount(next.length);
    },
    []
  );

  const queueProgressSync = useCallback(
    (
      traineeUid: string,
      coachId: string,
      displayName: string,
      payload: Omit<TraineeProgressDoc, 'traineeId' | 'coachId' | 'displayName'>
    ) => {
      const next = enqueueProgressSnapshotSync(
        traineeUid,
        coachId,
        displayName,
        payload
      );
      setPendingCount(next.length);
    },
    []
  );

  return {
    isOnline,
    swReady,
    catalogCached,
    historyCachedCount,
    pendingCount,
    isSyncing,
    justSyncedCount,
    triggerSync,
    queueSessionSync,
    queueProgressSync,
    refreshPendingCount,
  };
}

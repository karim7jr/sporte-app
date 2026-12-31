import type { WorkoutTemplate } from '../domain/exerciseCatalog';
import { Exercise, SavedWorkoutSession } from '../domain/types';
import type { TraineeProgressDoc } from '../firebase/coachService';
import { isOfflineOrNetworkError } from '../firebase/networkErrors';

export const CATALOG_CACHE_NAME = 'strength-fitness-catalog-cache';
export const HISTORY_CACHE_NAME = 'strength-fitness-history-cache';
export const CATALOG_CACHE_URL = '/offline-api/catalog.json';
export const HISTORY_CACHE_URL = '/offline-api/history.json';
const PENDING_QUEUE_STORAGE_KEY = 'strength_fitness_pending_sync_v1';

export interface CachedCatalogPayload {
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  cachedAt: number;
}

export interface CachedHistoryPayload {
  sessions: SavedWorkoutSession[];
  ownerUid?: string;
  cachedAt: number;
}

export type PendingSyncMutation =
  | {
      kind: 'completed_session';
      id: string;
      traineeUid: string;
      coachId: string;
      session: SavedWorkoutSession;
      queuedAt: number;
    }
  | {
      kind: 'progress_snapshot';
      id: string;
      traineeUid: string;
      coachId: string;
      displayName: string;
      payload: Omit<TraineeProgressDoc, 'traineeId' | 'coachId' | 'displayName'>;
      queuedAt: number;
    };

function hasCacheStorage(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

function normalizeQueueUid(uid?: string | null): string | null {
  const trimmed = typeof uid === 'string' ? uid.trim() : '';
  if (!trimmed || trimmed === 'guest') return null;
  return trimmed;
}

function getPendingQueueKey(uid?: string | null): string {
  const normalized = normalizeQueueUid(uid);
  if (!normalized) return PENDING_QUEUE_STORAGE_KEY;
  return `${PENDING_QUEUE_STORAGE_KEY}:u:${encodeURIComponent(normalized)}`;
}

function getHistoryCacheUrl(uid?: string | null): string {
  const normalized = normalizeQueueUid(uid);
  if (!normalized) return HISTORY_CACHE_URL;
  return `/offline-api/history-${encodeURIComponent(normalized)}.json`;
}

export async function syncCatalogToServiceWorkerCache(): Promise<boolean> {
  if (!hasCacheStorage()) return false;
  try {
    const [{ EXERCISE_CATALOG, WORKOUT_TEMPLATES }, cache] = await Promise.all([
      import('../domain/exerciseCatalog'),
      caches.open(CATALOG_CACHE_NAME),
    ]);
    const body: CachedCatalogPayload = {
      exercises: EXERCISE_CATALOG,
      templates: WORKOUT_TEMPLATES,
      cachedAt: Date.now(),
    };
    const response = new Response(JSON.stringify(body), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'max-age=2592000',
      },
    });
    await cache.put(CATALOG_CACHE_URL, response);
    return true;
  } catch {
    return false;
  }
}

export async function readCachedCatalog(): Promise<CachedCatalogPayload | null> {
  if (!hasCacheStorage()) return null;
  try {
    const cache = await caches.open(CATALOG_CACHE_NAME);
    const match = await cache.match(CATALOG_CACHE_URL);
    if (!match) return null;
    const data = (await match.json()) as Partial<CachedCatalogPayload>;
    if (!Array.isArray(data.exercises) || !Array.isArray(data.templates)) {
      return null;
    }
    return {
      exercises: data.exercises,
      templates: data.templates,
      cachedAt: typeof data.cachedAt === 'number' ? data.cachedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function syncHistoryToServiceWorkerCache(
  sessions: SavedWorkoutSession[],
  ownerUid?: string | null
): Promise<boolean> {
  if (!hasCacheStorage()) return false;
  const normalized = normalizeQueueUid(ownerUid);
  if (!normalized) return false;
  try {
    const cache = await caches.open(HISTORY_CACHE_NAME);
    const body: CachedHistoryPayload = {
      sessions,
      ownerUid: normalized,
      cachedAt: Date.now(),
    };
    const response = new Response(JSON.stringify(body), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });
    await cache.put(getHistoryCacheUrl(normalized), response);
    return true;
  } catch {
    return false;
  }
}

export async function readCachedHistory(
  ownerUid?: string | null
): Promise<SavedWorkoutSession[]> {
  if (!hasCacheStorage()) return [];
  const normalized = normalizeQueueUid(ownerUid);
  if (!normalized) return [];
  try {
    const cache = await caches.open(HISTORY_CACHE_NAME);
    const match = await cache.match(getHistoryCacheUrl(normalized));
    if (!match) return [];
    const data = (await match.json()) as Partial<CachedHistoryPayload>;
    if (data.ownerUid && data.ownerUid !== normalized) {
      return [];
    }
    return Array.isArray(data.sessions) ? data.sessions : [];
  } catch {
    return [];
  }
}

function readRawQueue(key: string): PendingSyncMutation[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingSyncMutation[]) : [];
  } catch {
    return [];
  }
}

function savePendingSyncQueue(
  queue: PendingSyncMutation[],
  uid?: string | null
): void {
  try {
    const key = getPendingQueueKey(uid);
    if (queue.length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(queue));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function migrateLegacyQueueForUid(uid: string): void {
  const legacyItems = readRawQueue(PENDING_QUEUE_STORAGE_KEY);
  if (legacyItems.length === 0) return;

  const ownedByUid = legacyItems.filter((item) => item?.traineeUid === uid);
  if (ownedByUid.length === 0) return;

  const remainingLegacy = legacyItems.filter((item) => item?.traineeUid !== uid);
  const existingUidItems = readRawQueue(getPendingQueueKey(uid));
  const seenKeys = new Set(existingUidItems.map((i) => `${i.kind}:${i.id}`));
  const merged = [...existingUidItems];
  for (const item of ownedByUid) {
    const dedupeKey = `${item.kind}:${item.id}`;
    if (!seenKeys.has(dedupeKey)) {
      seenKeys.add(dedupeKey);
      merged.push(item);
    }
  }
  savePendingSyncQueue(merged, uid);
  savePendingSyncQueue(remainingLegacy, null);
}

export function loadPendingSyncQueue(uid?: string | null): PendingSyncMutation[] {
  const normalized = normalizeQueueUid(uid);
  if (!normalized) {
    return [];
  }
  migrateLegacyQueueForUid(normalized);
  return readRawQueue(getPendingQueueKey(normalized)).filter(
    (item) => item?.traineeUid === normalized
  );
}

async function registerBackgroundSyncTag(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const syncMgr = (reg as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    }).sync;
    if (syncMgr) {
      await syncMgr.register('strength-fitness-sync-pending');
    }
  } catch {
    // Background Sync API optional across browsers
  }
}

export function enqueueCompletedSessionSync(
  traineeUid: string,
  coachId: string,
  session: SavedWorkoutSession
): PendingSyncMutation[] {
  const normalized = normalizeQueueUid(traineeUid);
  if (!normalized) return [];
  const current = loadPendingSyncQueue(normalized);
  const deduped = current.filter(
    (item) => !(item.kind === 'completed_session' && item.id === session.id)
  );
  const next: PendingSyncMutation[] = [
    ...deduped,
    {
      kind: 'completed_session',
      id: session.id,
      traineeUid: normalized,
      coachId,
      session,
      queuedAt: Date.now(),
    },
  ];
  savePendingSyncQueue(next, normalized);
  void registerBackgroundSyncTag();
  return next;
}

export function enqueueProgressSnapshotSync(
  traineeUid: string,
  coachId: string,
  displayName: string,
  payload: Omit<TraineeProgressDoc, 'traineeId' | 'coachId' | 'displayName'>
): PendingSyncMutation[] {
  const normalized = normalizeQueueUid(traineeUid);
  if (!normalized) return [];
  const current = loadPendingSyncQueue(normalized);
  const deduped = current.filter(
    (item) => !(item.kind === 'progress_snapshot' && item.traineeUid === normalized)
  );
  const next: PendingSyncMutation[] = [
    ...deduped,
    {
      kind: 'progress_snapshot',
      id: `progress_${normalized}`,
      traineeUid: normalized,
      coachId,
      displayName,
      payload,
      queuedAt: Date.now(),
    },
  ];
  savePendingSyncQueue(next, normalized);
  void registerBackgroundSyncTag();
  return next;
}

export interface FlushResult {
  syncedCount: number;
  remainingCount: number;
  fatalError?: unknown;
}

export async function flushPendingSyncQueue(
  activeTraineeUid?: string
): Promise<FlushResult> {
  const normalized = normalizeQueueUid(activeTraineeUid);
  if (!normalized) {
    return { syncedCount: 0, remainingCount: 0 };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const q = loadPendingSyncQueue(normalized);
    return { syncedCount: 0, remainingCount: q.length };
  }

  const queue = loadPendingSyncQueue(normalized);
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0 };
  }

  const { syncCompletedSession, syncTraineeProgress } = await import(
    '../firebase/coachService'
  );

  const remaining: PendingSyncMutation[] = [];
  let syncedCount = 0;

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    if (item.traineeUid !== normalized) {
      continue;
    }

    try {
      if (item.kind === 'completed_session') {
        await syncCompletedSession(normalized, item.coachId, item.session);
      } else {
        await syncTraineeProgress(
          normalized,
          item.coachId,
          item.displayName,
          item.payload
        );
      }
      syncedCount += 1;
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        // Keep this and all remaining items queued until connectivity stabilizes
        remaining.push(...queue.slice(i).filter((q) => q.traineeUid === normalized));
        savePendingSyncQueue(remaining, normalized);
        return { syncedCount, remainingCount: remaining.length };
      }
      const nextQueue = [
        ...remaining,
        ...queue.slice(i).filter((q) => q.traineeUid === normalized),
      ];
      savePendingSyncQueue(nextQueue, normalized);
      return {
        syncedCount,
        remainingCount: nextQueue.length,
        fatalError: err,
      };
    }
  }

  savePendingSyncQueue(remaining, normalized);
  return { syncedCount, remainingCount: remaining.length };
}

export function clearOfflineCacheStorage(uid?: string | null): void {
  const normalized = normalizeQueueUid(uid);
  try {
    if (normalized) {
      localStorage.removeItem(getPendingQueueKey(normalized));
    } else {
      localStorage.removeItem(PENDING_QUEUE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage cleanup errors
  }
  if (hasCacheStorage()) {
    if (normalized) {
      void caches
        .open(HISTORY_CACHE_NAME)
        .then((cache) => cache.delete(getHistoryCacheUrl(normalized)))
        .catch(() => {
          // Ignore cache delete errors
        });
    } else {
      void caches.delete(HISTORY_CACHE_NAME).catch(() => {
        // Ignore cache delete errors
      });
    }
  }
}

import { CheckCircle2, CloudOff, RefreshCw } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { Language } from '../domain/types';

interface OfflineSyncBannerProps {
  lang: Language;
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  justSyncedCount: number | null;
  catalogCached: boolean;
  historyCachedCount: number;
  onSyncNow: () => void;
}

export function OfflineSyncBanner({
  lang,
  isOnline,
  pendingCount,
  isSyncing,
  justSyncedCount,
  catalogCached,
  historyCachedCount,
  onSyncNow,
}: OfflineSyncBannerProps) {
  const t = getStrings(lang).offline;

  const shouldShow =
    !isOnline || pendingCount > 0 || isSyncing || justSyncedCount !== null;

  if (!shouldShow) {
    return null;
  }

  if (!isOnline) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="fixed bottom-20 md:bottom-6 inset-x-4 z-40 max-w-xl mx-auto rounded-2xl border border-amber-200 dark:border-amber-700/60 bg-amber-50/95 dark:bg-[#1e1912]/95 backdrop-blur-md px-4 py-3.5 sm:px-5 shadow-xl dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_12px_28px_-8px_rgba(0,0,0,0.65)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <CloudOff className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                {t.offlineTitle}
              </p>
              <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
                {t.offlineBody(catalogCached, historyCachedCount)}
                {pendingCount > 0 ? ` · ${t.pendingQueue(pendingCount)}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {pendingCount > 0 && (
              <span className="text-xs font-mono font-semibold tabular-nums text-amber-800 dark:text-amber-300 whitespace-nowrap">
                {t.pendingShort(pendingCount)}
              </span>
            )}
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>{t.retryConnectionBtn}</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (pendingCount > 0 || isSyncing) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="fixed bottom-20 md:bottom-6 inset-x-4 z-40 max-w-xl mx-auto rounded-2xl border border-teal-200 dark:border-teal-700/60 bg-teal-50/95 dark:bg-[#102026]/95 backdrop-blur-md px-4 py-3 sm:px-5 shadow-xl dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_12px_28px_-8px_rgba(0,0,0,0.65)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <RefreshCw
              className={`w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 ${
                isSyncing ? 'animate-spin' : ''
              }`}
            />
            <p className="text-sm font-medium text-teal-900 dark:text-teal-100">
              {isSyncing ? t.syncingNow : t.pendingQueue(pendingCount)}
            </p>
          </div>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            {isSyncing ? t.syncingBtn : t.syncNowBtn}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 inset-x-4 z-40 max-w-xl mx-auto rounded-2xl border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50/95 dark:bg-[#10211c]/95 backdrop-blur-md px-4 py-3 sm:px-5 shadow-xl dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_12px_28px_-8px_rgba(0,0,0,0.65)]"
    >
      <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-900 dark:text-emerald-100">
        <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
        <span>{t.syncedNotice(justSyncedCount ?? 0)}</span>
      </div>
    </section>
  );
}

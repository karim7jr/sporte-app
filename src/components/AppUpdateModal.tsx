import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  APP_BUILD_CODE,
  APP_RELEASE_HIGHLIGHTS,
  APP_VERSION,
  AppVersionResponse,
} from '../domain/appVersion';
import { getStrings } from '../domain/i18n';
import { Language } from '../domain/types';
import { getCached, invalidateCache, setCached } from '../storage/smartCache';

const APP_VERSION_CACHE_KEY = 'app_version_info';
const APP_VERSION_TTL_MS = 5 * 60 * 1000;

interface AppUpdateModalProps {
  isOpen: boolean;
  lang: Language;
  isNativeApk: boolean;
  onClose: () => void;
}

type CheckPhase = 'idle' | 'checking' | 'up_to_date' | 'update_ready' | 'error';

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  const mb = bytes / (1000 * 1000);
  return `${mb.toFixed(1)} MB`;
}

function detectRuntimeMode(isNativeApk: boolean): 'apk' | 'pwa' | 'web' {
  if (isNativeApk) return 'apk';
  if (typeof window === 'undefined') return 'web';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;
  return isStandalone ? 'pwa' : 'web';
}

export function AppUpdateModal({
  isOpen,
  lang,
  isNativeApk,
  onClose,
}: AppUpdateModalProps) {
  const strings = getStrings(lang);
  const u = strings.updates;

  const [phase, setPhase] = useState<CheckPhase>('idle');
  const [remoteInfo, setRemoteInfo] = useState<AppVersionResponse | null>(null);
  const [swWaiting, setSwWaiting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [checkingApk, setCheckingApk] = useState(false);

  const runtimeMode = detectRuntimeMode(isNativeApk);
  const runtimeLabel =
    runtimeMode === 'apk'
      ? u.runtimeApk
      : runtimeMode === 'pwa'
      ? u.runtimePwa
      : u.runtimeWeb;

  const runUpdateCheck = useCallback(async (forceRefresh = false) => {
    setPhase('checking');
    try {
      let hasWaitingSw = false;
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update();
            hasWaitingSw = Boolean(reg.waiting);
          }
        } catch {
          // Service worker update check is optional in restricted frames
        }
      }
      setSwWaiting(hasWaitingSw);

      if (forceRefresh) {
        invalidateCache(APP_VERSION_CACHE_KEY);
      } else {
        const cachedVersion = getCached<AppVersionResponse>(APP_VERSION_CACHE_KEY);
        if (cachedVersion) {
          setRemoteInfo(cachedVersion);
          const serverNewer =
            typeof cachedVersion.buildCode === 'number' &&
            cachedVersion.buildCode > APP_BUILD_CODE;
          setPhase(serverNewer || hasWaitingSw ? 'update_ready' : 'up_to_date');
          return;
        }
      }

      const res = await fetch('/api/app-version', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok || !contentType.includes('application/json')) {
        setRemoteInfo({
          version: APP_VERSION,
          buildCode: APP_BUILD_CODE,
          releasedAt: '',
          appName: strings.appName,
          apkAvailable: false,
          apkUrl: null,
          apkVersion: null,
          apkSizeBytes: null,
          highlights: APP_RELEASE_HIGHLIGHTS,
        });
        setPhase(hasWaitingSw ? 'update_ready' : 'up_to_date');
        return;
      }
      const data = (await res.json()) as AppVersionResponse;
      setCached(APP_VERSION_CACHE_KEY, data, APP_VERSION_TTL_MS);
      setRemoteInfo(data);

      const serverNewer =
        typeof data.buildCode === 'number' && data.buildCode > APP_BUILD_CODE;
      setPhase(serverNewer || hasWaitingSw ? 'update_ready' : 'up_to_date');
    } catch {
      setPhase('error');
    }
  }, [strings.appName]);

  const checkApkOnly = useCallback(async () => {
    setCheckingApk(true);
    try {
      invalidateCache(APP_VERSION_CACHE_KEY);
      const res = await fetch('/api/app-version', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as AppVersionResponse;
        setCached(APP_VERSION_CACHE_KEY, data, APP_VERSION_TTL_MS);
        setRemoteInfo(data);
      }
    } catch {
      // Keep previous state on transient failure
    } finally {
      setCheckingApk(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void runUpdateCheck(false);
  }, [isOpen, runUpdateCheck]);

  const applyAppUpdate = async () => {
    setApplying(true);
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => !k.includes('history') && !k.includes('catalog'))
            .map((k) => caches.delete(k))
        );
      }
    } catch {
      // Proceed to reload even if cache cleanup is restricted
    } finally {
      window.location.reload();
    }
  };

  if (!isOpen) return null;

  const latestVersion = remoteInfo?.version ?? APP_VERSION;
  const highlights =
    remoteInfo?.highlights?.[lang] ?? APP_RELEASE_HIGHLIGHTS[lang];
  const apkAvailable = Boolean(remoteInfo?.apkAvailable && remoteInfo?.apkUrl);
  const apkSizeText = formatBytes(remoteInfo?.apkSizeBytes);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-modal-title"
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-pop w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white dm-modal p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2
              id="app-update-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              {u.modalTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {u.modalSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={u.close}
            className="min-h-[44px] min-w-[44px] -mt-2 -me-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Installed Version Summary */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 dm-block p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {u.installedVersionTitle}
            </p>
            <p className="text-base font-bold font-mono text-slate-900 dark:text-slate-50">
              v{APP_VERSION} (Build {APP_BUILD_CODE})
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-2.5 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>{runtimeLabel}</span>
          </span>
        </div>

        {/* Live Update Status */}
        <div className="rounded-xl border border-slate-200 dark:border-[#2a384f] p-4 space-y-3">
          {phase === 'checking' && (
            <div className="space-y-3 animate-pulse" aria-busy="true" aria-label={u.checkingStatus}>
              <div className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-44 rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="h-3 w-full max-w-xs rounded bg-slate-200/80 dark:bg-slate-800" />
                </div>
              </div>
              <div className="h-10 w-full rounded-xl bg-slate-200/70 dark:bg-slate-800" />
            </div>
          )}

          {phase === 'update_ready' && (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-teal-700 dark:text-teal-300">
                    {u.updateAvailableTitle(`v${latestVersion}`)}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {u.updateAvailableDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={applying}
                onClick={() => void applyAppUpdate()}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <RefreshCw className={`w-4 h-4 shrink-0 ${applying ? 'animate-spin' : ''}`} />
                <span>{u.applyUpdateBtn}</span>
              </button>
            </div>
          )}

          {phase === 'up_to_date' && (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {u.upToDateTitle(`v${latestVersion}`)}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {u.upToDateDesc}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void runUpdateCheck(true)}
                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>{u.recheckBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => void applyAppUpdate()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>{u.forceRefreshBtn}</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'error' && (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {u.checkFailedDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void runUpdateCheck(true)}
                className="min-h-[42px] w-full px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>{u.recheckBtn}</span>
              </button>
            </div>
          )}
        </div>

        {/* Dedicated Android APK Update Checker */}
        <div className="rounded-xl border border-teal-200 dark:border-teal-900/70 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {u.apkSectionTitle}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {u.apkSectionSubtitle}
              </p>
            </div>
            <button
              type="button"
              disabled={checkingApk}
              onClick={() => void checkApkOnly()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-[#131b29] text-teal-700 dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${checkingApk ? 'animate-spin' : ''}`} />
              <span>{u.apkCheckBtn}</span>
            </button>
          </div>

          {apkAvailable && remoteInfo?.apkUrl ? (
            <div className="space-y-2.5 pt-1">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                {u.apkAvailableTitle(`v${remoteInfo.apkVersion ?? latestVersion}`, apkSizeText)}
              </p>
              <a
                href={remoteInfo.apkUrl}
                download="Strength-and-fitness.apk"
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{u.apkDownloadBtn}</span>
              </a>
            </div>
          ) : (
            <div className="rounded-lg bg-white/80 dark:bg-[#101724] border border-slate-200/80 dark:border-[#243248] p-3 space-y-1">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {u.apkNotHostedTitle}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {u.apkNotHostedDesc}
              </p>
            </div>
          )}
        </div>

        {/* Release Notes */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {u.whatsNewTitle} ({swWaiting ? `v${latestVersion}` : `v${APP_VERSION}`})
          </h3>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc list-inside">
            {highlights.map((item) => (
              <li key={item} className="leading-relaxed">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

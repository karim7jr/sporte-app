import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import {
  DEFAULT_ANDROID_APK_URL,
  isStaleApkUrl,
  resolveEffectiveApkUrl,
} from '../domain/appVersion';
import { getStrings } from '../domain/i18n';
import { Language } from '../domain/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getCached, invalidateCache, setCached } from '../storage/smartCache';

const APK_STATUS_CACHE_KEY = 'apk_status_v2';
const APK_STATUS_TTL_MS = 5 * 60 * 1000;

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const t = getStrings(lang).pwa;

  const configuredApkUrl = resolveEffectiveApkUrl(
    import.meta.env.VITE_ANDROID_APK_URL,
    ''
  );
  const [apkUrl, setApkUrl] = useState(configuredApkUrl || DEFAULT_ANDROID_APK_URL);

  useEffect(() => {
    let cancelled = false;

    const resolveFromFirestore = async (force = false): Promise<boolean> => {
      try {
        const { fetchAppReleaseConfig } = await import(
          '../firebase/supportAndGiftsService'
        );
        const cfg = await fetchAppReleaseConfig(force);
        const validUrl = resolveEffectiveApkUrl(cfg?.apkUrl, '');
        if (!cancelled && validUrl) {
          setApkUrl(validUrl);
          return true;
        }
      } catch {
        // Non-critical if Firestore is offline or deferred
      }
      return false;
    };

    const resolveApk = async (force = false) => {
      if (configuredApkUrl) {
        if (!cancelled) setApkUrl(configuredApkUrl);
        return;
      }
      if (force) {
        invalidateCache(APK_STATUS_CACHE_KEY);
      } else {
        const cachedStatus = getCached<{ available?: boolean; url?: string | null }>(
          APK_STATUS_CACHE_KEY
        );
        if (
          cachedStatus?.available &&
          typeof cachedStatus.url === 'string' &&
          cachedStatus.url &&
          !isStaleApkUrl(cachedStatus.url)
        ) {
          if (!cancelled) setApkUrl(cachedStatus.url);
          return;
        }
        if (cachedStatus && isStaleApkUrl(cachedStatus.url)) {
          invalidateCache(APK_STATUS_CACHE_KEY);
        }
      }
      try {
        const res = await fetch('/api/apk-status');
        if (res.ok) {
          const data = (await res.json()) as { available?: boolean; url?: string | null };
          const validUrl = resolveEffectiveApkUrl(data.url, '');
          if (data.available && validUrl) {
            setCached(APK_STATUS_CACHE_KEY, { ...data, url: validUrl }, APK_STATUS_TTL_MS);
            if (!cancelled) setApkUrl(validUrl);
            return;
          }
        }
      } catch {
        // Fall through to default GitHub Releases URL
      }
      if (!cancelled) {
        setApkUrl(DEFAULT_ANDROID_APK_URL);
      }
    };

    void resolveApk(false);

    const idleTimer = window.setTimeout(() => {
      if (!cancelled) {
        void resolveFromFirestore(false);
      }
    }, 4500);

    const onUpdated = () => {
      void resolveFromFirestore(true).then((found) => {
        if (!found && !cancelled) {
          void resolveApk(true);
        }
      });
    };
    window.addEventListener('app-release-config-updated', onUpdated);
    return () => {
      cancelled = true;
      window.clearTimeout(idleTimer);
      window.removeEventListener('app-release-config-updated', onUpdated);
    };
  }, [configuredApkUrl]);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        aria-label={isIOS ? t.installIosBtn : t.installBtn}
        title={isIOS ? t.installIosBtn : t.installBtn}
        className="min-h-[44px] min-w-[44px] sm:px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
        <span className="hidden sm:inline">
          {isIOS ? t.installIosBtn : t.installBtn}
        </span>
      </button>

      {apkUrl && (
        <a
          href={apkUrl}
          download="Strength-and-fitness.apk"
          className="hidden sm:inline-flex min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-100 text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{t.downloadApkShort}</span>
        </a>
      )}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white dm-modal p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3
                id="pwa-install-guide-title"
                className="text-base font-bold text-slate-900 dark:text-slate-50"
              >
                {isIOS ? t.iosModalTitle : t.androidModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={t.close}
                className="min-h-[44px] min-w-[44px] -mt-2 -me-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li className="leading-relaxed">
                  {t.iosStep1Prefix}{' '}
                  <Share className="inline w-4 h-4 text-teal-600 dark:text-teal-400 mx-0.5" />{' '}
                  {t.iosStep1Suffix}
                </li>
                <li className="leading-relaxed">{t.iosStep2}</li>
              </ol>
            ) : (
              <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li className="leading-relaxed">{t.androidStep1}</li>
                <li className="leading-relaxed">{t.androidStep2}</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold whitespace-nowrap transition-colors"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

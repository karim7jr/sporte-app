import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { Language } from '../domain/types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = getStrings(lang).pwa;

  const apkUrl =
    (import.meta.env.VITE_ANDROID_APK_URL ?? '').trim() || '/downloads/Strength-and-fitness.apk';

  if (isInstalled) {
    return null;
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{t.installIosBtn}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white dm-modal p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-install-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  {t.iosModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t.close}
                  className="min-h-[44px] min-w-[44px] -mt-2 -me-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li className="leading-relaxed">
                  {t.iosStep1Prefix}{' '}
                  <Share className="inline w-4 h-4 text-teal-600 dark:text-teal-400 mx-0.5" />{' '}
                  {t.iosStep1Suffix}
                </li>
                <li className="leading-relaxed">{t.iosStep2}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold whitespace-nowrap transition-colors"
              >
                {t.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {isInstallable && (
        <button
          type="button"
          onClick={() => void install()}
          className="hidden sm:inline-flex min-h-[40px] px-3 py-1.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{t.installBtn}</span>
        </button>
      )}
      <a
        href={apkUrl}
        download="Strength-and-fitness.apk"
        className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="sm:hidden">APK</span>
        <span className="hidden sm:inline">{t.downloadApkShort}</span>
      </a>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Crown } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import {
  getMonetizationConfig,
  isProPlan,
  SPONSORED_PLACEMENTS,
} from '../domain/monetization';
import { Language, PlanTier } from '../domain/types';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface GoogleAdSenseBannerProps {
  lang: Language;
  planTier: PlanTier;
  placementIndex?: number;
  adSlotOverride?: string;
  onOpenProModal: () => void;
}

function ensureAdSenseScriptLoaded(clientId: string): void {
  if (typeof document === 'undefined' || !clientId) return;
  const existing = document.querySelector<HTMLScriptElement>(
    'script[data-qowafit-adsense]'
  );
  if (existing) return;

  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.dataset.qowafitAdsense = clientId;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    clientId
  )}`;
  document.head.appendChild(script);
}

export function GoogleAdSenseBanner({
  lang,
  planTier,
  placementIndex = 0,
  adSlotOverride,
  onOpenProModal,
}: GoogleAdSenseBannerProps) {
  const insRef = useRef<HTMLModElement | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [adLoadError, setAdLoadError] = useState(false);

  const t = getStrings(lang).monetization;
  const config = getMonetizationConfig();
  const adClient = config.adsenseClient.trim();
  const adSlot = (adSlotOverride ?? config.adsenseSlot).trim();
  const hasLiveAdSense = Boolean(adClient && adSlot);
  const isPro = isProPlan(planTier);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (isPro || !hasLiveAdSense || !isOnline) return;

    ensureAdSenseScriptLoaded(adClient);

    const insEl = insRef.current;
    if (!insEl) return;
    if (insEl.getAttribute('data-adsbygoogle-status')) return;

    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      setAdLoadError(false);
    } catch {
      setAdLoadError(true);
    }
  }, [isPro, hasLiveAdSense, isOnline, adClient, adSlot]);

  if (isPro) {
    return null;
  }

  const placement =
    SPONSORED_PLACEMENTS[placementIndex % SPONSORED_PLACEMENTS.length];
  const renderLiveUnit = hasLiveAdSense && isOnline && !adLoadError;

  return (
    <aside
      aria-label={t.sponsoredLabel}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
          <span>{t.sponsoredLabel}</span>
          <span aria-hidden="true">·</span>
          <span>
            {renderLiveUnit ? 'Google AdSense' : placement.sponsor[lang]}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenProModal}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Crown className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span>{t.removeAdsCta}</span>
        </button>
      </div>

      {renderLiveUnit ? (
        <div className="mt-3 w-full overflow-hidden rounded-xl bg-white/60 dark:bg-slate-950/40 min-h-[90px] flex items-center justify-center">
          <ins
            ref={insRef}
            key={`${adClient}-${adSlot}-${placementIndex}`}
            className="adsbygoogle block w-full"
            style={{ display: 'block', minHeight: '90px' }}
            data-ad-client={adClient}
            data-ad-slot={adSlot}
            data-ad-format="auto"
            data-full-width-responsive="true"
          />
        </div>
      ) : (
        <div className="mt-2.5">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {placement.headline[lang]}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {placement.description[lang]}
          </p>
        </div>
      )}
    </aside>
  );
}

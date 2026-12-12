import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calculator,
  Check,
  ChefHat,
  Copy,
  Crown,
  Download,
  Dumbbell,
  Flame,
  Gift,
  Globe,
  Headphones,
  Home,
  Moon,
  RefreshCw,
  Share,
  Share2,
  Smartphone,
  Sparkles,
  Sun,
  Timer,
  Users,
  Watch,
  WifiOff,
  X,
} from 'lucide-react';
import {
  DEFAULT_ANDROID_APK_URL,
  isStaleApkUrl,
  resolveEffectiveApkUrl,
} from '../domain/appVersion';
import { getWebsiteStrings } from '../domain/i18nWebsite';
import type { PaidPlanTier } from '../domain/monetization';
import { Language, ThemeMode } from '../domain/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getCached, invalidateCache, setCached } from '../storage/smartCache';

const APK_STATUS_CACHE_KEY = 'apk_status_v2';
const APK_STATUS_TTL_MS = 5 * 60 * 1000;

interface DownloadWebsitePageProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onOpenWebApp: () => void;
  onOpenUpdates?: () => void;
  onOpenProPlan?: (plan: PaidPlanTier) => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenDeleteAccount?: () => void;
  onOpenSupport?: () => void;
}

export function DownloadWebsitePage({
  lang,
  theme,
  onToggleLanguage,
  onToggleTheme,
  onOpenWebApp,
  onOpenUpdates,
  onOpenProPlan,
  onOpenPrivacyPolicy,
  onOpenDeleteAccount,
  onOpenSupport,
}: DownloadWebsitePageProps) {
  const t = getWebsiteStrings(lang);
  const w = t.website;
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [coverFailed, setCoverFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const configuredApkUrl = resolveEffectiveApkUrl(
    import.meta.env.VITE_ANDROID_APK_URL,
    ''
  );
  const [apkUrl, setApkUrl] = useState(configuredApkUrl || DEFAULT_ANDROID_APK_URL);

  useEffect(() => {
    let cancelled = false;

    const resolveFromFirestore = async (forceRefresh = false): Promise<boolean> => {
      try {
        const { fetchAppReleaseConfig } = await import(
          '../firebase/supportAndGiftsService'
        );
        const releaseCfg = await fetchAppReleaseConfig(forceRefresh);
        const validUrl = resolveEffectiveApkUrl(releaseCfg?.apkUrl, '');
        if (!cancelled && validUrl) {
          setApkUrl(validUrl);
          return true;
        }
      } catch {
        // Ignore deferred Firestore errors on static portal
      }
      return false;
    };

    const loadApkUrl = async (forceRefresh = false) => {
      if (configuredApkUrl) {
        if (!cancelled) setApkUrl(configuredApkUrl);
        return;
      }

      if (forceRefresh) {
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
        const data = res.ok
          ? ((await res.json()) as { available?: boolean; url?: string | null } | null)
          : null;
        const validUrl = resolveEffectiveApkUrl(data?.url, '');
        if (!cancelled && data?.available && validUrl) {
          setCached(APK_STATUS_CACHE_KEY, { ...data, url: validUrl }, APK_STATUS_TTL_MS);
          setApkUrl(validUrl);
          return;
        }
      } catch {
        // Fallback to default GitHub Releases APK URL below
      }

      if (!cancelled) {
        setApkUrl(DEFAULT_ANDROID_APK_URL);
      }
    };

    void loadApkUrl(false);

    const onReleaseUpdated = () => {
      void resolveFromFirestore(true).then((found) => {
        if (!found && !cancelled) {
          void loadApkUrl(true);
        }
      });
    };
    window.addEventListener('app-release-config-updated', onReleaseUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('app-release-config-updated', onReleaseUpdated);
    };
  }, [configuredApkUrl]);

  const featureIcons: Record<string, typeof Dumbbell> = {
    gift_codes: Gift,
    support: Headphones,
    weight_loss: Flame,
    rehab: Activity,
    home: Home,
    recipes: ChefHat,
    running: Watch,
    assistant: Sparkles,
    plans: Crown,
    updates: RefreshCw,
    engine: Dumbbell,
    catalog: BookOpen,
    timer: Timer,
    nutrition: Calculator,
    recovery: Activity,
    analytics: BarChart3,
    coach: Users,
    offline: WifiOff,
  };

  const getWebsiteShareUrl = () => {
    if (typeof window === 'undefined') return '/download';
    return `${window.location.origin}/download`;
  };

  const handleInstallLatest = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isInstalled) {
      onOpenWebApp();
      return;
    }
    setShowInstallGuide(true);
  };

  const handleCopyOrShare = async () => {
    const shareUrl = getWebsiteShareUrl();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t.appName,
          text: w.heroSubtitle,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard if share dialog was cancelled or blocked
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Ignore clipboard permission denials in restricted frames
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dm-canvas text-slate-900 dark:text-slate-100">
      {/* Website Top Navigation */}
      <header className="sticky top-0 z-30 h-16 border-b border-slate-200 bg-white/90 dm-nav backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <picture aria-hidden="true" className="shrink-0">
              <source
                srcSet="/app-logo-xs.webp 64w, /app-logo-thumb.webp 128w"
                sizes="36px"
                type="image/webp"
              />
              <img
                src="/app-logo-xs.webp"
                alt=""
                aria-hidden="true"
                width={36}
                height={36}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-[#2a384f]"
              />
            </picture>
            <span className="text-[13px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {w.brandLine}
            </span>
          </div>

          <nav
            aria-label="Website sections"
            className="hidden md:flex items-center gap-4 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#whats-new"
              className="min-h-[44px] px-2 inline-flex items-center hover:text-teal-700 dark:hover:text-teal-300 transition-colors whitespace-nowrap"
            >
              {w.navWhatsNew}
            </a>
            <a
              href="#plans"
              className="min-h-[44px] px-2 inline-flex items-center hover:text-teal-700 dark:hover:text-teal-300 transition-colors whitespace-nowrap"
            >
              {w.navPlans}
            </a>
            <a
              href="#features"
              className="min-h-[44px] px-2 inline-flex items-center hover:text-teal-700 dark:hover:text-teal-300 transition-colors whitespace-nowrap"
            >
              {w.navFeatures}
            </a>
            <a
              href="#install"
              className="min-h-[44px] px-2 inline-flex items-center hover:text-teal-700 dark:hover:text-teal-300 transition-colors whitespace-nowrap"
            >
              {w.navInstall}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWebApp}
              className="hidden sm:inline-flex min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-100 hover:bg-slate-100 text-xs font-semibold items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <span>{t.nav.openApp}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}
              className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>{t.nav.switchLang}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12 sm:space-y-16">
        {/* Hero Portal */}
        <section
          aria-labelledby="website-hero-title"
          className="relative overflow-hidden min-h-[260px] sm:min-h-[300px] rounded-3xl border border-slate-800 dark:border-[#26354d] bg-slate-950 text-white shadow-xl"
        >
          {!coverFailed ? (
            <picture aria-hidden="true">
              <source
                media="(max-width: 640px)"
                srcSet="/hero-cover-sm.webp"
                type="image/webp"
              />
              <source
                media="(min-width: 641px)"
                srcSet="/hero-cover.webp"
                type="image/webp"
              />
              <img
                src="/hero-cover.webp"
                alt=""
                aria-hidden="true"
                width={1280}
                height={714}
                loading="eager"
                fetchPriority="high"
                decoding="sync"
                referrerPolicy="no-referrer"
                onError={() => setCoverFailed(true)}
                className="absolute inset-0 h-full w-full object-cover object-center opacity-80"
              />
            </picture>
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-slate-950 via-teal-950/75 to-slate-900"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-slate-950/45"
          />

          <div className="relative z-10 p-6 sm:p-10 lg:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="flex flex-col sm:flex-row items-start gap-5 max-w-3xl">
              <picture aria-hidden="true" className="shrink-0">
                <source
                  srcSet="/app-logo-thumb.webp 128w, /app-logo.webp 192w"
                  sizes="96px"
                  type="image/webp"
                />
                <img
                  src="/app-logo-thumb.webp"
                  alt=""
                  aria-hidden="true"
                  width={96}
                  height={96}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-white/15 object-cover shrink-0 shadow-2xl"
                />
              </picture>
              <div className="space-y-3 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-teal-300 tracking-wide">
                  {w.metaLine}
                </p>
                <h1
                  id="website-hero-title"
                  className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
                >
                  {w.heroTitle}
                </h1>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
                  {w.heroSubtitle}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleInstallLatest()}
                    className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2.5 sm:whitespace-nowrap text-center shadow-lg transition-colors"
                  >
                    <Smartphone className="w-5 h-5 shrink-0" />
                    <span>{w.installLatestCta}</span>
                  </button>

                  {apkUrl && (
                    <a
                      href={apkUrl}
                      download="Strength-and-fitness.apk"
                      className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap text-center backdrop-blur-sm transition-colors"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>{w.downloadApkCta}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={onOpenWebApp}
                    className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-white/15 text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap text-center transition-colors"
                  >
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                    <span>{w.openWebAppCta}</span>
                  </button>

                  {onOpenUpdates && (
                    <button
                      type="button"
                      onClick={onOpenUpdates}
                      className="w-full sm:w-auto min-h-[48px] px-4 py-3 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-white/15 text-teal-300 text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap text-center transition-colors"
                    >
                      <RefreshCw className="w-4 h-4 shrink-0" />
                      <span>{w.checkUpdatesCta}</span>
                    </button>
                  )}

                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={onOpenSupport}
                      className="w-full sm:w-auto min-h-[48px] px-4 py-3 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-white/15 text-sky-300 text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap text-center transition-colors"
                    >
                      <Headphones className="w-4 h-4 shrink-0" />
                      <span>{w.supportLink}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyOrShare()}
                    className="w-full sm:w-auto min-h-[48px] px-4 py-3 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-white/15 text-slate-100 text-sm font-medium inline-flex items-center justify-center gap-2 sm:whitespace-nowrap text-center transition-colors"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-teal-400 shrink-0" />
                    ) : typeof navigator !== 'undefined' &&
                      typeof navigator.share === 'function' ? (
                      <Share2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <Copy className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {copied
                        ? w.copiedLink
                        : typeof navigator !== 'undefined' &&
                          typeof navigator.share === 'function'
                        ? w.shareBtn
                        : w.copyLinkBtn}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* What's New in v2.1.0 Release Section */}
        <section
          id="whats-new"
          className="cv-auto rounded-3xl border border-teal-200 dark:border-teal-900/70 bg-teal-50/50 dark:bg-teal-950/20 p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                {w.versionBadge}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
                {w.whatsNewTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {w.whatsNewSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenWebApp}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap transition-colors"
            >
              <span>{w.openWebAppCta}</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {w.whatsNewItems.map((item) => {
              const Icon = featureIcons[item.id] ?? Sparkles;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white dm-card p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-100 dark:border-teal-900/60 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-300">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Plans & 1-Month Free Trial Section */}
        <section id="plans" className="cv-auto space-y-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {w.plansTitle}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {w.plansSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {w.plansCards.map((plan) => {
              const isHighlighted = plan.id === 'coach' || plan.id === 'athlete';
              return (
                <article
                  key={plan.id}
                  className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 ${
                    plan.id === 'coach'
                      ? 'border-teal-400 dark:border-teal-600/80 bg-teal-50/45 dark:bg-[#0f2228]'
                      : isHighlighted
                      ? 'border-teal-200 dark:border-teal-800/70 bg-white dm-card'
                      : 'border-slate-200 bg-white dm-card'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider ${
                          isHighlighted
                            ? 'text-teal-700 dark:text-teal-300'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {plan.badge}
                      </span>
                      {plan.id !== 'free' && (
                        <Crown className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                      )}
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                        {plan.title}
                      </h3>
                      <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                          {plan.price}
                        </span>
                        <span className="text-xs text-slate-600 dark:text-slate-300">
                          {plan.cadence}
                        </span>
                      </div>
                      {plan.trial && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {plan.trial}
                        </p>
                      )}
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {plan.desc}
                    </p>

                    <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      {plan.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (plan.id === 'free' || !onOpenProPlan) {
                        onOpenWebApp();
                      } else if (plan.id === 'coach') {
                        onOpenProPlan('coach_monthly');
                      } else {
                        onOpenProPlan('pro_annual');
                      }
                    }}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                      isHighlighted
                        ? 'bg-teal-700 hover:bg-teal-800 text-white'
                        : 'border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-100 hover:bg-slate-50'
                    }`}
                  >
                    <span>{plan.cta}</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* Core Features Grid */}
        <section id="features" className="cv-auto space-y-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {w.featuresTitle}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {w.featuresSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {w.features.map((feat) => {
              const Icon = featureIcons[feat.id] ?? Dumbbell;
              return (
                <article
                  key={feat.id}
                  className="rounded-2xl border border-slate-200 bg-white dm-card p-6 space-y-3"
                >
                  <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-100 dark:border-teal-900/60 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {feat.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Simple Consumer Install Guide */}
        <section
          id="install"
          className="cv-auto rounded-3xl border border-slate-200 bg-white dm-card p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
                {w.installTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {w.installSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 max-w-full">
              <button
                type="button"
                onClick={() => void handleInstallLatest()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap transition-colors"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>{w.installLatestCta}</span>
              </button>
              {apkUrl && (
                <a
                  href={apkUrl}
                  download="Strength-and-fitness.apk"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-[#334663] bg-slate-100 dark:bg-[#182234] hover:bg-slate-200 dark:hover:bg-[#1f2c42] text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{w.downloadApkCta}</span>
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {w.installSteps.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-slate-50 dm-block p-5 space-y-2.5"
              >
                <div className="w-8 h-8 rounded-lg bg-teal-700 text-white text-sm font-bold flex items-center justify-center tabular-nums">
                  {item.step}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="cv-auto-sm border-t border-slate-200 dark:border-[#1d2738] bg-white/70 dm-card-muted">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
            <p>{w.footerCopyright}</p>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                if (onOpenPrivacyPolicy) {
                  e.preventDefault();
                  onOpenPrivacyPolicy();
                }
              }}
              className="min-h-[44px] px-2 inline-flex items-center font-semibold text-teal-700 dark:text-teal-300 hover:underline"
            >
              {w.privacyPolicyLink}
            </a>
            <a
              href="/delete-account"
              onClick={(e) => {
                if (onOpenDeleteAccount) {
                  e.preventDefault();
                  onOpenDeleteAccount();
                }
              }}
              className="min-h-[44px] px-2 inline-flex items-center font-semibold text-slate-600 dark:text-slate-300 hover:underline"
            >
              {w.deleteAccountLink}
            </a>
            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="min-h-[44px] px-2 inline-flex items-center font-semibold text-teal-700 dark:text-teal-300 hover:underline"
              >
                {w.supportLink}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenWebApp}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-200 font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <span>{w.footerBackToApp}</span>
            <ArrowUpRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </footer>

      {/* Direct Install Guide Modal (for browsers without automatic prompt) */}
      {showInstallGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="website-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowInstallGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white dm-modal p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3
                id="website-install-guide-title"
                className="text-base font-bold text-slate-900 dark:text-slate-50"
              >
                {isIOS ? t.pwa.iosModalTitle : t.pwa.androidModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                aria-label={t.pwa.close}
                className="min-h-[44px] min-w-[44px] -mt-2 -me-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li className="leading-relaxed">
                  {t.pwa.iosStep1Prefix}{' '}
                  <Share className="inline w-4 h-4 text-teal-600 dark:text-teal-400 mx-0.5" />{' '}
                  {t.pwa.iosStep1Suffix}
                </li>
                <li className="leading-relaxed">{t.pwa.iosStep2}</li>
              </ol>
            ) : (
              <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li className="leading-relaxed">{t.pwa.androidStep1}</li>
                <li className="leading-relaxed">{t.pwa.androidStep2}</li>
              </ol>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowInstallGuide(false);
                  onOpenWebApp();
                }}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold whitespace-nowrap transition-colors"
              >
                {w.openWebAppCta}
              </button>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-200 text-sm font-semibold whitespace-nowrap transition-colors"
              >
                {t.pwa.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

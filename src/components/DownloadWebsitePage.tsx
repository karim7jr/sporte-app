import { Suspense, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Box,
  Calculator,
  Check,
  ChefHat,
  ChevronRight,
  Copy,
  Crown,
  Download,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Gift,
  Globe,
  Headphones,
  Home,
  Maximize2,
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
import { Gender, Language, ThemeMode } from '../domain/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getCached, invalidateCache, setCached } from '../storage/smartCache';

import { lazyWithRetry } from '../utils/lazyWithRetry';

const APK_STATUS_CACHE_KEY = 'apk_status_v3';
const APK_STATUS_TTL_MS = 5 * 60 * 1000;

const LazyPhotorealStretchCanvas = lazyWithRetry(() =>
  import('./three/PhotorealStretchCanvas').then((m) => ({
    default: m.PhotorealStretchCanvas,
  }))
);

export type WebsiteAppSectionTarget =
  | 'today'
  | 'profile'
  | 'gym'
  | 'catalog'
  | 'recipes'
  | 'weight_loss'
  | 'home'
  | 'rehab'
  | 'running'
  | 'assistant';

interface DownloadWebsitePageProps {
  lang: Language;
  theme: ThemeMode;
  defaultGender?: Gender;
  isModalOpen?: boolean;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onOpenWebApp: () => void;
  onNavigateAppSection?: (section: WebsiteAppSectionTarget) => void;
  onOpenUpdates?: () => void;
  onOpenProPlan?: (plan: PaidPlanTier) => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenDeleteAccount?: () => void;
  onOpenSupport?: () => void;
  onPreview3DExercise?: () => void;
}

export function DownloadWebsitePage({
  lang,
  theme,
  defaultGender = Gender.MALE,
  isModalOpen = false,
  onToggleLanguage,
  onToggleTheme,
  onOpenWebApp,
  onNavigateAppSection,
  onOpenUpdates,
  onOpenProPlan,
  onOpenPrivacyPolicy,
  onOpenDeleteAccount,
  onOpenSupport,
  onPreview3DExercise,
}: DownloadWebsitePageProps) {
  const t = getWebsiteStrings(lang);
  const w = t.website;
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [coverFailed, setCoverFailed] = useState(false);
  const [showcaseFailed, setShowcaseFailed] = useState(false);
  const [liveStudioActive, setLiveStudioActive] = useState(false);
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
        const res = await fetch(`/api/apk-status?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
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

    void loadApkUrl(true);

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

  const iconPaletteMap: Record<string, string> = {
    gift_codes:
      'bg-amber-50 dark:bg-amber-950/60 border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400',
    support:
      'bg-sky-50 dark:bg-sky-950/60 border-sky-200/70 dark:border-sky-800/60 text-sky-600 dark:text-sky-400',
    weight_loss:
      'bg-amber-50 dark:bg-amber-950/60 border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400',
    rehab:
      'bg-rose-50 dark:bg-rose-950/60 border-rose-200/70 dark:border-rose-800/60 text-rose-600 dark:text-rose-400',
    home:
      'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-200/70 dark:border-cyan-800/60 text-cyan-600 dark:text-cyan-400',
    recipes:
      'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/70 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400',
    running:
      'bg-sky-50 dark:bg-sky-950/60 border-sky-200/70 dark:border-sky-800/60 text-sky-600 dark:text-sky-400',
    assistant:
      'bg-violet-50 dark:bg-violet-950/60 border-violet-200/70 dark:border-violet-800/60 text-violet-600 dark:text-violet-400',
    plans:
      'bg-amber-50 dark:bg-amber-950/60 border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400',
    updates:
      'bg-teal-50 dark:bg-teal-950/60 border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400',
    engine:
      'bg-teal-50 dark:bg-teal-950/60 border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400',
    catalog:
      'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400',
    timer:
      'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-200/70 dark:border-cyan-800/60 text-cyan-600 dark:text-cyan-400',
    nutrition:
      'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/70 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400',
    recovery:
      'bg-rose-50 dark:bg-rose-950/60 border-rose-200/70 dark:border-rose-800/60 text-rose-600 dark:text-rose-400',
    analytics:
      'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400',
    coach:
      'bg-violet-50 dark:bg-violet-950/60 border-violet-200/70 dark:border-violet-800/60 text-violet-600 dark:text-violet-400',
    offline:
      'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
  };

  const openSectionInApp = (section: WebsiteAppSectionTarget) => {
    if (onNavigateAppSection) {
      onNavigateAppSection(section);
    } else {
      onOpenWebApp();
    }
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
      <header className="sticky top-0 z-30 h-16 border-b dm-nav">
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
                className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl object-cover shrink-0 border border-white/70 dark:border-white/15 shadow-sm"
              />
            </picture>
            <span className="text-[13px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {w.brandLine}
            </span>
          </div>

          <nav
            aria-label="Website sections"
            className="hidden md:flex items-center gap-1 rounded-2xl p-1 border dm-well text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            <a
              href="#sections"
              className="min-h-[36px] px-3 rounded-xl inline-flex items-center hover:text-teal-800 dark:hover:text-teal-200 hover:bg-white/45 dark:hover:bg-white/8 transition-colors whitespace-nowrap"
            >
              {w.navSections}
            </a>
            <a
              href="#whats-new"
              className="min-h-[36px] px-3 rounded-xl inline-flex items-center hover:text-teal-800 dark:hover:text-teal-200 hover:bg-white/45 dark:hover:bg-white/8 transition-colors whitespace-nowrap"
            >
              {w.navWhatsNew}
            </a>
            <a
              href="#plans"
              className="min-h-[36px] px-3 rounded-xl inline-flex items-center hover:text-teal-800 dark:hover:text-teal-200 hover:bg-white/45 dark:hover:bg-white/8 transition-colors whitespace-nowrap"
            >
              {w.navPlans}
            </a>
            <a
              href="#features"
              className="min-h-[36px] px-3 rounded-xl inline-flex items-center hover:text-teal-800 dark:hover:text-teal-200 hover:bg-white/45 dark:hover:bg-white/8 transition-colors whitespace-nowrap"
            >
              {w.navFeatures}
            </a>
            <a
              href="#install"
              className="min-h-[36px] px-3 rounded-xl inline-flex items-center hover:text-teal-800 dark:hover:text-teal-200 hover:bg-white/45 dark:hover:bg-white/8 transition-colors whitespace-nowrap"
            >
              {w.navInstall}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWebApp}
              className="pressable hidden sm:inline-flex min-h-[44px] px-3.5 py-2 rounded-xl border dm-btn-secondary text-slate-800 dark:text-slate-100 text-xs font-semibold items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <span>{t.nav.openApp}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}
              className="pressable min-h-[44px] min-w-[44px] rounded-xl border dm-btn-secondary text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors"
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
              className="pressable min-h-[44px] px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-900 dark:bg-white/92 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shadow-sm"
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
          className="relative overflow-hidden rounded-[2rem] border lg-hero-frame bg-slate-950 text-white"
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
                className="absolute inset-0 h-full w-full object-cover object-center opacity-35"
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
            className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/88 to-slate-950/65"
          />

          <div className="relative z-10 p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3.5">
                  <picture aria-hidden="true" className="shrink-0">
                    <source
                      srcSet="/app-logo-xs.webp 64w, /app-logo-thumb.webp 128w"
                      sizes="56px"
                      type="image/webp"
                    />
                    <img
                      src="/app-logo-thumb.webp"
                      alt=""
                      aria-hidden="true"
                      width={56}
                      height={56}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border border-white/15 object-cover shrink-0 shadow-lg"
                    />
                  </picture>
                  <p className="text-xs sm:text-sm font-medium text-teal-300">
                    {w.metaLine}
                  </p>
                </div>

                <h1
                  id="website-hero-title"
                  className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]"
                >
                  {w.heroTitle}
                </h1>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
                  {w.heroSubtitle}
                </p>
              </div>

              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleInstallLatest()}
                    className="pressable lg-primary-glow w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2.5 whitespace-nowrap transition-colors"
                  >
                    <Smartphone className="w-5 h-5 shrink-0" />
                    <span>{w.installLatestCta}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenWebApp}
                    className="pressable lg-glass-chip w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-xl border text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                  >
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                    <span>{w.openWebAppCta}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs sm:text-sm text-slate-300">
                  {apkUrl && (
                    <a
                      href={apkUrl}
                      download="Strength-and-fitness.apk"
                      className="min-h-[40px] inline-flex items-center gap-1.5 font-medium text-teal-300 hover:text-teal-200 hover:underline whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>{w.downloadApkCta}</span>
                    </a>
                  )}

                  {onOpenUpdates && (
                    <button
                      type="button"
                      onClick={onOpenUpdates}
                      className="min-h-[40px] inline-flex items-center gap-1.5 font-medium text-slate-200 hover:text-white hover:underline whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>{w.checkUpdatesCta}</span>
                    </button>
                  )}

                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={onOpenSupport}
                      className="min-h-[40px] inline-flex items-center gap-1.5 font-medium text-slate-200 hover:text-white hover:underline whitespace-nowrap"
                    >
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span>{w.supportLink}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyOrShare()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 font-medium text-slate-300 hover:text-white hover:underline whitespace-nowrap"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    ) : typeof navigator !== 'undefined' &&
                      typeof navigator.share === 'function' ? (
                      <Share2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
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

            <div className="lg:col-span-5 flex flex-col">
              <div className="relative flex-1 min-h-[280px] sm:min-h-[320px] rounded-2xl overflow-hidden border border-neutral-800 bg-[#0D0D0D] shadow-2xl flex flex-col">
                {liveStudioActive && !isModalOpen ? (
                  <>
                    <div className="relative flex-1 min-h-[260px]">
                      <Suspense
                        fallback={
                          <div className="w-full h-full min-h-[260px] bg-[#0D0D0D] flex items-center justify-center">
                            <Box className="w-8 h-8 text-teal-400" />
                          </div>
                        }
                      >
                        <LazyPhotorealStretchCanvas
                          lang={lang}
                          defaultGender={defaultGender}
                          initialPose="fold"
                          compact
                        />
                      </Suspense>
                    </div>
                    <div className="px-3 py-2 bg-[#0D0D0D] border-t border-neutral-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setLiveStudioActive(false)}
                        className="min-h-[38px] px-3 rounded-lg bg-[#17181c] hover:bg-[#22242a] border border-neutral-800 text-neutral-200 text-xs font-semibold transition-colors"
                      >
                        {w.heroShowcasePosterCta}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onPreview3DExercise) {
                            onPreview3DExercise();
                          } else {
                            openSectionInApp('catalog');
                          }
                        }}
                        className="min-h-[38px] px-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{w.heroShowcaseExpandCta}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {!showcaseFailed ? (
                      <img
                        src="/seated-forward-fold-3d.jpg"
                        alt={w.heroShowcaseAlt}
                        width={1200}
                        height={900}
                        loading="eager"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setShowcaseFailed(true)}
                        className="absolute inset-0 w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-br from-neutral-950 via-teal-950/60 to-neutral-900 flex items-center justify-center p-6">
                        <Box className="w-12 h-12 text-teal-400" />
                      </div>
                    )}

                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#0D0D0D] via-[#0D0D0D]/30 to-transparent"
                    />

                    <div className="relative z-10 flex-1 flex flex-col justify-end p-4 sm:p-5 gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-teal-300">
                          {w.heroShowcaseKicker}
                        </p>
                        <p className="text-sm sm:text-base font-bold text-white truncate">
                          {w.heroShowcaseTitle}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLiveStudioActive(true)}
                          className="pressable lg-primary-glow min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Box className="w-4 h-4 shrink-0" />
                          <span>{w.heroShowcaseLiveCta}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onPreview3DExercise) {
                              onPreview3DExercise();
                            } else {
                              openSectionInApp('catalog');
                            }
                          }}
                          className="pressable lg-glass-chip min-h-[44px] px-3.5 py-2 rounded-xl border text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Maximize2 className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                          <span>{w.heroShowcaseExpandCta}</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 1. Interactive Daily Vital Indicators Summary */}
        <section id="vitals" aria-labelledby="website-vitals-title" className="space-y-5">
          <div className="space-y-1.5 max-w-2xl">
            <h2
              id="website-vitals-title"
              className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]"
            >
              {w.vitalsTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {w.vitalsSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {w.vitalsCards.map((card) => {
              const vitalMeta =
                card.id === 'calories'
                  ? {
                      icon: Flame,
                      iconWell:
                        'bg-amber-50 dark:bg-amber-950/60 border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400',
                      ringClass: 'text-amber-500 dark:text-amber-400',
                      accentText: 'text-amber-700 dark:text-amber-300',
                      hoverBorder: 'hover:border-amber-400 dark:hover:border-amber-500',
                      target: 'profile' as WebsiteAppSectionTarget,
                    }
                  : card.id === 'water'
                  ? {
                      icon: Droplets,
                      iconWell:
                        'bg-sky-50 dark:bg-sky-950/60 border-sky-200/70 dark:border-sky-800/60 text-sky-600 dark:text-sky-400',
                      ringClass: 'text-sky-500 dark:text-sky-400',
                      accentText: 'text-sky-700 dark:text-sky-300',
                      hoverBorder: 'hover:border-sky-400 dark:hover:border-sky-500',
                      target: 'today' as WebsiteAppSectionTarget,
                    }
                  : card.id === 'workouts'
                  ? {
                      icon: Dumbbell,
                      iconWell:
                        'bg-teal-50 dark:bg-teal-950/60 border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400',
                      ringClass: 'text-teal-600 dark:text-teal-400',
                      accentText: 'text-teal-700 dark:text-teal-300',
                      hoverBorder: 'hover:border-teal-400 dark:hover:border-teal-500',
                      target: 'gym' as WebsiteAppSectionTarget,
                    }
                  : {
                      icon: Footprints,
                      iconWell:
                        'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400',
                      ringClass: 'text-indigo-600 dark:text-indigo-400',
                      accentText: 'text-indigo-700 dark:text-indigo-300',
                      hoverBorder: 'hover:border-indigo-400 dark:hover:border-indigo-500',
                      target: 'today' as WebsiteAppSectionTarget,
                    };
              const Icon = vitalMeta.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => openSectionInApp(vitalMeta.target)}
                  className={`card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card p-5 flex flex-col justify-between gap-4 transition-colors ${vitalMeta.hoverBorder}`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${vitalMeta.iconWell}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {card.title}
                        </span>
                      </div>
                      <WebsiteVitalRing
                        percent={card.progress}
                        strokeClass={vitalMeta.ringClass}
                      />
                    </div>

                    <div>
                      <p className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                        <span className="font-mono tabular-nums" dir="ltr">
                          {card.value}
                        </span>{' '}
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {card.unit}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {card.meta}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${vitalMeta.accentText}`}>
                      {card.actionLabel}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Organized Visual Grid for Main App Sections */}
        <section id="sections" aria-labelledby="website-sections-title" className="cv-auto space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <h2
                id="website-sections-title"
                className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]"
              >
                {w.sectionsTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {w.sectionsSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenWebApp}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap transition-colors shrink-0"
            >
              <span>{w.openWebAppCta}</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {w.sectionsCards.map((sec) => {
              const Icon =
                sec.id === 'gym'
                  ? Dumbbell
                  : sec.id === 'catalog'
                  ? BookOpen
                  : sec.id === 'recipes'
                  ? ChefHat
                  : sec.id === 'weight_loss'
                  ? Flame
                  : sec.id === 'home'
                  ? Home
                  : sec.id === 'rehab'
                  ? Activity
                  : sec.id === 'running'
                  ? Watch
                  : Sparkles;

              const palette =
                sec.id === 'gym'
                  ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400'
                  : sec.id === 'catalog'
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400'
                  : sec.id === 'recipes'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/70 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400'
                  : sec.id === 'weight_loss'
                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400'
                  : sec.id === 'home'
                  ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-200/70 dark:border-cyan-800/60 text-cyan-600 dark:text-cyan-400'
                  : sec.id === 'rehab'
                  ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200/70 dark:border-rose-800/60 text-rose-600 dark:text-rose-400'
                  : sec.id === 'running'
                  ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-200/70 dark:border-sky-800/60 text-sky-600 dark:text-sky-400'
                  : 'bg-violet-50 dark:bg-violet-950/60 border-violet-200/70 dark:border-violet-800/60 text-violet-600 dark:text-violet-400';

              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => openSectionInApp(sec.id)}
                  className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-teal-400 dark:hover:border-teal-500 p-5 flex flex-col justify-between gap-3.5 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${palette}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0 mt-1" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {sec.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {sec.desc}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      {sec.meta}
                    </span>
                    <span className="font-semibold text-teal-700 dark:text-teal-300 shrink-0">
                      {sec.cta}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* What's New in v2.2.0 Release Section */}
        <section
          id="whats-new"
          className="cv-auto rounded-3xl border border-teal-200 dark:border-teal-900/70 bg-teal-50/50 dark:bg-teal-950/20 p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                {w.versionBadge}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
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
              const palette =
                iconPaletteMap[item.id] ??
                'bg-teal-50 dark:bg-teal-950/60 border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400';
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white dm-card p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center ${palette}`}
                    >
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
                  className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 dm-card ${
                    plan.id === 'coach'
                      ? 'lg-featured-card'
                      : ''
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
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
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              {w.featuresTitle}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {w.featuresSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {w.features.map((feat) => {
              const Icon = featureIcons[feat.id] ?? Dumbbell;
              const palette =
                iconPaletteMap[feat.id] ??
                'bg-teal-50 dark:bg-teal-950/60 border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400';
              return (
                <article
                  key={feat.id}
                  className="rounded-2xl border border-slate-200 bg-white dm-card p-6 space-y-3"
                >
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center ${palette}`}
                  >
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

function WebsiteVitalRing({
  percent,
  strokeClass,
}: {
  percent: number;
  strokeClass: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative w-11 h-11 flex items-center justify-center shrink-0"
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-11 h-11 -rotate-90">
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="3.5"
          className="stroke-slate-100 dark:stroke-[#1d293c]"
        />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={`${strokeClass} stroke-current`}
        />
      </svg>
      <span className="absolute text-[10px] font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200">
        {clamped}%
      </span>
    </div>
  );
}

import { useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Calculator,
  Check,
  Copy,
  Download,
  Dumbbell,
  Globe,
  Moon,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Sun,
  Timer,
  Users,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { Language, ThemeMode } from '../domain/types';

interface DownloadWebsitePageProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onOpenWebApp: () => void;
}

export function DownloadWebsitePage({
  lang,
  theme,
  onToggleLanguage,
  onToggleTheme,
  onOpenWebApp,
}: DownloadWebsitePageProps) {
  const t = getStrings(lang);
  const w = t.website;
  const [coverFailed, setCoverFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const apkUrl =
    (import.meta.env.VITE_ANDROID_APK_URL ?? '').trim() || '/downloads/AzmFit.apk';

  const featureIcons: Record<string, typeof Dumbbell> = {
    engine: Dumbbell,
    catalog: BookOpen,
    timer: Timer,
    nutrition: Calculator,
    recovery: Activity,
    coach: Users,
  };

  const getWebsiteShareUrl = () => {
    if (typeof window === 'undefined') return '/download';
    return `${window.location.origin}/download`;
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
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Ignore clipboard permission denials in restricted frames
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dm-canvas text-slate-900 dark:text-slate-100">
      {/* Website Top Navigation */}
      <header className="sticky top-0 z-30 h-16 border-b border-slate-200 bg-white/90 dm-nav backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/app-logo.png"
              alt={t.appName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-[#2a384f]"
            />
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {w.brandLine}
            </span>
          </div>

          <nav
            aria-label="Website sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#features"
              className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap"
            >
              {w.navFeatures}
            </a>
            <a
              href="#install"
              className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap"
            >
              {w.navInstall}
            </a>
            <a
              href="#google-search"
              className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap"
            >
              {w.navGoogle}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWebApp}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-100 hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <span>{t.nav.openApp}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}
              className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors"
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
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t.nav.switchLang}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12 sm:space-y-16">
        {/* Hero Download Portal */}
        <section
          aria-labelledby="website-hero-title"
          className="relative overflow-hidden rounded-3xl border border-slate-800 dark:border-[#26354d] bg-slate-950 text-white shadow-xl"
        >
          {!coverFailed ? (
            <img
              src="/src/assets/images/app_cover_banner_1796124231921.jpg"
              alt={w.heroTitle}
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-center opacity-80"
            />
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
              <img
                src="/app-logo.png"
                alt={t.appName}
                referrerPolicy="no-referrer"
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-white/15 object-cover shrink-0 shadow-2xl"
              />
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
                  <a
                    href={apkUrl}
                    download="Strength-and-fitness.apk"
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2.5 whitespace-nowrap shadow-lg transition-colors"
                  >
                    <Download className="w-5 h-5 shrink-0" />
                    <span>{w.downloadApkCta}</span>
                  </a>

                  <button
                    type="button"
                    onClick={onOpenWebApp}
                    className="min-h-[48px] px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap backdrop-blur-sm transition-colors"
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>{w.openWebAppCta}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyOrShare()}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-white/15 text-slate-100 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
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

        {/* Core Features Grid */}
        <section id="features" className="space-y-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {w.featuresTitle}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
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
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {feat.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Android APK Install Guide */}
        <section
          id="install"
          className="rounded-3xl border border-slate-200 bg-white dm-card p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>com.azmfit.app · v1.0.0</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
                {w.installTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {w.installSubtitle}
              </p>
            </div>
            <a
              href={apkUrl}
              download="Strength-and-fitness.apk"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t.pwa.downloadApkBtn}</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {w.installSteps.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-slate-50 dm-block p-5 space-y-2.5"
              >
                <div className="w-8 h-8 rounded-lg bg-teal-600 text-white text-sm font-bold flex items-center justify-center tabular-nums">
                  {item.step}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Google Search & Domain Visibility Guide */}
        <section
          id="google-search"
          className="rounded-3xl border border-slate-200 bg-white dm-card p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-300">
              <Search className="w-4 h-4 shrink-0" />
              <span>SEO · Schema.org · Sitemap</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
              {w.googleTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {w.googleSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {w.googleSteps.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-slate-50 dm-block p-5 space-y-2"
              >
                <span className="text-xs font-bold text-teal-700 dark:text-teal-300 tabular-nums">
                  {item.step}
                </span>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-[#1d2738] bg-white/70 dm-card-muted">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          <p>{w.footerCopyright}</p>
          <button
            type="button"
            onClick={onOpenWebApp}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-200 font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <span>{w.footerBackToApp}</span>
            <ArrowUpRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </footer>
    </div>
  );
}

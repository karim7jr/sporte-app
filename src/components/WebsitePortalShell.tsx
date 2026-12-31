import { Suspense, useEffect, useState } from 'react';
import { ensureWebsiteLanguageStrings } from '../domain/i18nWebsite';
import type { PaidPlanTier } from '../domain/monetization';
import { Exercise, Gender, Language, ThemeMode } from '../domain/types';
import { DownloadWebsitePage, type WebsiteAppSectionTarget } from './DownloadWebsitePage';
import { importWithRetry, lazyWithRetry } from '../utils/lazyWithRetry';
import {
  attachAutoUpdateLifecycle,
  checkLiveServerUpdateAndSyncSW,
} from '../utils/swUpdateManager';

const LazyWebApp = lazyWithRetry(() => import('../App'));
const LazyCompliancePortal = lazyWithRetry(() =>
  import('./CompliancePortalShell').then((m) => ({
    default: m.CompliancePortalShell,
  }))
);
const LazySupportModal = lazyWithRetry(() =>
  import('./SupportModal').then((m) => ({ default: m.SupportModal }))
);
const LazyExerciseVideoModal = lazyWithRetry(() =>
  import('./ExerciseVideoModal').then((m) => ({
    default: m.ExerciseVideoModal,
  }))
);

const PRIMARY_STORAGE_KEY = 'strength_fitness_app_data_v1';
const LEGACY_STORAGE_KEY = 'qowafit_app_data_v1';
const UI_PREFS_KEY = 'strength_fitness_ui_prefs_v1';

function readInitialPrefs(): { lang: Language; theme: ThemeMode; gender: Gender } {
  try {
    const prefsRaw = localStorage.getItem(UI_PREFS_KEY);
    const raw =
      localStorage.getItem(PRIMARY_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_STORAGE_KEY);
    const parsedPrefs = prefsRaw
      ? (JSON.parse(prefsRaw) as { language?: unknown; theme?: unknown })
      : null;
    const parsedData = raw
      ? (JSON.parse(raw) as {
          language?: unknown;
          theme?: unknown;
          profile?: { gender?: unknown };
        })
      : null;
    if (parsedPrefs || parsedData) {
      return {
        lang: (parsedPrefs?.language ?? parsedData?.language) === 'en' ? 'en' : 'ar',
        theme: (parsedPrefs?.theme ?? parsedData?.theme) === 'dark' ? 'dark' : 'light',
        gender:
          parsedData?.profile?.gender === Gender.FEMALE ? Gender.FEMALE : Gender.MALE,
      };
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return { lang: 'ar', theme: 'light', gender: Gender.MALE };
}

function persistPref(patch: Partial<{ language: Language; theme: ThemeMode }>): void {
  try {
    const prefsRaw = localStorage.getItem(UI_PREFS_KEY);
    const parsedPrefs = prefsRaw ? (JSON.parse(prefsRaw) as Record<string, unknown>) : {};
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ ...parsedPrefs, ...patch }));
  } catch {
    // Ignore storage write errors
  }
}

type PortalView = 'website' | 'app' | 'privacy' | 'delete-account';

function detectPortalView(): PortalView {
  if (typeof window === 'undefined') return 'website';
  const p = window.location.pathname.replace(/\/+$/, '');
  if (p === '/privacy-policy' || p === '/privacy') return 'privacy';
  if (p === '/delete-account') return 'delete-account';
  if (
    p === '/download' ||
    p === '/website' ||
    new URLSearchParams(window.location.search).get('site') === '1'
  ) {
    return 'website';
  }
  return 'app';
}

export function WebsitePortalShell() {
  const [prefs, setPrefs] = useState(readInitialPrefs);
  const [view, setView] = useState<PortalView>(detectPortalView);
  const [showSupport, setShowSupport] = useState(false);
  const [previewExercise, setPreviewExercise] = useState<Exercise | null>(null);

  const lang = prefs.lang;
  const theme = prefs.theme;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const onPopState = () => {
      setView(detectPortalView());
    };
    window.addEventListener('popstate', onPopState);
    const detachAutoUpdate = attachAutoUpdateLifecycle();
    void checkLiveServerUpdateAndSyncSW({ allowAutoReload: true });
    return () => {
      window.removeEventListener('popstate', onPopState);
      detachAutoUpdate();
    };
  }, []);

  const toggleLanguage = async () => {
    const nextLang: Language = lang === 'ar' ? 'en' : 'ar';
    await ensureWebsiteLanguageStrings(nextLang);
    persistPref({ language: nextLang });
    setPrefs((prev) => ({ ...prev, lang: nextLang }));
  };

  const toggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'light' ? 'dark' : 'light';
    persistPref({ theme: nextTheme });
    setPrefs((prev) => ({ ...prev, theme: nextTheme }));
  };

  const openWebApp = (search = '') => {
    window.history.pushState({}, '', `/${search}`);
    setView('app');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openProPlan = (plan: PaidPlanTier) => {
    const openParam = plan === 'coach_monthly' ? 'coach_pro' : 'pro';
    openWebApp(`?open=${openParam}`);
  };

  const openUpdates = () => {
    openWebApp('?open=updates');
  };

  const openPrivacy = () => {
    window.history.pushState({}, '', '/privacy-policy');
    setView('privacy');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openDeleteAccount = () => {
    window.history.pushState({}, '', '/delete-account');
    setView('delete-account');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openSupport = async () => {
    const { ensureLanguageStrings } = await importWithRetry(
      () => import('../domain/i18n')
    );
    await ensureLanguageStrings(lang);
    setShowSupport(true);
  };

  const openSectionInApp = (section: WebsiteAppSectionTarget) => {
    if (section === 'catalog') {
      window.history.pushState({}, '', '/catalog');
    } else if (section === 'recipes') {
      window.history.pushState({}, '', '/nutrition?sec=recipes');
    } else if (section === 'profile') {
      window.history.pushState({}, '', '/nutrition');
    } else if (
      section === 'gym' ||
      section === 'home' ||
      section === 'weight_loss' ||
      section === 'rehab' ||
      section === 'running'
    ) {
      window.history.pushState({}, '', `/workout?mode=${section === 'running' ? 'run' : section}`);
    } else {
      window.history.pushState({}, '', section === 'assistant' ? '/today?open=assistant' : '/today');
    }
    setView('app');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const open3DFlexPreview = async () => {
    const [{ ensureLanguageStrings }, { EXERCISE_CATALOG }] = await Promise.all([
      importWithRetry(() => import('../domain/i18n')),
      importWithRetry(() => import('../domain/exerciseCatalog')),
    ]);
    await ensureLanguageStrings(lang);
    const match =
      EXERCISE_CATALOG.find((ex) => ex.id === 'seated_forward_fold') ??
      EXERCISE_CATALOG[0];
    if (match) {
      setPreviewExercise(match);
    }
  };

  if (view === 'app') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 dm-canvas" />}>
        <LazyWebApp />
      </Suspense>
    );
  }

  if (view === 'privacy' || view === 'delete-account') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 dm-canvas" />}>
        <LazyCompliancePortal initialPage={view} />
      </Suspense>
    );
  }

  return (
    <>
      <DownloadWebsitePage
        lang={lang}
        theme={theme}
        defaultGender={prefs.gender}
        isModalOpen={Boolean(previewExercise || showSupport)}
        onToggleLanguage={() => void toggleLanguage()}
        onToggleTheme={toggleTheme}
        onOpenWebApp={() => openWebApp()}
        onNavigateAppSection={openSectionInApp}
        onOpenUpdates={openUpdates}
        onOpenProPlan={openProPlan}
        onOpenPrivacyPolicy={openPrivacy}
        onOpenDeleteAccount={openDeleteAccount}
        onOpenSupport={() => void openSupport()}
        onPreview3DExercise={() => void open3DFlexPreview()}
      />
      {showSupport && (
        <Suspense fallback={null}>
          <LazySupportModal
            isOpen={showSupport}
            lang={lang}
            firebaseUser={null}
            defaultCategory="billing"
            onClose={() => setShowSupport(false)}
          />
        </Suspense>
      )}
      {previewExercise && (
        <Suspense fallback={null}>
          <LazyExerciseVideoModal
            exercise={previewExercise}
            lang={lang}
            defaultGender={prefs.gender}
            onClose={() => setPreviewExercise(null)}
          />
        </Suspense>
      )}
    </>
  );
}

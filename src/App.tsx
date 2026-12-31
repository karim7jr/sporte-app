import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  CalendarDays,
  Dumbbell,
  ExternalLink,
  Globe,
  Headphones,
  Moon,
  RefreshCw,
  Sun,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { OfflineSyncBanner } from './components/OfflineSyncBanner';
import type { ProfileSectionMode } from './components/ProfileTab';
import { PWAInstallButton } from './components/PWAInstallButton';
import type { WorkoutWorkspaceMode } from './components/WorkoutTab';
import { lazyWithRetry } from './utils/lazyWithRetry';

const RestTimerBar = lazyWithRetry(() =>
  import('./components/RestTimerBar').then((m) => ({ default: m.RestTimerBar }))
);

const ApkAuthScreen = lazyWithRetry(() =>
  import('./components/ApkAuthScreen').then((m) => ({ default: m.ApkAuthScreen }))
);
const AppUpdateModal = lazyWithRetry(() =>
  import('./components/AppUpdateModal').then((m) => ({ default: m.AppUpdateModal }))
);
const CatalogTab = lazyWithRetry(() =>
  import('./components/CatalogTab').then((m) => ({ default: m.CatalogTab }))
);
const CoachTab = lazyWithRetry(() =>
  import('./components/CoachTab').then((m) => ({ default: m.CoachTab }))
);
const DeleteAccountPage = lazyWithRetry(() =>
  import('./components/CompliancePages').then((m) => ({
    default: m.DeleteAccountPage,
  }))
);
const DownloadWebsitePage = lazyWithRetry(() =>
  import('./components/DownloadWebsitePage').then((m) => ({
    default: m.DownloadWebsitePage,
  }))
);
const ExerciseVideoModal = lazyWithRetry(() =>
  import('./components/ExerciseVideoModal').then((m) => ({
    default: m.ExerciseVideoModal,
  }))
);
const PrivacyPolicyPage = lazyWithRetry(() =>
  import('./components/CompliancePages').then((m) => ({
    default: m.PrivacyPolicyPage,
  }))
);
const ProfileTab = lazyWithRetry(() =>
  import('./components/ProfileTab').then((m) => ({ default: m.ProfileTab }))
);
const ProMembershipModal = lazyWithRetry(() =>
  import('./components/ProMembershipModal').then((m) => ({
    default: m.ProMembershipModal,
  }))
);
const SmartAssistantDrawer = lazyWithRetry(() =>
  import('./components/SmartAssistantDrawer').then((m) => ({
    default: m.SmartAssistantDrawer,
  }))
);
const SupportModal = lazyWithRetry(() =>
  import('./components/SupportModal').then((m) => ({ default: m.SupportModal }))
);
import { TodayTab } from './components/TodayTab';
const WorkoutTab = lazyWithRetry(() =>
  import('./components/WorkoutTab').then((m) => ({ default: m.WorkoutTab }))
);

function AppChunkFallback() {
  return (
    <div className="min-h-[85vh] space-y-4 py-2">
      <div className="h-44 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
      <div className="h-64 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
    </div>
  );
}

function FullScreenRouteFallback() {
  return (
    <div className="min-h-dvh bg-slate-50 dm-canvas p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="h-14 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
        <div className="h-64 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
      </div>
    </div>
  );
}
import type { WorkoutTemplate } from './domain/exerciseCatalog';
import { ParsedHealthRecord } from './domain/healthImport';
import { ensureLanguageStrings, getStrings } from './domain/i18n';
import type {
  PaidPlanTier,
  SupportTicketCategory,
} from './domain/monetization';
import { getLocalEpochDay, MAX_DAILY_WATER_ML } from './domain/nutrition';
import {
  Exercise,
  Gender,
  HealthSyncSource,
  MealEntry,
  ReminderSettings,
  SavedRunSession,
  SavedWorkoutSession,
  SessionExercise,
  SetLog,
  SubscriptionRecord,
  ThemeMode,
  UserProfile,
  WeightUnit,
} from './domain/types';
import type { TraineeProgressDoc, UserAccount } from './firebase/coachService';
import { isOfflineOrNetworkError } from './firebase/networkErrors';

const loadFirebaseAuth = () => import('firebase/auth');
const loadFirebaseAuthClient = () => import('./firebase/firebaseAuth');
const loadCoachService = () => import('./firebase/coachService');
const loadSubscriptionService = () => import('./firebase/subscriptionService');
import { useAndroidHealthBridge } from './hooks/useAndroidHealthBridge';
import { useOfflineSync } from './hooks/useOfflineSync';
import { isRunningInsideNativeApk } from './hooks/usePWAInstall';
import { useRestTimer } from './hooks/useRestTimer';
import { useSmartReminders } from './hooks/useSmartReminders';
import {
  AppPersistedData,
  clearAllLocalAppData,
  createDefaultAppData,
  getRecentSessionsForExercise,
  GUEST_OWNER_UID,
  loadAppData,
  saveAppData,
} from './storage/fitnessStore';

type AppRoute = 'app' | 'website' | 'privacy' | 'delete-account';

const AUTH_HINT_STORAGE_KEY = 'sf_has_auth_hint';

function readAuthHint(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(AUTH_HINT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeAuthHint(signedIn: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (signedIn) {
      localStorage.setItem(AUTH_HINT_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(AUTH_HINT_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

function detectAppRoute(): AppRoute {
  if (typeof window === 'undefined') return 'app';
  const normalizedPath = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  if (normalizedPath === '/privacy-policy' || normalizedPath === '/privacy') {
    return 'privacy';
  }
  if (normalizedPath === '/delete-account') {
    return 'delete-account';
  }
  if (
    normalizedPath === '/download' ||
    normalizedPath === '/website' ||
    params.get('site') === '1'
  ) {
    return 'website';
  }
  return 'app';
}

type TabKey = 'today' | 'workout' | 'catalog' | 'profile' | 'coach';

const TAB_PATHS: Record<TabKey, string> = {
  today: '/today',
  workout: '/workout',
  catalog: '/catalog',
  profile: '/nutrition',
  coach: '/coach',
};

function detectInitialTab(): TabKey {
  if (typeof window === 'undefined') return 'today';
  const normalizedPath = window.location.pathname.replace(/\/+$/, '');
  if (normalizedPath === '/today') return 'today';
  if (normalizedPath === '/workout') return 'workout';
  if (normalizedPath === '/catalog' || normalizedPath === '/exercises') {
    return 'catalog';
  }
  if (normalizedPath === '/nutrition' || normalizedPath === '/profile') {
    return 'profile';
  }
  if (normalizedPath === '/coach') return 'coach';

  const raw = new URLSearchParams(window.location.search).get('tab');
  if (
    raw === 'today' ||
    raw === 'workout' ||
    raw === 'catalog' ||
    raw === 'profile' ||
    raw === 'coach'
  ) {
    return raw;
  }
  return 'today';
}

function detectInitialWorkoutMode(): WorkoutWorkspaceMode {
  if (typeof window === 'undefined') return 'gym';
  const m = new URLSearchParams(window.location.search).get('mode');
  if (
    m === 'gym' ||
    m === 'home' ||
    m === 'weight_loss' ||
    m === 'rehab' ||
    m === 'run'
  ) {
    return m;
  }
  return 'gym';
}

function detectInitialProfileSection(): ProfileSectionMode {
  if (typeof window === 'undefined') return 'calculator';
  const s = new URLSearchParams(window.location.search).get('sec');
  if (s === 'calculator' || s === 'recipes' || s === 'guide') {
    return s;
  }
  return 'calculator';
}

async function buildDefaultSets(
  exercise: Exercise,
  history: SavedWorkoutSession[],
  unit: WeightUnit
): Promise<SetLog[]> {
  const { ProgressionEngine } = await import('./domain/progressionEngine');
  const recent = getRecentSessionsForExercise(history, exercise.id, 4);
  const deload = ProgressionEngine.needsDeload(recent);
  const suggestion = ProgressionEngine.suggestNextTarget(
    exercise,
    recent,
    deload,
    unit
  );
  const weight =
    exercise.equipment === 'bodyweight'
      ? 0
      : (suggestion?.recommendedWeightKg ?? (exercise.isCompound ? 40 : 12));
  const reps = suggestion?.recommendedReps ?? exercise.repRangeMin;

  return Array.from({ length: exercise.defaultSets }, (_, i) => ({
    index: i + 1,
    weight,
    reps,
    rpe: 8,
    done: false,
  }));
}

export default function App() {
  const [activeStorageUid, setActiveStorageUid] = useState<string>(GUEST_OWNER_UID);
  const [data, setData] = useState<AppPersistedData>(() =>
    loadAppData(GUEST_OWNER_UID)
  );
  const [activeTab, setActiveTab] = useState<TabKey>(() => detectInitialTab());
  const [hasAnimatedTab, setHasAnimatedTab] = useState(false);
  const [workoutMode, setWorkoutMode] = useState<WorkoutWorkspaceMode>(() =>
    detectInitialWorkoutMode()
  );
  const [profileSection, setProfileSection] = useState<ProfileSectionMode>(() =>
    detectInitialProfileSection()
  );
  const [appRoute, setAppRoute] = useState<AppRoute>(() => detectAppRoute());
  const [todayEpochDay, setTodayEpochDay] = useState<number>(() =>
    getLocalEpochDay()
  );

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authRequested, setAuthRequested] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const initialTab = detectInitialTab();
    const initialRoute = detectAppRoute();
    const openParam = new URLSearchParams(window.location.search).get('open');
    return (
      readAuthHint() ||
      initialTab === 'coach' ||
      initialRoute === 'delete-account' ||
      openParam === 'pro' ||
      openParam === 'coach_pro' ||
      openParam === 'updates' ||
      openParam === 'support'
    );
  });
  const [accountLoading, setAccountLoading] = useState(false);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [accountLoadError, setAccountLoadError] = useState<unknown>(null);
  const [accountRetryNonce, setAccountRetryNonce] = useState(0);
  const [redirectAuthError, setRedirectAuthError] = useState<unknown>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [videoExercise, setVideoExercise] = useState<Exercise | null>(null);
  const [showProModal, setShowProModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    const openParam = new URLSearchParams(window.location.search).get('open');
    return openParam === 'pro' || openParam === 'coach_pro';
  });
  const [proModalConfig, setProModalConfig] = useState<{
    initialPlan?: PaidPlanTier;
    initialStep?: 'plans' | 'checkout';
  }>(() => {
    if (typeof window === 'undefined') return {};
    const openParam = new URLSearchParams(window.location.search).get('open');
    if (openParam === 'coach_pro') {
      return { initialPlan: 'coach_monthly', initialStep: 'checkout' };
    }
    if (openParam === 'pro') {
      return { initialPlan: 'pro_annual', initialStep: 'plans' };
    }
    return {};
  });
  const openProModal = useCallback(
    (initialPlan?: PaidPlanTier, initialStep: 'plans' | 'checkout' = 'plans') => {
      setProModalConfig({ initialPlan, initialStep });
      setShowProModal(true);
    },
    []
  );
  const [showAssistant, setShowAssistant] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      new URLSearchParams(window.location.search).get('open') === 'assistant'
    );
  });
  const [showUpdateModal, setShowUpdateModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('open') === 'updates';
  });
  const [showSupportModal, setShowSupportModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('open') === 'support';
  });
  const [supportCategory, setSupportCategory] =
    useState<SupportTicketCategory>('billing');
  const openSupportModal = useCallback(
    (category: SupportTicketCategory = 'billing') => {
      setSupportCategory(category);
      setShowSupportModal(true);
    },
    []
  );
  const lastSyncedSnapshotRef = useRef<string>('');
  const progressPayloadRef = useRef<Omit<
    TraineeProgressDoc,
    'traineeId' | 'coachId' | 'displayName'
  > | null>(null);
  const activeStorageUidRef = useRef<string>(GUEST_OWNER_UID);
  const signingOutRef = useRef<boolean>(false);
  const accountRef = useRef<UserAccount | null>(null);
  const deletingAccountRef = useRef<boolean>(false);
  const isApkAuthMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('apk_auth') === '1';
  const isNativeApk = isRunningInsideNativeApk();

  const lang = data.language;
  const theme = data.theme;
  const weightUnit = data.weightUnit;
  const planTier = data.planTier;
  const t = getStrings(lang);

  const restTimer = useRestTimer(lang);
  const [isInputFocused, setIsInputFocused] = useState(false);

  useEffect(() => {
    const isTextControl = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const inputType = (el as HTMLInputElement).type.toLowerCase();
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'file', 'color'].includes(inputType);
      }
      return el.isContentEditable;
    };
    const handleFocusIn = (e: FocusEvent) => {
      if (isTextControl(e.target)) setIsInputFocused(true);
    };
    const handleFocusOut = () => {
      window.setTimeout(() => {
        if (!isTextControl(document.activeElement)) {
          setIsInputFocused(false);
        }
      }, 60);
    };
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  const todayWaterMl = useMemo(
    () => data.waterIntake.find((w) => w.dateEpochDay === todayEpochDay)?.ml ?? 0,
    [data.waterIntake, todayEpochDay]
  );

  const hasCompletedWorkoutToday = useMemo(
    () =>
      data.workoutHistory.some(
        (s) => getLocalEpochDay(new Date(s.startedAt)) === todayEpochDay
      ),
    [data.workoutHistory, todayEpochDay]
  );

  const handleUpdateReminderSettings = useCallback(
    (patch: Partial<ReminderSettings>) => {
      setData((prev) => ({
        ...prev,
        reminderSettings: {
          ...prev.reminderSettings,
          ...patch,
        },
      }));
    },
    []
  );

  const smartReminders = useSmartReminders({
    lang,
    settings: data.reminderSettings,
    todayWaterMl,
    dailyWaterGoalMl: data.dailyWaterGoalMl,
    hasCompletedWorkoutToday,
    onUpdateSettings: handleUpdateReminderSettings,
  });

  const serverCleanupMsgRef = useRef(t.coach.errors.serverCleanupFailed);
  serverCleanupMsgRef.current = t.coach.errors.serverCleanupFailed;

  const handleAsyncError = useCallback((err: unknown) => {
    if (deletingAccountRef.current) {
      return;
    }
    const errCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    if (errCode === 'account/server-cleanup-failed') {
      setCloudError(serverCleanupMsgRef.current);
      return;
    }
    if (isOfflineOrNetworkError(err)) {
      return;
    }
    const raw = err instanceof Error ? err.message : String(err);
    let friendly = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        friendly = parsed.error;
      }
    } catch {
      // Keep raw error message if not JSON
    }
    setCloudError(friendly);
  }, []);

  const handleHydrateCachedHistory = useCallback(
    (cachedSessions: SavedWorkoutSession[], ownerUid: string) => {
      if (ownerUid !== activeStorageUidRef.current) {
        return;
      }
      setData((prev) => {
        if (prev.ownerUid !== ownerUid) return prev;
        if (prev.workoutHistory.length === 0) {
          return { ...prev, workoutHistory: cachedSessions };
        }
        const existingIds = new Set(prev.workoutHistory.map((s) => s.id));
        const missing = cachedSessions.filter((s) => !existingIds.has(s.id));
        if (missing.length === 0) return prev;
        return {
          ...prev,
          workoutHistory: [...prev.workoutHistory, ...missing].sort(
            (a, b) => b.startedAt - a.startedAt
          ),
        };
      });
    },
    []
  );

  const offlineSync = useOfflineSync({
    workoutHistory: data.workoutHistory,
    activeTraineeUid:
      account?.accountType === 'trainee' && account.uid === activeStorageUid
        ? account.uid
        : undefined,
    dataOwnerUid: data.ownerUid,
    onHydrateCachedHistory: handleHydrateCachedHistory,
    onSyncFatalError: handleAsyncError,
  });

  useEffect(() => {
    if (data.ownerUid !== activeStorageUid) return;
    saveAppData(data, activeStorageUid);
  }, [data, activeStorageUid]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);
    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute('content', canonicalUrl);
    const twitterUrlEl = document.querySelector('meta[name="twitter:url"]');
    if (twitterUrlEl) twitterUrlEl.setAttribute('content', canonicalUrl);
  }, [appRoute, activeTab]);

  useEffect(() => {
    const syncDay = () => {
      const current = getLocalEpochDay();
      setTodayEpochDay((prev) => (prev === current ? prev : current));
    };
    const id = window.setInterval(syncDay, 60_000);
    window.addEventListener('focus', syncDay);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncDay);
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const nextRoute = detectAppRoute();
      setAppRoute(nextRoute);
      if (nextRoute === 'app') {
        setActiveTab(detectInitialTab());
        setWorkoutMode(detectInitialWorkoutMode());
        setProfileSection(detectInitialProfileSection());
        const openParam = new URLSearchParams(window.location.search).get('open');
        if (openParam === 'assistant') setShowAssistant(true);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateRoute = useCallback((route: AppRoute, path: string) => {
    if (typeof window !== 'undefined') {
      const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
      if (currentPath !== path) {
        window.history.pushState(null, '', path);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setAppRoute(route);
  }, []);

  const navigateToTab = useCallback((tab: TabKey) => {
    setHasAnimatedTab(true);
    setActiveTab(tab);
    setAppRoute('app');
    if (typeof window !== 'undefined') {
      const targetPath = TAB_PATHS[tab];
      const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
      if (currentPath !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
    }
  }, []);

  const openWebsiteView = useCallback(() => {
    navigateRoute('website', '/download');
  }, [navigateRoute]);

  const openPrivacyPolicyView = useCallback(() => {
    navigateRoute('privacy', '/privacy-policy');
  }, [navigateRoute]);

  const openDeleteAccountView = useCallback(() => {
    setAuthRequested(true);
    navigateRoute('delete-account', '/delete-account');
  }, [navigateRoute]);

  const openWebAppView = useCallback(() => {
    navigateRoute('app', TAB_PATHS[activeTab]);
  }, [navigateRoute, activeTab]);

  useEffect(() => {
    if (isApkAuthMode || authRequested) return;
    if (
      activeTab === 'coach' ||
      appRoute === 'delete-account' ||
      showProModal ||
      showAssistant ||
      showSupportModal ||
      showUpdateModal
    ) {
      setAuthRequested(true);
      return;
    }

    const triggerAuth = () => {
      setAuthRequested(true);
    };
    const interactionEvents: Array<keyof WindowEventMap> = ['pointerdown', 'keydown'];
    interactionEvents.forEach((evt) => {
      window.addEventListener(evt, triggerAuth, { once: true, passive: true });
    });

    const timer = window.setTimeout(triggerAuth, 6000);
    return () => {
      window.clearTimeout(timer);
      interactionEvents.forEach((evt) => {
        window.removeEventListener(evt, triggerAuth);
      });
    };
  }, [
    isApkAuthMode,
    authRequested,
    activeTab,
    appRoute,
    showProModal,
    showAssistant,
    showSupportModal,
    showUpdateModal,
  ]);

  useEffect(() => {
    if (isApkAuthMode) {
      setAuthLoading(false);
      return;
    }
    if (!authRequested) {
      return;
    }

    let mounted = true;
    let redirectSettled = false;
    let authSettled = false;
    let unsubAuth: () => void = () => {};

    const finishLoadingIfReady = () => {
      if (mounted && redirectSettled && authSettled) {
        setAuthLoading(false);
      }
    };

    const redirectGuardTimer = window.setTimeout(() => {
      redirectSettled = true;
      finishLoadingIfReady();
    }, 2000);

    void Promise.all([loadFirebaseAuth(), loadFirebaseAuthClient()])
      .then(([firebaseAuthMod, { auth }]) => {
        if (!mounted) return;

        void firebaseAuthMod
          .getRedirectResult(auth)
          .then((res) => {
            if (mounted && res?.user) {
              writeAuthHint(true);
              setFirebaseUser(res.user);
              setRedirectAuthError(null);
            }
          })
          .catch((err) => {
            if (mounted) {
              setRedirectAuthError(err);
            }
          })
          .finally(() => {
            window.clearTimeout(redirectGuardTimer);
            redirectSettled = true;
            finishLoadingIfReady();
          });

        unsubAuth = firebaseAuthMod.onAuthStateChanged(auth, (user) => {
          if (!mounted) return;
          writeAuthHint(Boolean(user));
          setFirebaseUser(user);
          authSettled = true;
          if (!user) {
            lastSyncedSnapshotRef.current = '';
            setAccount(null);
            setAccountLoadError(null);
            setAccountLoading(false);
            if (activeStorageUidRef.current !== GUEST_OWNER_UID) {
              activeStorageUidRef.current = GUEST_OWNER_UID;
              setActiveStorageUid(GUEST_OWNER_UID);
              setData(createDefaultAppData(GUEST_OWNER_UID));
            } else {
              setData((prev) =>
                prev.planTier === 'free' && prev.subscription === null
                  ? prev
                  : { ...prev, planTier: 'free', subscription: null }
              );
            }
          } else {
            if (activeStorageUidRef.current !== user.uid) {
              lastSyncedSnapshotRef.current = '';
              setAccount(null);
              const scopedData = loadAppData(user.uid);
              activeStorageUidRef.current = user.uid;
              setActiveStorageUid(user.uid);
              setData(scopedData);
            }
            setAccountLoading(true);
            setAccountLoadError(null);
            setRedirectAuthError(null);
          }
          finishLoadingIfReady();
        });
      })
      .catch(() => {
        window.clearTimeout(redirectGuardTimer);
        redirectSettled = true;
        authSettled = true;
        finishLoadingIfReady();
      });

    return () => {
      mounted = false;
      window.clearTimeout(redirectGuardTimer);
      unsubAuth();
    };
  }, [isApkAuthMode, authRequested]);

  useEffect(() => {
    if (isApkAuthMode || typeof window === 'undefined') return;
    const win = window as unknown as {
      __strengthFitnessNativeGoogleToken?: (payload: {
        idToken?: string | null;
        accessToken?: string | null;
      }) => void;
      __strengthFitnessNativeGoogleCancelled?: () => void;
      __azmfitNativeGoogleToken?: (payload: {
        idToken?: string | null;
        accessToken?: string | null;
      }) => void;
      __azmfitNativeGoogleCancelled?: () => void;
    };

    const handleToken = (payload: {
      idToken?: string | null;
      accessToken?: string | null;
    }) => {
      const idToken = payload?.idToken || null;
      const accessToken = payload?.accessToken || null;
      if (!idToken && !accessToken) {
        setRedirectAuthError({ code: 'auth/invalid-credential' });
        return;
      }
      setRedirectAuthError(null);
      setAuthRequested(true);
      void Promise.all([loadFirebaseAuth(), loadFirebaseAuthClient()])
        .then(([{ GoogleAuthProvider, signInWithCredential }, { auth }]) => {
          const cred = GoogleAuthProvider.credential(idToken, accessToken);
          return signInWithCredential(auth, cred);
        })
        .catch((err) => {
          setRedirectAuthError(err);
        });
    };

    const handleCancelled = () => {
      window.dispatchEvent(new CustomEvent('strength-fitness-native-auth-cancelled'));
      window.dispatchEvent(new CustomEvent('azmfit-native-auth-cancelled'));
    };

    win.__strengthFitnessNativeGoogleToken = handleToken;
    win.__strengthFitnessNativeGoogleCancelled = handleCancelled;
    win.__azmfitNativeGoogleToken = handleToken;
    win.__azmfitNativeGoogleCancelled = handleCancelled;

    return () => {
      delete win.__strengthFitnessNativeGoogleToken;
      delete win.__strengthFitnessNativeGoogleCancelled;
      delete win.__azmfitNativeGoogleToken;
      delete win.__azmfitNativeGoogleCancelled;
    };
  }, [isApkAuthMode]);

  useEffect(() => {
    if (isApkAuthMode || !firebaseUser) {
      setAccountLoading(false);
      return;
    }

    let cancelled = false;
    let unsubAcc: () => void = () => {};
    setAccountLoading(true);
    setAccountLoadError(null);

    void loadCoachService()
      .then(({ getCachedUserAccount, subscribeUserAccount }) => {
        if (cancelled) return;
        const cachedAccount = getCachedUserAccount(firebaseUser.uid);
        if (cachedAccount) {
          setAccount(cachedAccount);
          setAccountLoading(false);
        }
        unsubAcc = subscribeUserAccount(
          firebaseUser.uid,
          (acc) => {
            if (cancelled) return;
            setAccount(acc);
            setAccountLoadError(null);
            setAccountLoading(false);
          },
          (err) => {
            if (cancelled) return;
            setAccountLoading(false);
            setAccountLoadError(err);
            handleAsyncError(err);
          }
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setAccountLoading(false);
        setAccountLoadError(err);
        handleAsyncError(err);
      });

    return () => {
      cancelled = true;
      unsubAcc();
    };
  }, [firebaseUser, handleAsyncError, accountRetryNonce, isApkAuthMode]);

  useEffect(() => {
    if (isApkAuthMode || !firebaseUser) {
      return;
    }

    let cancelled = false;
    let unsubSub: () => void = () => {};

    void loadSubscriptionService()
      .then(({ subscribeUserSubscription }) => {
        if (cancelled) return;
        unsubSub = subscribeUserSubscription(
          firebaseUser.uid,
          (snapshot) => {
            if (cancelled) return;
            setData((prev) => ({
              ...prev,
              planTier: snapshot.planTier,
              subscription: snapshot.subscription,
            }));
          },
          () => {
            // Keep safe free fallback if subscription rules reject or offline
          }
        );
      })
      .catch(() => {
        // Ignore transient dynamic import failures
      });

    return () => {
      cancelled = true;
      unsubSub();
    };
  }, [firebaseUser, isApkAuthMode]);

  const [deloadSuggested, setDeloadSuggested] = useState(false);

  useEffect(() => {
    if (account?.accountType !== 'trainee' || data.workoutHistory.length === 0) {
      setDeloadSuggested(false);
      return;
    }
    let cancelled = false;
    void Promise.all([
      import('./domain/exerciseCatalog'),
      import('./domain/progressionEngine'),
    ]).then(([{ EXERCISE_CATALOG }, { ProgressionEngine }]) => {
      if (cancelled) return;
      const suggested = EXERCISE_CATALOG.some((ex) => {
        const recent = getRecentSessionsForExercise(data.workoutHistory, ex.id, 4);
        return ProgressionEngine.needsDeload(recent);
      });
      setDeloadSuggested(suggested);
    });
    return () => {
      cancelled = true;
    };
  }, [account?.accountType, data.workoutHistory]);

  const progressPayload: Omit<
    TraineeProgressDoc,
    'traineeId' | 'coachId' | 'displayName'
  > = useMemo(() => {
    const jsDay = new Date(todayEpochDay * 86_400_000).getUTCDay();
    const offset = lang === 'ar' ? (jsDay + 1) % 7 : (jsDay + 6) % 7;
    const weekStart = todayEpochDay - offset;
    const weekEnd = weekStart + 6;

    const completedWorkoutsThisWeek = data.workoutHistory.filter((s) => {
      const d = getLocalEpochDay(new Date(s.startedAt));
      return d >= weekStart && d <= weekEnd;
    }).length;

    const sortedHistory = [...data.workoutHistory].sort(
      (a, b) => b.startedAt - a.startedAt
    );
    const latestSession = sortedHistory[0];

    const todayMeals = data.meals.filter(
      (m) => m.dateEpochDay === todayEpochDay
    );
    const todayConsumedKcal = todayMeals.reduce((sum, m) => sum + m.kcal, 0);
    const latestWeight = [...data.weights].sort(
      (a, b) => b.dateEpochDay - a.dateEpochDay
    )[0];

    return {
      weeklyWorkoutGoal: data.weeklyWorkoutGoal,
      completedWorkoutsThisWeek,
      totalWorkouts: data.workoutHistory.length,
      deloadSuggested,
      lastWorkoutTitle: latestSession ? latestSession.title[lang] : '',
      lastWorkoutVolumeKg: latestSession ? latestSession.totalVolumeKg : 0,
      lastWorkoutAt: latestSession ? latestSession.startedAt : 0,
      targetKcal: data.profile?.targetKcal ?? 0,
      todayConsumedKcal,
      todayEpochDay,
      proteinG: data.profile?.proteinG ?? 0,
      carbsG: data.profile?.carbsG ?? 0,
      fatG: data.profile?.fatG ?? 0,
      latestWeightKg: latestWeight?.weightKg ?? 0,
    };
  }, [
    data.meals,
    data.profile,
    data.weeklyWorkoutGoal,
    data.weights,
    data.workoutHistory,
    deloadSuggested,
    lang,
    todayEpochDay,
  ]);

  progressPayloadRef.current = progressPayload;
  accountRef.current = account;

  useEffect(() => {
    if (!account || account.accountType !== 'trainee') return;
    let cancelled = false;
    let unsubSelf: () => void = () => {};

    void loadCoachService()
      .then(({ subscribeTraineeSelfProgress }) => {
        if (cancelled) return;
        unsubSelf = subscribeTraineeSelfProgress(
          account.uid,
          (remote) => {
            if (cancelled || !remote) return;
            setData((prev) => {
              if (prev.weeklyWorkoutGoal === remote.weeklyWorkoutGoal) return prev;
              const latestPayload = progressPayloadRef.current;
              const latestAccount = accountRef.current;
              if (latestPayload && latestAccount) {
                const nextPayload = {
                  ...latestPayload,
                  weeklyWorkoutGoal: remote.weeklyWorkoutGoal,
                };
                lastSyncedSnapshotRef.current = JSON.stringify({
                  coachId: latestAccount.coachId,
                  displayName: latestAccount.displayName,
                  payload: nextPayload,
                });
              }
              return { ...prev, weeklyWorkoutGoal: remote.weeklyWorkoutGoal };
            });
          },
          handleAsyncError
        );
      })
      .catch(handleAsyncError);

    return () => {
      cancelled = true;
      unsubSelf();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.uid, account?.accountType, handleAsyncError]);

  useEffect(() => {
    if (
      signingOutRef.current ||
      !account ||
      account.accountType !== 'trainee' ||
      account.uid !== activeStorageUid ||
      data.ownerUid !== account.uid
    ) {
      return;
    }
    const serialized = JSON.stringify({
      uid: account.uid,
      coachId: account.coachId,
      displayName: account.displayName,
      payload: progressPayload,
    });
    if (serialized === lastSyncedSnapshotRef.current) return;
    lastSyncedSnapshotRef.current = serialized;

    if (!offlineSync.isOnline) {
      offlineSync.queueProgressSync(
        account.uid,
        account.coachId,
        account.displayName,
        progressPayload
      );
      return;
    }

    void loadCoachService()
      .then(({ syncTraineeProgress }) =>
        syncTraineeProgress(
          account.uid,
          account.coachId,
          account.displayName,
          progressPayload
        )
      )
      .catch((err) => {
        if (isOfflineOrNetworkError(err)) {
          offlineSync.queueProgressSync(
            account.uid,
            account.coachId,
            account.displayName,
            progressPayload
          );
        } else {
          if (lastSyncedSnapshotRef.current === serialized) {
            lastSyncedSnapshotRef.current = '';
          }
          handleAsyncError(err);
        }
      });
  }, [
    account,
    activeStorageUid,
    data.ownerUid,
    progressPayload,
    handleAsyncError,
    offlineSync.isOnline,
    offlineSync.queueProgressSync,
  ]);

  const handleSignIn = async () => {
    setRedirectAuthError(null);
    setAuthRequested(true);
    const [{ signInWithPopup }, { auth, googleProvider }] = await Promise.all([
      loadFirebaseAuth(),
      loadFirebaseAuthClient(),
    ]);
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignInRedirect = async () => {
    setRedirectAuthError(null);
    setAuthRequested(true);
    const [{ signInWithRedirect }, { auth, googleProvider }] = await Promise.all([
      loadFirebaseAuth(),
      loadFirebaseAuthClient(),
    ]);
    await signInWithRedirect(auth, googleProvider);
  };

  const handleSignOut = async () => {
    const signingOutUid = firebaseUser?.uid;
    signingOutRef.current = true;
    try {
      if (signingOutUid && data.ownerUid === signingOutUid) {
        saveAppData(data, signingOutUid);
      }
      if (
        signingOutUid &&
        accountRef.current?.uid === signingOutUid &&
        accountRef.current?.accountType === 'trainee'
      ) {
        await offlineSync.triggerSync(signingOutUid).catch(() => {
          // Keep unsent items in signingOutUid's isolated queue for their next login
        });
      }

      lastSyncedSnapshotRef.current = '';
      setAccountLoadError(null);
      setCloudError(null);
      const [{ clearAccountCaches }, { signOut }, { auth }] = await Promise.all([
        loadCoachService(),
        loadFirebaseAuth(),
        loadFirebaseAuthClient(),
      ]);
      clearAccountCaches(signingOutUid);
      writeAuthHint(false);
      await signOut(auth);
      activeStorageUidRef.current = GUEST_OWNER_UID;
      setActiveStorageUid(GUEST_OWNER_UID);
      setAccount(null);
      setData(
        createDefaultAppData(GUEST_OWNER_UID, {
          language: lang,
          theme,
          weightUnit,
        })
      );
      restTimer.reset();
    } finally {
      signingOutRef.current = false;
    }
  };

  const handleDeleteCloudAccount = useCallback(
    async (wipeLocalData = false) => {
      const [{ auth }, { deleteOwnAccountAndCloudData }] = await Promise.all([
        loadFirebaseAuthClient(),
        loadCoachService(),
      ]);
      const currentUser = auth.currentUser ?? firebaseUser;
      if (!currentUser) {
        throw new Error('No authenticated account found.');
      }
      deletingAccountRef.current = true;
      try {
        await deleteOwnAccountAndCloudData(currentUser, accountRef.current ?? account);
        lastSyncedSnapshotRef.current = '';
        writeAuthHint(false);
        setAccount(null);
        setFirebaseUser(null);
        setAccountLoadError(null);
        setCloudError(null);
        activeStorageUidRef.current = GUEST_OWNER_UID;
        setActiveStorageUid(GUEST_OWNER_UID);
        if (wipeLocalData) {
          clearAllLocalAppData(currentUser.uid);
        }
        setData(
          createDefaultAppData(GUEST_OWNER_UID, {
            language: lang,
            theme,
            weightUnit,
          })
        );
      } finally {
        deletingAccountRef.current = false;
      }
    },
    [firebaseUser, account, lang, theme, weightUnit]
  );

  const toggleLanguage = async () => {
    const nextLang = data.language === 'ar' ? 'en' : 'ar';
    await ensureLanguageStrings(nextLang);
    setData((prev) => ({
      ...prev,
      language: nextLang,
    }));
  };

  const toggleTheme = () => {
    setData((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : ('light' as ThemeMode),
    }));
  };

  const handleChangeWeightUnit = (unit: WeightUnit) => {
    setData((prev) => ({ ...prev, weightUnit: unit }));
  };

  const handleActivateSubscription = useCallback((record: SubscriptionRecord) => {
    const isValidPaidTier =
      record.tier === 'pro_monthly' ||
      record.tier === 'pro_annual' ||
      record.tier === 'coach_monthly';
    const hasFutureExpiry =
      typeof record.nextBillingAt === 'number' &&
      Number.isFinite(record.nextBillingAt) &&
      record.nextBillingAt > Date.now();
    if (record.status !== 'active' || !isValidPaidTier || !hasFutureExpiry) {
      setData((prev) => ({
        ...prev,
        planTier: 'free',
        subscription: null,
      }));
      return;
    }
    setData((prev) => ({
      ...prev,
      planTier: record.tier,
      subscription: record,
    }));
  }, []);

  const handleDowngradeToFree = useCallback(async () => {
    if (firebaseUser) {
      try {
        const { cancelSubscriptionOnServer } = await import('./domain/monetization');
        await cancelSubscriptionOnServer();
      } catch {
        // Proceed with local UI reset; Firestore listener remains authoritative
      }
    }
    setData((prev) => ({
      ...prev,
      planTier: 'free',
      subscription: null,
    }));
  }, [firebaseUser]);

  const handleSaveProfile = (profile: UserProfile) => {
    setData((prev) => ({ ...prev, profile }));
  };

  const handleAddMeal = (meal: {
    name: string;
    kcal: number;
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
  }) => {
    const day = getLocalEpochDay();
    setTodayEpochDay(day);
    const entry: MealEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: meal.name,
      kcal: meal.kcal,
      proteinG: meal.proteinG,
      carbsG: meal.carbsG,
      fatG: meal.fatG,
      dateEpochDay: day,
      loggedAt: Date.now(),
    };
    setData((prev) => ({ ...prev, meals: [entry, ...prev.meals] }));
  };

  const handleDeleteMeal = (id: string) => {
    setData((prev) => ({
      ...prev,
      meals: prev.meals.filter((m) => m.id !== id),
    }));
  };

  const handleUpdateMeal = (
    id: string,
    patch: {
      name: string;
      kcal: number;
      proteinG?: number;
      carbsG?: number;
      fatG?: number;
    }
  ) => {
    setData((prev) => ({
      ...prev,
      meals: prev.meals.map((m) =>
        m.id === id
          ? {
              ...m,
              name: patch.name,
              kcal: patch.kcal,
              proteinG: patch.proteinG,
              carbsG: patch.carbsG,
              fatG: patch.fatG,
            }
          : m
      ),
    }));
  };

  const handleLogWeight = (weightKg: number) => {
    const day = getLocalEpochDay();
    setTodayEpochDay(day);
    setData((prev) => {
      const filtered = prev.weights.filter((w) => w.dateEpochDay !== day);
      return {
        ...prev,
        weights: [
          ...filtered,
          { dateEpochDay: day, weightKg, loggedAt: Date.now() },
        ],
      };
    });
  };

  const handleSaveRecoveryCheckIn = (entry: {
    sleepHours: number;
    sleepQuality: 1 | 2 | 3 | 4 | 5;
    sorenessLevel: 1 | 2 | 3 | 4 | 5;
  }) => {
    const day = getLocalEpochDay();
    setTodayEpochDay(day);
    setData((prev) => {
      const filtered = prev.recoveryCheckIns.filter(
        (c) => c.dateEpochDay !== day
      );
      return {
        ...prev,
        recoveryCheckIns: [
          ...filtered,
          {
            dateEpochDay: day,
            sleepHours: entry.sleepHours,
            sleepQuality: entry.sleepQuality,
            sorenessLevel: entry.sorenessLevel,
            updatedAt: Date.now(),
          },
        ],
      };
    });
  };

  const handleAddWater = useCallback((deltaMl: number) => {
    const day = getLocalEpochDay();
    setTodayEpochDay(day);
    setData((prev) => {
      const existing = prev.waterIntake.find((w) => w.dateEpochDay === day);
      const nextMl = Math.min(
        MAX_DAILY_WATER_ML,
        Math.max(0, (existing?.ml ?? 0) + deltaMl)
      );
      const others = prev.waterIntake.filter((w) => w.dateEpochDay !== day);
      return {
        ...prev,
        waterIntake: [
          { dateEpochDay: day, ml: nextMl, updatedAt: Date.now() },
          ...others,
        ].sort((a, b) => b.dateEpochDay - a.dateEpochDay),
      };
    });
  }, []);

  const handleResetWater = useCallback(() => {
    const day = getLocalEpochDay();
    setTodayEpochDay(day);
    setData((prev) => ({
      ...prev,
      waterIntake: prev.waterIntake.filter((w) => w.dateEpochDay !== day),
    }));
  }, []);

  const handleUpdateWaterGoal = useCallback((goalMl: number) => {
    const clamped = Math.min(5000, Math.max(1500, Math.round(goalMl / 250) * 250));
    setData((prev) => ({ ...prev, dailyWaterGoalMl: clamped }));
  }, []);

  const handleSaveTodayActivity = useCallback(
    (entry: {
      steps: number;
      activeCalories: number;
      source?: HealthSyncSource;
    }) => {
      const day = getLocalEpochDay();
      setTodayEpochDay(day);
      setData((prev) => {
        const filtered = prev.dailyActivity.filter(
          (a) => a.dateEpochDay !== day
        );
        const prevToday = prev.dailyActivity.find((a) => a.dateEpochDay === day);
        return {
          ...prev,
          dailyActivity: [
            ...filtered,
            {
              dateEpochDay: day,
              steps: Math.max(0, Math.round(entry.steps)),
              activeCalories: Math.max(0, Math.round(entry.activeCalories)),
              sleepHours: prevToday?.sleepHours,
              source: entry.source ?? 'manual',
              updatedAt: Date.now(),
            },
          ],
        };
      });
    },
    []
  );

  const handleImportHealthRecords = useCallback(
    (records: ParsedHealthRecord[]) => {
      const now = Date.now();
      let sleepDaysSynced = 0;
      let weightDaysSynced = 0;

      for (const rec of records) {
        if (typeof rec.sleepHours === 'number') sleepDaysSynced += 1;
        if (typeof rec.weightKg === 'number') weightDaysSynced += 1;
      }

      setData((prev) => {
        const activityMap = new Map(
          prev.dailyActivity.map((entry) => [entry.dateEpochDay, entry])
        );
        const weightMap = new Map(
          prev.weights.map((entry) => [entry.dateEpochDay, entry])
        );
        const recoveryMap = new Map(
          prev.recoveryCheckIns.map((entry) => [entry.dateEpochDay, entry])
        );

        for (const rec of records) {
          const existingAct = activityMap.get(rec.dateEpochDay);
          const steps =
            typeof rec.steps === 'number'
              ? Math.round(rec.steps)
              : existingAct?.steps ?? 0;
          const activeCalories =
            typeof rec.activeCalories === 'number'
              ? Math.round(rec.activeCalories)
              : existingAct?.activeCalories ?? Math.round(steps * 0.04);

          activityMap.set(rec.dateEpochDay, {
            dateEpochDay: rec.dateEpochDay,
            steps,
            activeCalories,
            sleepHours: rec.sleepHours ?? existingAct?.sleepHours,
            source: rec.source,
            updatedAt: now,
          });

          if (typeof rec.weightKg === 'number') {
            weightMap.set(rec.dateEpochDay, {
              dateEpochDay: rec.dateEpochDay,
              weightKg: rec.weightKg,
              loggedAt: now,
            });
          }

          if (typeof rec.sleepHours === 'number') {
            const existingRec = recoveryMap.get(rec.dateEpochDay);
            const clampedSleep = Math.min(12, Math.max(3, rec.sleepHours));
            const inferredQuality: 1 | 2 | 3 | 4 | 5 =
              clampedSleep >= 7.5
                ? 5
                : clampedSleep >= 6.5
                ? 4
                : clampedSleep >= 5.5
                ? 3
                : 2;
            recoveryMap.set(rec.dateEpochDay, {
              dateEpochDay: rec.dateEpochDay,
              sleepHours: Number(clampedSleep.toFixed(1)),
              sleepQuality: existingRec?.sleepQuality ?? inferredQuality,
              sorenessLevel: existingRec?.sorenessLevel ?? 2,
              updatedAt: now,
            });
          }
        }

        return {
          ...prev,
          dailyActivity: Array.from(activityMap.values()).sort(
            (a, b) => b.dateEpochDay - a.dateEpochDay
          ),
          weights: Array.from(weightMap.values()).sort(
            (a, b) => b.dateEpochDay - a.dateEpochDay
          ),
          recoveryCheckIns: Array.from(recoveryMap.values()).sort(
            (a, b) => b.dateEpochDay - a.dateEpochDay
          ),
        };
      });

      return {
        daysImported: records.length,
        sleepDaysSynced,
        weightDaysSynced,
      };
    },
    []
  );

  const androidHealthBridge = useAndroidHealthBridge((records) => {
    handleImportHealthRecords(records);
  });

  const handleStartTemplate = async (template: WorkoutTemplate) => {
    const { EXERCISE_CATALOG } = await import('./domain/exerciseCatalog');
    const matchedExercises = template.exerciseIds
      .map((id) => EXERCISE_CATALOG.find((e) => e.id === id))
      .filter((e): e is Exercise => Boolean(e));

    const exercises: SessionExercise[] = await Promise.all(
      matchedExercises.map(async (exercise) => ({
        exercise,
        sets: await buildDefaultSets(exercise, data.workoutHistory, weightUnit),
      }))
    );

    if (exercises.length === 0) return;

    setData((prev) => ({
      ...prev,
      activeSession: {
        startedAt: Date.now(),
        exercises,
      },
    }));

    if (
      template.category === 'weight_loss' ||
      template.category === 'rehab'
    ) {
      const hasGymEquipment = exercises.some(
        (ex) => ex.exercise.equipment !== 'bodyweight'
      );
      setWorkoutMode(hasGymEquipment ? 'gym' : 'home');
      navigateToTab('workout');
    }
  };

  const handleStartHomeTemplateFromCatalog = async (template: WorkoutTemplate) => {
    await handleStartTemplate(template);
    setWorkoutMode('home');
    navigateToTab('workout');
  };

  const handleSaveRun = useCallback((run: SavedRunSession) => {
    const runDay = getLocalEpochDay(new Date(run.startedAt));
    const addedSteps = Math.max(0, Math.round(run.distanceKm * 1250));
    const addedCalories = Math.max(0, Math.round(run.caloriesBurned));
    const now = Date.now();

    setData((prev) => {
      const existingAct = prev.dailyActivity.find(
        (a) => a.dateEpochDay === runDay
      );
      const otherDays = prev.dailyActivity.filter(
        (a) => a.dateEpochDay !== runDay
      );
      const updatedToday = {
        dateEpochDay: runDay,
        steps: (existingAct?.steps ?? 0) + addedSteps,
        activeCalories: (existingAct?.activeCalories ?? 0) + addedCalories,
        sleepHours: existingAct?.sleepHours,
        source: existingAct?.source ?? ('manual' as HealthSyncSource),
        updatedAt: now,
      };
      return {
        ...prev,
        runHistory: [run, ...prev.runHistory],
        dailyActivity: [updatedToday, ...otherDays].sort(
          (a, b) => b.dateEpochDay - a.dateEpochDay
        ),
      };
    });
  }, []);

  const handleDeleteRun = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      runHistory: prev.runHistory.filter((r) => r.id !== id),
    }));
  }, []);

  const handleAddExerciseToSession = async (exercise: Exercise) => {
    const defaultSets = await buildDefaultSets(
      exercise,
      data.workoutHistory,
      data.weightUnit
    );
    setData((prev) => {
      const current = prev.activeSession;
      if (current && current.exercises.some((e) => e.exercise.id === exercise.id)) {
        return prev;
      }
      const newEx: SessionExercise = {
        exercise,
        sets: defaultSets,
      };
      return {
        ...prev,
        activeSession: current
          ? { ...current, exercises: [...current.exercises, newEx] }
          : { startedAt: Date.now(), exercises: [newEx] },
      };
    });
    if (exercise.equipment === 'bodyweight') {
      setWorkoutMode('home');
    } else if (workoutMode !== 'gym') {
      setWorkoutMode('gym');
    }
    navigateToTab('workout');
  };

  const handleUpdateSet = (
    exerciseId: string,
    setIndex: number,
    patch: Partial<{ weight: number; reps: number; rpe: number; done: boolean }>
  ) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          exercises: prev.activeSession.exercises.map((ex) => {
            if (ex.exercise.id !== exerciseId) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) =>
                s.index === setIndex ? { ...s, ...patch } : s
              ),
            };
          }),
        },
      };
    });

    if (patch.done === true) {
      restTimer.start();
    }
  };

  const handleAddSet = (exerciseId: string) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          exercises: prev.activeSession.exercises.map((ex) => {
            if (ex.exercise.id !== exerciseId) return ex;
            const last = ex.sets[ex.sets.length - 1];
            const fallbackWeight =
              ex.exercise.equipment === 'bodyweight' ? 0 : 20;
            const nextSet: SetLog = {
              index: ex.sets.length + 1,
              weight: last?.weight ?? fallbackWeight,
              reps: last?.reps ?? ex.exercise.repRangeMin,
              rpe: last?.rpe ?? 8,
              done: false,
            };
            return { ...ex, sets: [...ex.sets, nextSet] };
          }),
        },
      };
    });
  };

  const handleUpdateExerciseNotes = (exerciseId: string, notes: string) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          exercises: prev.activeSession.exercises.map((ex) =>
            ex.exercise.id === exerciseId ? { ...ex, notes } : ex
          ),
        },
      };
    });
  };

  const handleRemoveExercise = (exerciseId: string) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      const remaining = prev.activeSession.exercises.filter(
        (ex) => ex.exercise.id !== exerciseId
      );
      return {
        ...prev,
        activeSession:
          remaining.length > 0
            ? { ...prev.activeSession, exercises: remaining }
            : null,
      };
    });
  };

  const handleFinishSession = (deloadActive: boolean): boolean => {
    const current = data.activeSession;
    if (!current) return false;

    const exercisesWithDone = current.exercises
      .map((ex) => {
        const trimmedNotes = ex.notes?.trim().slice(0, 300);
        return {
          exerciseId: ex.exercise.id,
          exerciseName: ex.exercise.name,
          muscle: ex.exercise.muscle,
          sets: ex.sets.filter((s) => s.done),
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        };
      })
      .filter((ex) => ex.sets.length > 0);

    if (exercisesWithDone.length === 0) return false;

    const totalVolumeKg = Number(
      exercisesWithDone
        .reduce(
          (sum, ex) =>
            sum +
            ex.sets.reduce(
              (sSum, s) =>
                sSum +
                Math.max(0, Number(s.weight) || 0) *
                  Math.max(0, Number(s.reps) || 0),
              0
            ),
          0
        )
        .toFixed(2)
    );

    const saved: SavedWorkoutSession = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: {
        ar:
          exercisesWithDone.length === 1
            ? exercisesWithDone[0].exerciseName.ar
            : `جلسة تمرين (${exercisesWithDone.length} تمارين)`,
        en:
          exercisesWithDone.length === 1
            ? exercisesWithDone[0].exerciseName.en
            : `Workout Session (${exercisesWithDone.length} exercises)`,
      },
      startedAt: current.startedAt,
      finishedAt: Date.now(),
      exercises: exercisesWithDone,
      totalVolumeKg,
      deloadActive,
    };

    setData((prev) => ({
      ...prev,
      workoutHistory: [saved, ...prev.workoutHistory],
      activeSession: null,
    }));
    if (
      account?.accountType === 'trainee' &&
      account.uid === activeStorageUid &&
      data.ownerUid === account.uid
    ) {
      if (!offlineSync.isOnline) {
        offlineSync.queueSessionSync(account.uid, account.coachId, saved);
      } else {
        void loadCoachService()
          .then(({ syncCompletedSession }) =>
            syncCompletedSession(account.uid, account.coachId, saved)
          )
          .catch((err) => {
            if (isOfflineOrNetworkError(err)) {
              offlineSync.queueSessionSync(account.uid, account.coachId, saved);
            } else {
              handleAsyncError(err);
            }
          });
      }
    }
    restTimer.reset();
    return true;
  };

  const handleDiscardSession = () => {
    setData((prev) => ({ ...prev, activeSession: null }));
  };

  const navItems: {
    key: TabKey;
    label: string;
    mobileLabel?: string;
    icon: typeof CalendarDays;
  }[] = [
    { key: 'today', label: t.tabs.today, icon: CalendarDays },
    { key: 'workout', label: t.tabs.workout, icon: Dumbbell },
    { key: 'catalog', label: t.tabs.catalog, icon: BookOpen },
    { key: 'profile', label: t.tabs.profile, icon: UserIcon },
    {
      key: 'coach',
      label: t.tabs.coach,
      mobileLabel: t.tabs.coachShort,
      icon: Users,
    },
  ];

  if (isApkAuthMode) {
    return (
      <Suspense fallback={<FullScreenRouteFallback />}>
        <ApkAuthScreen lang={lang} />
      </Suspense>
    );
  }

  if (appRoute === 'privacy') {
    return (
      <Suspense fallback={<FullScreenRouteFallback />}>
        <PrivacyPolicyPage
          lang={lang}
          theme={theme}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
          onBackToApp={openWebAppView}
          onNavigatePrivacy={openPrivacyPolicyView}
          onNavigateDeleteAccount={openDeleteAccountView}
          onOpenSupport={() => openSupportModal('other')}
        />
        {showSupportModal && (
          <Suspense fallback={null}>
            <SupportModal
              isOpen={showSupportModal}
              lang={lang}
              firebaseUser={firebaseUser}
              defaultCategory={supportCategory}
              onClose={() => setShowSupportModal(false)}
            />
          </Suspense>
        )}
      </Suspense>
    );
  }

  if (appRoute === 'delete-account') {
    return (
      <Suspense fallback={<FullScreenRouteFallback />}>
        <DeleteAccountPage
          lang={lang}
          theme={theme}
          firebaseUser={firebaseUser}
          account={account}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
          onBackToApp={openWebAppView}
          onNavigatePrivacy={openPrivacyPolicyView}
          onNavigateDeleteAccount={openDeleteAccountView}
          onSignIn={handleSignIn}
          onDeleteAccount={handleDeleteCloudAccount}
          onOpenSupport={() => openSupportModal('other')}
        />
        {showSupportModal && (
          <Suspense fallback={null}>
            <SupportModal
              isOpen={showSupportModal}
              lang={lang}
              firebaseUser={firebaseUser}
              defaultCategory={supportCategory}
              onClose={() => setShowSupportModal(false)}
            />
          </Suspense>
        )}
      </Suspense>
    );
  }

  if (appRoute === 'website' && !isNativeApk) {
    return (
      <Suspense fallback={<FullScreenRouteFallback />}>
        <DownloadWebsitePage
          lang={lang}
          theme={theme}
          defaultGender={data.profile?.gender ?? Gender.MALE}
          isModalOpen={Boolean(videoExercise || showSupportModal)}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
          onOpenWebApp={openWebAppView}
          onNavigateAppSection={(section) => {
            if (section === 'gym') {
              setWorkoutMode('gym');
              navigateToTab('workout');
            } else if (section === 'catalog') {
              navigateToTab('catalog');
            } else if (section === 'recipes') {
              setProfileSection('recipes');
              navigateToTab('profile');
            } else if (section === 'profile') {
              setProfileSection('calculator');
              navigateToTab('profile');
            } else if (section === 'weight_loss') {
              setWorkoutMode('weight_loss');
              navigateToTab('workout');
            } else if (section === 'home') {
              setWorkoutMode('home');
              navigateToTab('workout');
            } else if (section === 'rehab') {
              setWorkoutMode('rehab');
              navigateToTab('workout');
            } else if (section === 'running') {
              setWorkoutMode('run');
              navigateToTab('workout');
            } else if (section === 'assistant') {
              navigateToTab('today');
              setShowAssistant(true);
            } else {
              navigateToTab('today');
            }
          }}
          onOpenUpdates={() => {
            openWebAppView();
            setShowUpdateModal(true);
          }}
          onOpenProPlan={(plan) => {
            openWebAppView();
            openProModal(plan, plan === 'coach_monthly' ? 'checkout' : 'plans');
          }}
          onOpenPrivacyPolicy={openPrivacyPolicyView}
          onOpenDeleteAccount={openDeleteAccountView}
          onOpenSupport={() => openSupportModal('billing')}
          onPreview3DExercise={() => {
            void import('./domain/exerciseCatalog').then(({ EXERCISE_CATALOG }) => {
              const match =
                EXERCISE_CATALOG.find((ex) => ex.id === 'seated_forward_fold') ??
                EXERCISE_CATALOG[0];
              if (match) setVideoExercise(match);
            });
          }}
        />
        {showSupportModal && (
          <Suspense fallback={null}>
            <SupportModal
              isOpen={showSupportModal}
              lang={lang}
              firebaseUser={firebaseUser}
              defaultCategory={supportCategory}
              onClose={() => setShowSupportModal(false)}
            />
          </Suspense>
        )}
        {videoExercise && (
          <Suspense fallback={null}>
            <ExerciseVideoModal
              exercise={videoExercise}
              lang={lang}
              defaultGender={data.profile?.gender ?? Gender.MALE}
              onClose={() => setVideoExercise(null)}
            />
          </Suspense>
        )}
      </Suspense>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 dm-canvas text-slate-900 dark:text-slate-100">
      {/* Top Bar: 3-zone contract on desktop, compact 52px bar on mobile */}
      <header className="sticky top-0 z-30 h-14 border-b dm-nav">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => navigateToTab('today')}
            className="min-h-[44px] inline-flex items-center gap-1.5 sm:gap-2.5 min-w-0 text-[13px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50"
          >
            <picture aria-hidden="true" className="shrink-0">
              <source
                srcSet="/app-logo-xs.webp 64w, /app-logo-thumb.webp 128w"
                sizes="32px"
                type="image/webp"
              />
              <img
                src="/app-logo-xs.webp"
                alt=""
                aria-hidden="true"
                width={32}
                height={32}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl object-cover shrink-0 border border-white/70 dark:border-white/15 shadow-sm"
              />
            </picture>
            <span className="truncate">{t.appName}</span>
          </button>

          <nav className="hidden md:flex items-center gap-1 rounded-2xl p-1 border dm-well">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigateToTab(item.key)}
                  className={`pressable min-h-[36px] px-3.5 inline-flex items-center rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'lg-tab-active text-teal-800 dark:text-teal-200 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}
              className="pressable min-h-[44px] min-w-[44px] rounded-xl border dm-btn-secondary text-slate-700 dark:text-slate-200 flex items-center justify-center"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="pressable min-h-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-900 dark:bg-white/92 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>{t.nav.switchLang}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 scroll-pb-28 md:pb-24 ${isInputFocused ? 'pb-10' : 'pb-36'}`}>
        <OfflineSyncBanner
          lang={lang}
          isOnline={offlineSync.isOnline}
          pendingCount={offlineSync.pendingCount}
          isSyncing={offlineSync.isSyncing}
          justSyncedCount={offlineSync.justSyncedCount}
          catalogCached={offlineSync.catalogCached}
          historyCachedCount={offlineSync.historyCachedCount}
          onSyncNow={() => void offlineSync.triggerSync()}
        />
        {activeTab !== 'today' && smartReminders.activeAlert && (
          <div
            role="status"
            className="animate-card-enter fixed top-16 sm:top-20 inset-x-4 z-40 max-w-2xl mx-auto rounded-2xl border lg-alert-glass p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {smartReminders.activeAlert.type === 'water'
                  ? t.today.reminders.bannerWaterTitle
                  : t.today.reminders.bannerWorkoutTitle}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {smartReminders.activeAlert.type === 'water'
                  ? t.today.reminders.bannerWaterBody
                  : t.today.reminders.bannerWorkoutBody}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (smartReminders.activeAlert?.type === 'water') {
                    handleAddWater(250);
                  } else {
                    navigateToTab('workout');
                  }
                  smartReminders.dismissAlert();
                }}
                className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold whitespace-nowrap"
              >
                {smartReminders.activeAlert.type === 'water'
                  ? t.today.reminders.bannerWaterAction
                  : t.today.reminders.bannerWorkoutAction}
              </button>
              <button
                type="button"
                onClick={smartReminders.dismissAlert}
                className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white"
              >
                {t.today.reminders.dismissBtn}
              </button>
            </div>
          </div>
        )}
        <div key={activeTab} className={hasAnimatedTab ? 'animate-view-enter' : undefined}>
        <Suspense fallback={<AppChunkFallback />}>
        {activeTab === 'today' && (
          <TodayTab
            lang={lang}
            weightUnit={weightUnit}
            planTier={planTier}
            subscription={data.subscription}
            onChangeWeightUnit={handleChangeWeightUnit}
            todayEpochDay={todayEpochDay}
            profile={data.profile}
            meals={data.meals}
            weights={data.weights}
            workoutHistory={data.workoutHistory}
            runHistory={data.runHistory}
            recoveryCheckIns={data.recoveryCheckIns}
            dailyActivity={data.dailyActivity}
            dailyStepsGoal={data.dailyStepsGoal}
            isNativeBridgeAvailable={androidHealthBridge.isNativeBridgeAvailable}
            onRequestNativeSync={androidHealthBridge.requestNativeSync}
            onUpdateStepsGoal={(goal) =>
              setData((prev) => ({
                ...prev,
                dailyStepsGoal: Math.min(30000, Math.max(2000, goal)),
              }))
            }
            onSaveTodayActivity={handleSaveTodayActivity}
            onImportHealthRecords={handleImportHealthRecords}
            weeklyGoal={data.weeklyWorkoutGoal}
            onUpdateWeeklyGoal={(goal) =>
              setData((prev) => ({
                ...prev,
                weeklyWorkoutGoal: Math.min(7, Math.max(1, goal)),
              }))
            }
            onSaveRecoveryCheckIn={handleSaveRecoveryCheckIn}
            onAddMeal={handleAddMeal}
            onUpdateMeal={handleUpdateMeal}
            onDeleteMeal={handleDeleteMeal}
            onLogWeight={handleLogWeight}
            onNavigateToProfile={() => {
              setProfileSection('calculator');
              navigateToTab('profile');
            }}
            onNavigateToWorkout={() => navigateToTab('workout')}
            onNavigateToCatalog={() => navigateToTab('catalog')}
            onNavigateToHomeWorkouts={() => {
              setWorkoutMode('home');
              navigateToTab('workout');
            }}
            onNavigateToWeightLoss={() => {
              setWorkoutMode('weight_loss');
              navigateToTab('workout');
            }}
            onNavigateToRehab={() => {
              setWorkoutMode('rehab');
              navigateToTab('workout');
            }}
            onNavigateToRecipes={() => {
              setProfileSection('recipes');
              navigateToTab('profile');
            }}
            onNavigateToNutritionGuide={() => {
              setProfileSection('guide');
              navigateToTab('profile');
            }}
            onNavigateToRunTracker={() => {
              setWorkoutMode('run');
              navigateToTab('workout');
            }}
            waterIntake={data.waterIntake}
            dailyWaterGoalMl={data.dailyWaterGoalMl}
            onAddWater={handleAddWater}
            onResetWater={handleResetWater}
            onUpdateWaterGoal={handleUpdateWaterGoal}
            reminderSettings={data.reminderSettings}
            notificationPermission={smartReminders.notificationPermission}
            activeReminderAlert={smartReminders.activeAlert}
            onUpdateReminderSettings={handleUpdateReminderSettings}
            onRequestReminderNotifications={
              smartReminders.requestNotificationPermission
            }
            onTestReminder={smartReminders.testReminder}
            onDismissReminderAlert={smartReminders.dismissAlert}
            onOpenAssistant={() => setShowAssistant(true)}
            onOpenUpdates={() => setShowUpdateModal(true)}
            onOpenSupport={() => openSupportModal('billing')}
            onOpenProModal={() => openProModal()}
          />
        )}

        {activeTab === 'workout' && (
          <WorkoutTab
            lang={lang}
            weightUnit={weightUnit}
            onChangeWeightUnit={handleChangeWeightUnit}
            workoutMode={workoutMode}
            onChangeWorkoutMode={setWorkoutMode}
            bodyWeightKg={data.profile?.weightKg ?? 72}
            runHistory={data.runHistory}
            onSaveRun={handleSaveRun}
            onDeleteRun={handleDeleteRun}
            activeSession={data.activeSession}
            workoutHistory={data.workoutHistory}
            restTimerNode={
              <Suspense fallback={null}>
                <RestTimerBar
                  lang={lang}
                  durationSec={restTimer.durationSec}
                  remainingSec={restTimer.remainingSec}
                  isRunning={restTimer.isRunning}
                  isPaused={restTimer.isPaused}
                  justFinished={restTimer.justFinished}
                  notificationPermission={restTimer.notificationPermission}
                  onStart={restTimer.start}
                  onPause={restTimer.pause}
                  onReset={restTimer.reset}
                  onAdjust={restTimer.adjust}
                  onRequestNotifications={restTimer.requestNotificationPermission}
                />
              </Suspense>
            }
            onStartTemplate={handleStartTemplate}
            onUpdateSet={handleUpdateSet}
            onAddSet={handleAddSet}
            onUpdateExerciseNotes={handleUpdateExerciseNotes}
            onRemoveExercise={handleRemoveExercise}
            onFinishSession={handleFinishSession}
            onDiscardSession={handleDiscardSession}
            onBrowseCatalog={() => navigateToTab('catalog')}
            onWatchVideo={setVideoExercise}
            defaultGender={data.profile?.gender ?? Gender.MALE}
          />
        )}

        {activeTab === 'catalog' && (
          <CatalogTab
            lang={lang}
            planTier={planTier}
            activeExerciseIds={
              data.activeSession?.exercises.map((e) => e.exercise.id) ?? []
            }
            onAddExercise={handleAddExerciseToSession}
            onStartHomeTemplate={handleStartHomeTemplateFromCatalog}
            onWatchVideo={setVideoExercise}
            onOpenProModal={() => openProModal()}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            lang={lang}
            weightUnit={weightUnit}
            onChangeWeightUnit={handleChangeWeightUnit}
            profile={data.profile}
            onSaveProfile={handleSaveProfile}
            activeSection={profileSection}
            onChangeSection={setProfileSection}
            onLogRecipeAsMeal={handleAddMeal}
          />
        )}

        {activeTab === 'coach' && (
          <CoachTab
            lang={lang}
            weightUnit={weightUnit}
            planTier={planTier}
            firebaseUser={firebaseUser}
            authLoading={authLoading}
            accountLoading={accountLoading}
            account={account}
            accountLoadError={accountLoadError}
            onRetryLoadAccount={() => setAccountRetryNonce((n) => n + 1)}
            redirectAuthError={redirectAuthError}
            cloudError={cloudError}
            onDismissCloudError={() => setCloudError(null)}
            initialProgressPayload={progressPayload}
            onSignIn={handleSignIn}
            onSignInRedirect={handleSignInRedirect}
            onSignOut={handleSignOut}
            onAccountCreated={(acc) => {
              if (acc.accountType === 'trainee') {
                lastSyncedSnapshotRef.current = JSON.stringify({
                  coachId: acc.coachId,
                  displayName: acc.displayName,
                  payload: progressPayload,
                });
              }
              setCloudError(null);
              setAccountLoadError(null);
              setAccount(acc);
              setAccountLoading(false);
            }}
            onOpenCoachCheckout={() => openProModal('coach_monthly', 'checkout')}
            onDeleteAccount={() => handleDeleteCloudAccount(false)}
            onError={handleAsyncError}
          />
        )}
        </Suspense>
        </div>
        <footer className="cv-auto-sm mt-10 pt-5 border-t border-slate-200/70 dm-divider flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span>{t.website.footerCopyright}</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                openPrivacyPolicyView();
              }}
              className="min-h-[44px] px-2 inline-flex items-center font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 hover:underline"
            >
              {t.website.privacyPolicyLink}
            </a>
            <a
              href="/delete-account"
              onClick={(e) => {
                e.preventDefault();
                openDeleteAccountView();
              }}
              className="min-h-[44px] px-2 inline-flex items-center font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:underline"
            >
              {t.website.deleteAccountLink}
            </a>
            <button
              type="button"
              onClick={() => openSupportModal('billing')}
              className="min-h-[44px] px-2 inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300 hover:underline"
            >
              <Headphones className="w-3.5 h-3.5 shrink-0" />
              <span>{t.support.footerBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowUpdateModal(true)}
              className="min-h-[44px] px-2 inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300 hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>{t.updates.checkBtn}</span>
            </button>
            {!isNativeApk && (
              <a
                href="/download"
                onClick={(e) => {
                  e.preventDefault();
                  openWebsiteView();
                }}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300 hover:underline"
              >
                <span>{t.nav.officialWebsite}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}
          </div>
        </footer>
      </main>

      {/* Floating Mobile Liquid Glass Dock (hidden while typing on small screens so keyboard never pushes it over buttons) */}
      <nav
        aria-label="Primary"
        className={`md:hidden fixed inset-x-3 bottom-[max(0.65rem,env(safe-area-inset-bottom))] z-40 min-h-[60px] rounded-[1.5rem] border dm-nav-bottom grid grid-cols-5 items-center gap-1 p-1.5 transition-transform duration-150 ${
          isInputFocused ? 'translate-y-[140%] pointer-events-none' : 'translate-y-0'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigateToTab(item.key)}
              className={`pressable min-h-[48px] rounded-[1.1rem] px-1 flex flex-col items-center justify-center gap-0.5 transition-all ${
                active
                  ? 'lg-tab-active text-teal-800 dark:text-teal-200'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/30 dark:hover:bg-white/5'
              }`}
            >
              <Icon
                className={`w-5 h-5 transition-transform duration-200 ${
                  active ? 'scale-105' : ''
                }`}
              />
              <span className="text-[10px] font-semibold whitespace-nowrap leading-tight">
                {item.mobileLabel ?? item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {videoExercise && (
        <Suspense fallback={null}>
          <ExerciseVideoModal
            exercise={videoExercise}
            lang={lang}
            defaultGender={data.profile?.gender ?? Gender.MALE}
            onClose={() => setVideoExercise(null)}
          />
        </Suspense>
      )}

      {showProModal && (
        <Suspense fallback={null}>
          <ProMembershipModal
            isOpen={showProModal}
            lang={lang}
            planTier={planTier}
            subscription={data.subscription}
            initialPlan={proModalConfig.initialPlan}
            initialStep={proModalConfig.initialStep}
            defaultEmail={firebaseUser?.email ?? undefined}
            firebaseUser={firebaseUser}
            onSignIn={handleSignIn}
            onOpenSupport={(cat) => openSupportModal(cat ?? 'billing')}
            weightUnit={weightUnit}
            workoutHistory={data.workoutHistory}
            meals={data.meals}
            onActivateSubscription={handleActivateSubscription}
            onDowngradeToFree={handleDowngradeToFree}
            onClose={() => setShowProModal(false)}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <SmartAssistantDrawer
          lang={lang}
          isOpen={showAssistant}
          firebaseUser={firebaseUser}
          hiddenWhenTyping={isInputFocused}
          onSignIn={handleSignIn}
          onOpen={() => setShowAssistant(true)}
          onClose={() => setShowAssistant(false)}
        />
      </Suspense>

      {showUpdateModal && (
        <Suspense fallback={null}>
          <AppUpdateModal
            isOpen={showUpdateModal}
            lang={lang}
            isNativeApk={isNativeApk}
            firebaseUser={firebaseUser}
            onClose={() => setShowUpdateModal(false)}
          />
        </Suspense>
      )}

      {showSupportModal && (
        <Suspense fallback={null}>
          <SupportModal
            isOpen={showSupportModal}
            lang={lang}
            firebaseUser={firebaseUser}
            defaultCategory={supportCategory}
            onClose={() => setShowSupportModal(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

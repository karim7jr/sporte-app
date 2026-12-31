import { Suspense, useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ensureLanguageStrings } from '../domain/i18n';
import { Language, ThemeMode } from '../domain/types';
import type { UserAccount } from '../firebase/coachService';
import { clearAllLocalAppData } from '../storage/fitnessStore';
import { DeleteAccountPage, PrivacyPolicyPage } from './CompliancePages';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const LazyWebApp = lazyWithRetry(() => import('../App'));
const LazySupportModal = lazyWithRetry(() =>
  import('./SupportModal').then((m) => ({ default: m.SupportModal }))
);

const PRIMARY_STORAGE_KEY = 'strength_fitness_app_data_v1';
const LEGACY_STORAGE_KEY = 'qowafit_app_data_v1';
const UI_PREFS_KEY = 'strength_fitness_ui_prefs_v1';

function readInitialPrefs(): { lang: Language; theme: ThemeMode } {
  try {
    const prefsRaw = localStorage.getItem(UI_PREFS_KEY);
    if (prefsRaw) {
      const parsed = JSON.parse(prefsRaw) as { language?: unknown; theme?: unknown };
      return {
        lang: parsed?.language === 'en' ? 'en' : 'ar',
        theme: parsed?.theme === 'dark' ? 'dark' : 'light',
      };
    }
    const raw =
      localStorage.getItem(PRIMARY_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { language?: unknown; theme?: unknown };
      return {
        lang: parsed?.language === 'en' ? 'en' : 'ar',
        theme: parsed?.theme === 'dark' ? 'dark' : 'light',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { lang: 'ar', theme: 'light' };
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

export function CompliancePortalShell({
  initialPage,
}: {
  initialPage: 'privacy' | 'delete-account';
}) {
  const [prefs, setPrefs] = useState(readInitialPrefs);
  const [page, setPage] = useState<'privacy' | 'delete-account' | 'app'>(initialPage);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [showSupport, setShowSupport] = useState(false);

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
    if (page !== 'delete-account') return;
    let unsub: (() => void) | undefined;
    let cancelled = false;
    void Promise.all([
      import('firebase/auth'),
      import('../firebase/firebaseAuth'),
      import('../firebase/coachService'),
    ]).then(([{ onAuthStateChanged }, { auth }, { fetchUserAccount }]) => {
      if (cancelled) return;
      unsub = onAuthStateChanged(auth, (user) => {
        setFirebaseUser(user);
        if (user) {
          void fetchUserAccount(user.uid).then((acc) => {
            if (!cancelled) setAccount(acc);
          }).catch(() => {});
        } else {
          setAccount(null);
        }
      });
    }).catch(() => {});
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [page]);

  const toggleLanguage = async () => {
    const nextLang: Language = lang === 'ar' ? 'en' : 'ar';
    await ensureLanguageStrings(nextLang);
    persistPref({ language: nextLang });
    setPrefs((prev) => ({ ...prev, lang: nextLang }));
  };

  const toggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'light' ? 'dark' : 'light';
    persistPref({ theme: nextTheme });
    setPrefs((prev) => ({ ...prev, theme: nextTheme }));
  };

  const backToApp = () => {
    window.history.pushState({}, '', '/');
    setPage('app');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSignIn = useCallback(async () => {
    const [{ signInWithPopup }, { auth, googleProvider }] = await Promise.all([
      import('firebase/auth'),
      import('../firebase/firebaseAuth'),
    ]);
    await signInWithPopup(auth, googleProvider);
  }, []);

  const handleDeleteAccount = useCallback(
    async (wipeLocalData = false) => {
      const [{ auth }, { deleteOwnAccountAndCloudData }] = await Promise.all([
        import('../firebase/firebaseAuth'),
        import('../firebase/coachService'),
      ]);
      const currentUser = auth.currentUser ?? firebaseUser;
      if (!currentUser) {
        throw new Error('No authenticated account found.');
      }
      await deleteOwnAccountAndCloudData(currentUser, account);
      setAccount(null);
      setFirebaseUser(null);
      if (wipeLocalData) {
        clearAllLocalAppData(currentUser.uid);
      }
    },
    [firebaseUser, account]
  );

  if (page === 'app') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 dm-canvas" />}>
        <LazyWebApp />
      </Suspense>
    );
  }

  return (
    <>
      {page === 'privacy' ? (
        <PrivacyPolicyPage
          lang={lang}
          theme={theme}
          onToggleLanguage={() => void toggleLanguage()}
          onToggleTheme={toggleTheme}
          onBackToApp={backToApp}
          onNavigatePrivacy={() => {
            window.history.pushState({}, '', '/privacy-policy');
            setPage('privacy');
          }}
          onNavigateDeleteAccount={() => {
            window.history.pushState({}, '', '/delete-account');
            setPage('delete-account');
          }}
          onOpenSupport={() => setShowSupport(true)}
        />
      ) : (
        <DeleteAccountPage
          lang={lang}
          theme={theme}
          firebaseUser={firebaseUser}
          account={account}
          onToggleLanguage={() => void toggleLanguage()}
          onToggleTheme={toggleTheme}
          onBackToApp={backToApp}
          onNavigatePrivacy={() => {
            window.history.pushState({}, '', '/privacy-policy');
            setPage('privacy');
          }}
          onNavigateDeleteAccount={() => {
            window.history.pushState({}, '', '/delete-account');
            setPage('delete-account');
          }}
          onSignIn={handleSignIn}
          onDeleteAccount={handleDeleteAccount}
          onOpenSupport={() => setShowSupport(true)}
        />
      )}
      {showSupport && (
        <Suspense fallback={null}>
          <LazySupportModal
            isOpen={showSupport}
            lang={lang}
            firebaseUser={firebaseUser}
            defaultCategory="other"
            onClose={() => setShowSupport(false)}
          />
        </Suspense>
      )}
    </>
  );
}

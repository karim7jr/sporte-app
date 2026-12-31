import { FormEvent, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Crown,
  Dumbbell,
  ExternalLink,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { isCoachPlan } from '../domain/monetization';
import { Language, PlanTier, WeightUnit } from '../domain/types';
import {
  clearFormDraft,
  loadFormDraft,
  normalizeDigits,
  saveFormDraft,
} from '../utils/digits';
import { isRunningInsideNativeApk } from '../hooks/usePWAInstall';
import {
  getAuthErrorCode,
  getFriendlyAuthError,
} from '../firebase/authMessages';
import {
  AccountType,
  createAccount,
  TraineeProgressDoc,
  UserAccount,
} from '../firebase/coachService';
import { AccountDangerSection } from './coach/AccountDangerSection';
import { CloudErrorBanner } from './coach/CloudErrorBanner';
import { CoachDashboardView } from './coach/CoachDashboardView';
import { CoachSubscriptionGate } from './coach/CoachSubscriptionGate';
import { TraineeAccountView } from './coach/TraineeAccountView';

const COACH_SIGNUP_DRAFT_KEY = 'sf_coach_signup_draft_v1';

interface CoachTabProps {
  lang: Language;
  weightUnit: WeightUnit;
  planTier: PlanTier;
  firebaseUser: User | null;
  authLoading: boolean;
  accountLoading: boolean;
  account: UserAccount | null;
  accountLoadError?: unknown;
  onRetryLoadAccount?: () => void;
  redirectAuthError?: unknown;
  cloudError?: string | null;
  onDismissCloudError?: () => void;
  initialProgressPayload: Omit<
    TraineeProgressDoc,
    'traineeId' | 'coachId' | 'displayName'
  >;
  onSignIn: () => Promise<void>;
  onSignInRedirect?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onAccountCreated: (acc: UserAccount) => void;
  onOpenCoachCheckout: () => void;
  onDeleteAccount: () => Promise<void>;
  onError: (err: unknown) => void;
}

export function CoachTab({
  lang,
  weightUnit,
  planTier,
  firebaseUser,
  authLoading,
  accountLoading,
  account,
  accountLoadError,
  onRetryLoadAccount,
  redirectAuthError,
  cloudError,
  onDismissCloudError,
  initialProgressPayload,
  onSignIn,
  onSignInRedirect,
  onSignOut,
  onAccountCreated,
  onOpenCoachCheckout,
  onDeleteAccount,
  onError,
}: CoachTabProps) {
  const t = getStrings(lang).coach;

  const initialSignupDraftRef = useRef<{
    displayName?: string;
    selectedRole?: AccountType;
  } | null>(loadFormDraft(COACH_SIGNUP_DRAFT_KEY));
  const [selectedRole, setSelectedRole] = useState<AccountType>(
    initialSignupDraftRef.current?.selectedRole === 'coach' ? 'coach' : 'trainee'
  );
  const [displayName, setDisplayName] = useState(
    initialSignupDraftRef.current?.displayName ||
      firebaseUser?.displayName ||
      firebaseUser?.email?.split('@')[0] ||
      ''
  );
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const creatingRef = useRef(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const isInIframe =
    typeof window !== 'undefined' && window.self !== window.top;
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true);
  const isNativeApk = isRunningInsideNativeApk();
  const coachTabExternalUrl = (() => {
    if (typeof window === 'undefined') return '/?tab=coach';
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('tab', 'coach');
    return nextUrl.toString();
  })();

  useEffect(() => {
    if (account) return;
    if (displayName || selectedRole === 'coach') {
      saveFormDraft(COACH_SIGNUP_DRAFT_KEY, { displayName, selectedRole });
    }
  }, [account, displayName, selectedRole]);

  useEffect(() => {
    if (initialSignupDraftRef.current?.displayName) return;
    const fallbackName =
      firebaseUser?.displayName ||
      firebaseUser?.email?.split('@')[0] ||
      '';
    setDisplayName((curr) => curr || fallbackName);
  }, [firebaseUser?.uid, firebaseUser?.displayName, firebaseUser?.email]);

  useEffect(() => {
    setAuthError(null);
    setShowRedirectFallback(false);
    setIsSigningIn(false);
  }, [firebaseUser?.uid, account?.uid]);

  useEffect(() => {
    if (redirectAuthError) {
      setIsSigningIn(false);
      setAuthError(getFriendlyAuthError(redirectAuthError, t.errors, 'signin'));
    }
  }, [redirectAuthError, t.errors]);

  useEffect(() => {
    if (!isNativeApk || typeof window === 'undefined') return;
    const handleCancelled = () => {
      setIsSigningIn((prev) => {
        if (prev) {
          setAuthError(t.nativeApkCancelled);
        }
        return false;
      });
    };
    window.addEventListener('strength-fitness-native-auth-cancelled', handleCancelled);
    window.addEventListener('azmfit-native-auth-cancelled', handleCancelled);
    return () => {
      window.removeEventListener('strength-fitness-native-auth-cancelled', handleCancelled);
      window.removeEventListener('azmfit-native-auth-cancelled', handleCancelled);
    };
  }, [isNativeApk, t.nativeApkCancelled]);

  const hasActiveCoachSubscription = isCoachPlan(planTier);

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || isCreating || creatingRef.current) return;
    if (!firebaseUser.emailVerified) {
      setAuthError(t.errors.emailNotVerified);
      return;
    }
    const cleanName = displayName.trim();
    if (!cleanName) {
      setDisplayNameError(t.displayNameErrorEmpty);
      return;
    }
    setDisplayNameError(null);
    if (selectedRole === 'coach' && !hasActiveCoachSubscription) {
      onOpenCoachCheckout();
      return;
    }
    creatingRef.current = true;
    setIsCreating(true);
    setAuthError(null);
    try {
      const created = await createAccount(
        firebaseUser,
        selectedRole,
        cleanName,
        initialProgressPayload
      );
      clearFormDraft(COACH_SIGNUP_DRAFT_KEY);
      onAccountCreated(created);
    } catch (err) {
      setAuthError(getFriendlyAuthError(err, t.errors, 'create'));
    } finally {
      creatingRef.current = false;
      setIsCreating(false);
    }
  };

  if (authLoading || (firebaseUser && accountLoading && !account)) {
    return (
      <div
        aria-busy="true"
        aria-label={t.checkingAccount}
        className="space-y-6 animate-pulse"
      >
        <div className="h-7 w-52 rounded-lg bg-slate-200 dark:bg-slate-700" />
        <div className="rounded-2xl border border-slate-200 bg-white dm-card p-6 sm:p-8 space-y-6">
          <div className="space-y-2 max-w-2xl">
            <div className="h-5 w-60 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-4 w-full max-w-xl rounded bg-slate-200/80 dark:bg-slate-800" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 p-5 bg-slate-50/70 dm-block space-y-2.5">
              <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-3.5 w-full rounded bg-slate-200/80 dark:bg-slate-800" />
              <div className="h-3.5 w-4/5 rounded bg-slate-200/80 dark:bg-slate-800" />
            </div>
            <div className="rounded-xl border border-slate-200 p-5 bg-slate-50/70 dm-block space-y-2.5">
              <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-3.5 w-full rounded bg-slate-200/80 dark:bg-slate-800" />
              <div className="h-3.5 w-4/5 rounded bg-slate-200/80 dark:bg-slate-800" />
            </div>
          </div>
          <div className="h-12 w-56 rounded-xl bg-slate-200 dark:bg-slate-700" />
        </div>
      </div>
    );
  }

  // 1. Not signed in
  if (!firebaseUser) {
    return (
      <div className="space-y-6">
        <CloudErrorBanner
          error={cloudError}
          dismissLabel={t.errors.dismissError}
          onDismiss={onDismissCloudError}
        />

        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
          {t.sectionTitle}
        </h2>

        <section className="rounded-2xl border border-slate-200 bg-white dm-card p-6 sm:p-8 space-y-6">
          <div className="max-w-2xl space-y-2">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {t.signInTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.signInSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 p-5 bg-slate-50/70 dm-block space-y-2">
              <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300 font-semibold text-sm">
                <Dumbbell className="w-4 h-4" />
                <span>{t.traineeCardTitle}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.traineeCardDesc}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-5 bg-slate-50/70 dm-block space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300 font-semibold text-sm">
                  <Users className="w-4 h-4" />
                  <span>{t.coachCardTitle}</span>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  <Crown className="w-3 h-3 shrink-0" />
                  <span>{t.coachSubBadge}</span>
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.coachCardDesc}
              </p>
            </div>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {isNativeApk ? (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => {
                  if (isSigningIn) return;
                  setAuthError(null);
                  setIsSigningIn(true);
                  const bridge = (
                    window as unknown as {
                      AzmFitAndroid?: {
                        startGoogleSignIn?: () => void;
                        openCoachSyncInChrome?: () => void;
                      };
                    }
                  ).AzmFitAndroid;
                  if (typeof bridge?.startGoogleSignIn === 'function') {
                    bridge.startGoogleSignIn();
                  } else {
                    setIsSigningIn(false);
                    bridge?.openCoachSyncInChrome?.();
                  }
                }}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>
                  {isSigningIn ? t.nativeApkWaiting : t.nativeApkOpenChromeBtn}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={async () => {
                    if (isSigningIn) return;
                    setAuthError(null);
                    setShowRedirectFallback(false);
                    setIsSigningIn(true);
                    let redirecting = false;

                    try {
                      await onSignIn();
                    } catch (err) {
                      const code = getAuthErrorCode(err);
                      const shouldAutoRedirect =
                        !isInIframe &&
                        !isStandalone &&
                        Boolean(onSignInRedirect) &&
                        (code === 'auth/popup-blocked' ||
                          code === 'auth/operation-not-supported-in-this-environment' ||
                          code === 'auth/web-storage-unsupported');

                      if (shouldAutoRedirect && onSignInRedirect) {
                        try {
                          redirecting = true;
                          await onSignInRedirect();
                          return;
                        } catch (redirectErr) {
                          redirecting = false;
                          setShowRedirectFallback(true);
                          setAuthError(
                            getFriendlyAuthError(redirectErr, t.errors, 'signin')
                          );
                          return;
                        }
                      }

                      if (!isInIframe && onSignInRedirect) {
                        setShowRedirectFallback(true);
                      }
                      setAuthError(getFriendlyAuthError(err, t.errors, 'signin'));
                    } finally {
                      if (!redirecting) {
                        setIsSigningIn(false);
                      }
                    }
                  }}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{t.signInWithGoogle}</span>
                </button>

                {showRedirectFallback && !isInIframe && onSignInRedirect && (
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={async () => {
                      setAuthError(null);
                      setIsSigningIn(true);
                      try {
                        await onSignInRedirect();
                      } catch (err) {
                        setAuthError(getFriendlyAuthError(err, t.errors, 'signin'));
                        setIsSigningIn(false);
                      }
                    }}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>{t.tryRedirectSignInBtn}</span>
                  </button>
                )}

                {(isInIframe || authError) && typeof window !== 'undefined' && (
                  <a
                    href={coachTabExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>{t.openInNewTabBtn}</span>
                  </a>
                )}
              </>
            )}
          </div>

          {isNativeApk ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.nativeApkSignInHint}
            </p>
          ) : (
            isInIframe && (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.iframeSignInHint}
              </p>
            )
          )}
        </section>
      </div>
    );
  }

  // 2a. Signed in, but cloud account lookup failed (offline or network error)
  if (!account && accountLoadError) {
    return (
      <div className="space-y-6">
        <CloudErrorBanner
          error={cloudError}
          dismissLabel={t.errors.dismissError}
          onDismiss={onDismissCloudError}
        />

        <div className="rounded-2xl border border-slate-200 bg-white dm-card p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-2.5 text-sm font-medium text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p>{t.accountLoadError}</p>
              {firebaseUser.email && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.signedInAs(firebaseUser.email)}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {onRetryLoadAccount && (
              <button
                type="button"
                onClick={onRetryLoadAccount}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
              >
                {t.errors.retryBtn}
              </button>
            )}
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.switchAccount}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2b. Signed in with Google, needs to choose Coach vs Trainee account type
  if (!account) {
    return (
      <div className="space-y-6">
        <CloudErrorBanner
          error={cloudError}
          dismissLabel={t.errors.dismissError}
          onDismiss={onDismissCloudError}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
              {t.chooseRoleTitle}
            </h2>
            {firebaseUser.email && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.signedInAs(firebaseUser.email)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.switchAccount}</span>
          </button>
        </div>

        <form
          onSubmit={handleCreateAccount}
          noValidate
          className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5"
        >
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t.chooseRoleSubtitle}
          </p>

          <div>
            <label
              htmlFor="coach-display-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {t.displayNameLabel}
            </label>
            <input
              id="coach-display-name"
              type="text"
              maxLength={80}
              value={displayName}
              aria-invalid={Boolean(displayNameError)}
              aria-describedby={displayNameError ? 'coach-display-name-err' : undefined}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (displayNameError) setDisplayNameError(null);
              }}
              placeholder={t.displayNamePlaceholder}
              className={`w-full max-w-md min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                displayNameError ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
              }`}
            />
            {displayNameError && (
              <p
                id="coach-display-name-err"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {displayNameError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setSelectedRole('trainee')}
              className={`text-start rounded-xl border p-5 transition-colors space-y-1.5 ${
                selectedRole === 'trainee'
                  ? 'border-teal-500 bg-teal-50/70 dark:bg-[#10252b]'
                  : 'border-slate-200 hover:bg-slate-50 dm-block-interactive'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.traineeCardTitle}
                </span>
                {selectedRole === 'trainee' && (
                  <Check className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.traineeCardDesc}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedRole('coach')}
              className={`text-start rounded-xl border p-5 transition-colors space-y-2 ${
                selectedRole === 'coach'
                  ? 'border-amber-500 bg-amber-50/60 dark:bg-[#231d12]'
                  : 'border-slate-200 hover:bg-slate-50 dm-block-interactive'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.coachCardTitle}
                </span>
                {selectedRole === 'coach' && (
                  <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                <Crown className="w-3 h-3 shrink-0" />
                <span>{t.coachSubBadge}</span>
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.coachCardDesc}
              </p>
            </button>
          </div>

          {selectedRole === 'coach' && !hasActiveCoachSubscription && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-[#221b10] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                  <Crown className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>{t.coachSubRequiredTitle}</span>
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed">
                  {t.coachSubRequiredDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCoachCheckout}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>{t.coachSubActivateBtn}</span>
              </button>
            </div>
          )}

          {selectedRole === 'coach' && hasActiveCoachSubscription && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-[#10252b] px-4 py-3 flex items-center gap-2 text-xs font-semibold text-teal-800 dark:text-teal-200">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{t.coachSubActiveHint}</span>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isCreating}
            className={`min-h-[48px] px-6 py-3 rounded-xl text-white text-sm font-semibold transition-colors disabled:opacity-60 inline-flex items-center gap-2 ${
              selectedRole === 'coach' && !hasActiveCoachSubscription
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-teal-600 hover:bg-teal-700'
            }`}
          >
            {selectedRole === 'coach' && !hasActiveCoachSubscription && (
              <Crown className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isCreating
                ? t.creatingAccount
                : selectedRole === 'coach' && !hasActiveCoachSubscription
                ? t.coachSubActivateBtn
                : t.createAccountBtn}
            </span>
          </button>
        </form>
      </div>
    );
  }

  // 3. Signed in as Trainee
  if (account.accountType === 'trainee') {
    return (
      <TraineeAccountView
        lang={lang}
        account={account}
        cloudError={cloudError}
        onDismissCloudError={onDismissCloudError}
        onSignOut={onSignOut}
        onDeleteAccount={onDeleteAccount}
        onError={onError}
      />
    );
  }

  // 4. Signed in as Coach — requires active Coach Pro ($4.49/month) subscription
  if (!hasActiveCoachSubscription) {
    return (
      <CoachSubscriptionGate
        lang={lang}
        account={account}
        cloudError={cloudError}
        onDismissCloudError={onDismissCloudError}
        onSignOut={onSignOut}
        onOpenCoachCheckout={onOpenCoachCheckout}
        onDeleteAccount={onDeleteAccount}
        onError={onError}
      />
    );
  }

  return (
    <CoachDashboardView
      lang={lang}
      weightUnit={weightUnit}
      account={account}
      cloudError={cloudError}
      onDismissCloudError={onDismissCloudError}
      onSignOut={onSignOut}
      onDeleteAccount={onDeleteAccount}
      onError={onError}
    />
  );
}


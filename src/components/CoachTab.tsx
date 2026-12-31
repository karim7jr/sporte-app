import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  ClipboardCheck,
  Copy,
  Crown,
  Dumbbell,
  ExternalLink,
  Flame,
  Link2,
  LogIn,
  LogOut,
  MessageSquare,
  Minus,
  Plus,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { isCoachPlan } from '../domain/monetization';
import { formatEpochDay, getLocalEpochDay } from '../domain/nutrition';
import { Language, PlanTier, WeightUnit } from '../domain/types';
import {
  clearFormDraft,
  loadFormDraft,
  normalizeDigits,
  saveFormDraft,
} from '../utils/digits';

const COACH_SIGNUP_DRAFT_KEY = 'sf_coach_signup_draft_v1';
const COACH_NOTE_DRAFT_PREFIX = 'sf_coach_note_draft_v1_';
import { isRunningInsideNativeApk } from '../hooks/usePWAInstall';
import {
  formatWeightNumber,
  getUnitLabel,
  toDisplayVolume,
} from '../domain/units';
import {
  getAuthErrorCode,
  getFriendlyAuthError,
} from '../firebase/authMessages';
import {
  AccountType,
  CoachNoteDoc,
  createAccount,
  deleteCoachNote,
  fetchMoreCoachNotes,
  fetchMoreCoachTrainees,
  fetchMoreTraineeSessions,
  linkTraineeToCoach,
  sendCoachNote,
  subscribeCoachNotes,
  subscribeCoachTrainees,
  subscribeTraineeSessions,
  TraineeProgressDoc,
  TraineeSessionDoc,
  unlinkTraineeFromCoach,
  updateTraineeWeeklyGoalByCoach,
  UserAccount,
} from '../firebase/coachService';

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

function CoachSubscriptionGate({
  lang,
  account,
  cloudError,
  onDismissCloudError,
  onSignOut,
  onOpenCoachCheckout,
  onDeleteAccount,
  onError,
}: {
  lang: Language;
  account: UserAccount;
  cloudError?: string | null;
  onDismissCloudError?: () => void;
  onSignOut: () => Promise<void>;
  onOpenCoachCheckout: () => void;
  onDeleteAccount: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const t = getStrings(lang).coach;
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
            {account.displayName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.accountBadgeCoach}
          </p>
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

      <section className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-white dm-card p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <span className="inline-block px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              {t.coachSubBadge}
            </span>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {t.coachSubRequiredTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              {t.coachSubRequiredDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenCoachCheckout}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <Crown className="w-4 h-4 shrink-0" />
            <span>{t.coachSubActivateBtn}</span>
          </button>
        </div>
      </section>

      <AccountDangerSection
        lang={lang}
        onDeleteAccount={onDeleteAccount}
        onError={onError}
      />
    </div>
  );
}

function CloudErrorBanner({
  error,
  dismissLabel,
  onDismiss,
}: {
  error?: string | null;
  dismissLabel: string;
  onDismiss?: () => void;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span className="break-words">{error}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-rose-100 dark:hover:bg-rose-900/40 flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

function TraineeAccountView({
  lang,
  account,
  cloudError,
  onDismissCloudError,
  onSignOut,
  onDeleteAccount,
  onError,
}: {
  lang: Language;
  account: UserAccount;
  cloudError?: string | null;
  onDismissCloudError?: () => void;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const t = getStrings(lang).coach;
  const [coachCodeInput, setCoachCodeInput] = useState('');
  const [coachCodeError, setCoachCodeError] = useState<string | null>(null);
  const [linkStatus, setLinkStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const linkingRef = useRef(false);
  const [isUnlinking, setIsUnlinking] = useState(false);
  const unlinkingRef = useRef(false);
  const [optimisticCoachId, setOptimisticCoachId] = useState<string | null>(null);
  const [notes, setNotes] = useState<CoachNoteDoc[]>([]);
  const [extraNotes, setExtraNotes] = useState<CoachNoteDoc[]>([]);
  const [notesCursor, setNotesCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreNotes, setHasMoreNotes] = useState(false);
  const [loadingMoreNotes, setLoadingMoreNotes] = useState(false);
  const [notesLoading, setNotesLoading] = useState(true);

  useEffect(() => {
    setOptimisticCoachId(null);
  }, [account.coachId]);

  useEffect(() => {
    setNotesLoading(true);
    setExtraNotes([]);
    const unsub = subscribeCoachNotes(
      account.uid,
      account.uid,
      false,
      (page) => {
        setNotes(page.items);
        setNotesCursor(page.lastDoc);
        setHasMoreNotes(page.hasMore);
        setNotesLoading(false);
      },
      (err) => {
        setNotesLoading(false);
        onError(err);
      }
    );
    return () => unsub();
  }, [account.uid, onError]);

  const displayedNotes = useMemo(() => {
    if (extraNotes.length === 0) return notes;
    const seen = new Set(notes.map((n) => n.noteId));
    return [...notes, ...extraNotes.filter((n) => !seen.has(n.noteId))];
  }, [notes, extraNotes]);

  const effectiveCoachId =
    optimisticCoachId !== null ? optimisticCoachId : account.coachId;

  const handleLoadMoreNotes = async () => {
    if (!notesCursor || loadingMoreNotes) return;
    setLoadingMoreNotes(true);
    try {
      const next = await fetchMoreCoachNotes(
        account.uid,
        account.uid,
        false,
        notesCursor
      );
      setExtraNotes((prev) => [...prev, ...next.items]);
      setNotesCursor(next.lastDoc);
      setHasMoreNotes(next.hasMore);
    } catch (err) {
      onError(err);
    } finally {
      setLoadingMoreNotes(false);
    }
  };

  const handleLink = async (e: FormEvent) => {
    e.preventDefault();
    if (linkingRef.current || linkStatus === 'loading') return;
    const cleanCode = normalizeDigits(coachCodeInput).trim().toUpperCase();
    if (!cleanCode) {
      setCoachCodeError(t.coachCodeEmptyError);
      return;
    }
    setCoachCodeError(null);
    linkingRef.current = true;
    setLinkStatus('loading');
    try {
      const linked = await linkTraineeToCoach(account.uid, cleanCode);
      if (!linked) {
        setLinkStatus('error');
        setCoachCodeError(t.invalidCodeError);
        return;
      }
      setOptimisticCoachId(linked.coachId);
      setLinkStatus('success');
      setCoachCodeInput('');
    } catch (err) {
      setOptimisticCoachId(null);
      setLinkStatus('error');
      setCoachCodeError(t.invalidCodeError);
      onError(err);
    } finally {
      linkingRef.current = false;
    }
  };

  const handleUnlink = async () => {
    if (unlinkingRef.current || isUnlinking) return;
    unlinkingRef.current = true;
    const prevCoachId = effectiveCoachId;
    setIsUnlinking(true);
    setOptimisticCoachId('');
    try {
      await unlinkTraineeFromCoach(account.uid);
      setLinkStatus('idle');
    } catch (err) {
      setOptimisticCoachId(prevCoachId);
      onError(err);
    } finally {
      unlinkingRef.current = false;
      setIsUnlinking(false);
    }
  };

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
            {account.displayName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.accountBadgeTrainee} · {t.syncStatusLive}
          </p>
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

      {/* Link with Coach */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.linkedCoachTitle}
          </h3>
        </div>

        {effectiveCoachId ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-200 dark:border-teal-700/60 bg-teal-50/70 dark:bg-[#10252b] p-4">
            <div className="flex items-center gap-2.5 text-sm font-medium text-teal-900 dark:text-teal-200">
              <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{t.linkedWithCoach(effectiveCoachId)}</span>
            </div>
            <button
              type="button"
              disabled={isUnlinking}
              onClick={handleUnlink}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors"
            >
              <Unlink className="w-4 h-4" />
              <span>{t.unlinkCoachBtn}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleLink} noValidate className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.notLinkedDesc}
            </p>
            <div className="flex flex-wrap gap-2 items-start">
              <div>
                <input
                  type="text"
                  maxLength={12}
                  dir="ltr"
                  value={coachCodeInput}
                  aria-invalid={Boolean(coachCodeError)}
                  aria-describedby={coachCodeError ? 'coach-code-err' : undefined}
                  onChange={(e) => {
                    setCoachCodeInput(normalizeDigits(e.target.value).toUpperCase());
                    if (coachCodeError) setCoachCodeError(null);
                    if (linkStatus === 'error') setLinkStatus('idle');
                  }}
                  placeholder={t.coachCodeInputPlaceholder}
                  className={`w-48 min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input font-mono text-sm uppercase tracking-wider text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                    coachCodeError ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                  }`}
                />
                {coachCodeError && (
                  <p
                    id="coach-code-err"
                    role="alert"
                    className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    {coachCodeError}
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={linkStatus === 'loading'}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                {linkStatus === 'loading' && (
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                )}
                <span>{t.linkCoachBtn}</span>
              </button>
            </div>
            {linkStatus === 'success' && (
              <p className="text-xs font-medium text-teal-700 dark:text-teal-300">
                {t.linkSuccess}
              </p>
            )}
          </form>
        )}
      </section>

      {/* Coaching Notes received by Trainee */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.coachNotesTitle}
          </h3>
        </div>

        {notesLoading ? (
          <div className="space-y-3 animate-pulse" aria-busy="true">
            <div className="py-2 space-y-2">
              <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-4 w-full max-w-md rounded bg-slate-200/80 dark:bg-slate-800" />
            </div>
            <div className="py-2 space-y-2 border-t border-slate-100 dark:border-slate-800">
              <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-4 w-3/4 rounded bg-slate-200/80 dark:bg-slate-800" />
            </div>
          </div>
        ) : displayedNotes.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t.noCoachNotes}
          </p>
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-slate-100 dm-divide-list">
              {displayedNotes.map((note) => (
                <li key={note.noteId} className="py-3.5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {note.coachName}
                    </span>
                    <span>
                      {formatEpochDay(
                        getLocalEpochDay(new Date(note.createdAtMs)),
                        lang
                      )}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {note.message}
                  </p>
                </li>
              ))}
            </ul>

            {hasMoreNotes && (
              <button
                type="button"
                disabled={loadingMoreNotes}
                onClick={() => void handleLoadMoreNotes()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                {loadingMoreNotes ? t.loadingMore : t.loadMore}
              </button>
            )}
          </div>
        )}
      </section>

      <AccountDangerSection
        lang={lang}
        onDeleteAccount={onDeleteAccount}
        onError={onError}
      />
    </div>
  );
}

function CoachDashboardView({
  lang,
  weightUnit,
  account,
  cloudError,
  onDismissCloudError,
  onSignOut,
  onDeleteAccount,
  onError,
}: {
  lang: Language;
  weightUnit: WeightUnit;
  account: UserAccount;
  cloudError?: string | null;
  onDismissCloudError?: () => void;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const t = getStrings(lang).coach;
  const unitLabel = getUnitLabel(weightUnit, lang);

  const [trainees, setTrainees] = useState<TraineeProgressDoc[]>([]);
  const [extraTrainees, setExtraTrainees] = useState<TraineeProgressDoc[]>([]);
  const [traineesCursor, setTraineesCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreTrainees, setHasMoreTrainees] = useState(false);
  const [loadingMoreTrainees, setLoadingMoreTrainees] = useState(false);
  const [traineesLoading, setTraineesLoading] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [sessions, setSessions] = useState<TraineeSessionDoc[]>([]);
  const [extraSessions, setExtraSessions] = useState<TraineeSessionDoc[]>([]);
  const [sessionsCursor, setSessionsCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreSessions, setHasMoreSessions] = useState(false);
  const [loadingMoreSessions, setLoadingMoreSessions] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const [notes, setNotes] = useState<CoachNoteDoc[]>([]);
  const [extraNotes, setExtraNotes] = useState<CoachNoteDoc[]>([]);
  const [notesCursor, setNotesCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreNotes, setHasMoreNotes] = useState(false);
  const [loadingMoreNotes, setLoadingMoreNotes] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);

  const [noteInput, setNoteInput] = useState('');
  const [sendingNote, setSendingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const sendingNoteRef = useRef(false);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setTraineesLoading(true);
    setExtraTrainees([]);
    const unsub = subscribeCoachTrainees(
      account.uid,
      (page) => {
        setTrainees(page.items);
        setTraineesCursor(page.lastDoc);
        setHasMoreTrainees(page.hasMore);
        setTraineesLoading(false);
        setSelectedId((prev) =>
          prev && page.items.some((tr) => tr.traineeId === prev)
            ? prev
            : page.items[0]?.traineeId ?? prev ?? null
        );
      },
      (err) => {
        setTraineesLoading(false);
        onError(err);
      }
    );
    return () => unsub();
  }, [account.uid, onError]);

  const allTrainees = useMemo(() => {
    if (extraTrainees.length === 0) return trainees;
    const seen = new Set(trainees.map((tr) => tr.traineeId));
    return [...trainees, ...extraTrainees.filter((tr) => !seen.has(tr.traineeId))];
  }, [trainees, extraTrainees]);

  const selectedTrainee =
    allTrainees.find((tr) => tr.traineeId === selectedId) ?? null;

  const selectedTraineeId = selectedTrainee?.traineeId ?? null;

  useEffect(() => {
    if (!selectedTraineeId) {
      setSessions([]);
      setExtraSessions([]);
      setSessionsCursor(null);
      setHasMoreSessions(false);
      setSessionsLoading(false);
      setNotes([]);
      setExtraNotes([]);
      setNotesCursor(null);
      setHasMoreNotes(false);
      setNotesLoading(false);
      return;
    }

    setSessionsLoading(true);
    setNotesLoading(true);
    setExtraSessions([]);
    setExtraNotes([]);
    setNoteError(null);
    if (selectedTraineeId) {
      const savedDraft = loadFormDraft<string>(
        `${COACH_NOTE_DRAFT_PREFIX}${selectedTraineeId}`
      );
      setNoteInput(typeof savedDraft === 'string' ? savedDraft : '');
    }

    const unsubSessions = subscribeTraineeSessions(
      selectedTraineeId,
      account.uid,
      true,
      (page) => {
        setSessions(page.items);
        setSessionsCursor(page.lastDoc);
        setHasMoreSessions(page.hasMore);
        setSessionsLoading(false);
      },
      (err) => {
        setSessionsLoading(false);
        onError(err);
      }
    );
    const unsubNotes = subscribeCoachNotes(
      selectedTraineeId,
      account.uid,
      true,
      (page) => {
        setNotes(page.items);
        setNotesCursor(page.lastDoc);
        setHasMoreNotes(page.hasMore);
        setNotesLoading(false);
      },
      (err) => {
        setNotesLoading(false);
        onError(err);
      }
    );
    return () => {
      unsubSessions();
      unsubNotes();
    };
  }, [selectedTraineeId, account.uid, onError]);

  useEffect(() => {
    if (!selectedTraineeId) return;
    const key = `${COACH_NOTE_DRAFT_PREFIX}${selectedTraineeId}`;
    if (noteInput) {
      saveFormDraft(key, noteInput);
    } else {
      clearFormDraft(key);
    }
  }, [selectedTraineeId, noteInput]);

  const displayedSessions = useMemo(() => {
    if (extraSessions.length === 0) return sessions;
    const seen = new Set(sessions.map((s) => s.sessionId));
    return [...sessions, ...extraSessions.filter((s) => !seen.has(s.sessionId))];
  }, [sessions, extraSessions]);

  const displayedNotes = useMemo(() => {
    if (extraNotes.length === 0) return notes;
    const seen = new Set(notes.map((n) => n.noteId));
    return [...notes, ...extraNotes.filter((n) => !seen.has(n.noteId))];
  }, [notes, extraNotes]);

  const handleLoadMoreTrainees = async () => {
    if (!traineesCursor || loadingMoreTrainees) return;
    setLoadingMoreTrainees(true);
    try {
      const next = await fetchMoreCoachTrainees(account.uid, traineesCursor);
      setExtraTrainees((prev) => [...prev, ...next.items]);
      setTraineesCursor(next.lastDoc);
      setHasMoreTrainees(next.hasMore);
    } catch (err) {
      onError(err);
    } finally {
      setLoadingMoreTrainees(false);
    }
  };

  const handleLoadMoreSessions = async () => {
    if (!selectedTrainee || !sessionsCursor || loadingMoreSessions) return;
    setLoadingMoreSessions(true);
    try {
      const next = await fetchMoreTraineeSessions(
        selectedTrainee.traineeId,
        account.uid,
        true,
        sessionsCursor
      );
      setExtraSessions((prev) => [...prev, ...next.items]);
      setSessionsCursor(next.lastDoc);
      setHasMoreSessions(next.hasMore);
    } catch (err) {
      onError(err);
    } finally {
      setLoadingMoreSessions(false);
    }
  };

  const handleLoadMoreNotes = async () => {
    if (!selectedTrainee || !notesCursor || loadingMoreNotes) return;
    setLoadingMoreNotes(true);
    try {
      const next = await fetchMoreCoachNotes(
        selectedTrainee.traineeId,
        account.uid,
        true,
        notesCursor
      );
      setExtraNotes((prev) => [...prev, ...next.items]);
      setNotesCursor(next.lastDoc);
      setHasMoreNotes(next.hasMore);
    } catch (err) {
      onError(err);
    } finally {
      setLoadingMoreNotes(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(account.coachCode);
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some browsers
    }
  };

  const handleSendNote = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (sendingNoteRef.current || sendingNote) return;
    const trimmed = noteInput.trim();
    if (!selectedTrainee || !trimmed) return;
    sendingNoteRef.current = true;
    setSendingNote(true);
    setNoteError(null);

    const tempNoteId = `optimistic_${Date.now()}`;
    const optimisticNote: CoachNoteDoc = {
      noteId: tempNoteId,
      traineeId: selectedTrainee.traineeId,
      coachId: account.uid,
      coachName: account.displayName,
      message: trimmed,
      createdAtMs: Date.now(),
    };

    // Optimistic UI: prepend note and clear input immediately
    setNotes((prev) => [optimisticNote, ...prev]);
    setNoteInput('');

    try {
      const saved = await sendCoachNote(
        account.uid,
        account.displayName,
        selectedTrainee.traineeId,
        trimmed
      );
      clearFormDraft(`${COACH_NOTE_DRAFT_PREFIX}${selectedTrainee.traineeId}`);
      if (saved) {
        setNotes((prev) => {
          const withoutTemp = prev.filter((n) => n.noteId !== tempNoteId);
          return withoutTemp.some((n) => n.noteId === saved.noteId)
            ? withoutTemp
            : [saved, ...withoutTemp];
        });
      }
    } catch (err) {
      setNotes((prev) => prev.filter((n) => n.noteId !== tempNoteId));
      setNoteInput(trimmed);
      setNoteError(t.noteSendError);
      onError(err);
    } finally {
      sendingNoteRef.current = false;
      setSendingNote(false);
    }
  };

  const handleDeleteNoteOptimistic = async (note: CoachNoteDoc) => {
    if (!selectedTrainee) return;
    const prevNotes = notes;
    const prevExtra = extraNotes;

    // Optimistic UI: remove immediately
    setNotes((curr) => curr.filter((n) => n.noteId !== note.noteId));
    setExtraNotes((curr) => curr.filter((n) => n.noteId !== note.noteId));

    try {
      await deleteCoachNote(selectedTrainee.traineeId, note.noteId);
    } catch (err) {
      setNotes(prevNotes);
      setExtraNotes(prevExtra);
      onError(err);
    }
  };

  const handleGoalStep = async (delta: number) => {
    if (!selectedTrainee) return;
    const prevGoal = selectedTrainee.weeklyWorkoutGoal;
    const nextGoal = Math.min(7, Math.max(1, prevGoal + delta));
    if (nextGoal === prevGoal) return;

    const patchGoal = (list: TraineeProgressDoc[], goal: number) =>
      list.map((tr) =>
        tr.traineeId === selectedTrainee.traineeId
          ? { ...tr, weeklyWorkoutGoal: goal }
          : tr
      );

    // Optimistic UI: reflect new goal instantaneously
    setTrainees((curr) => patchGoal(curr, nextGoal));
    setExtraTrainees((curr) => patchGoal(curr, nextGoal));

    try {
      await updateTraineeWeeklyGoalByCoach(selectedTrainee.traineeId, nextGoal);
    } catch (err) {
      setTrainees((curr) => patchGoal(curr, prevGoal));
      setExtraTrainees((curr) => patchGoal(curr, prevGoal));
      onError(err);
    }
  };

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
            {t.dashboardTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {account.displayName} · {t.accountBadgeCoach} · {t.coachSubActiveHint}
          </p>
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

      {/* Coach Invite Code */}
      <section className="rounded-2xl border border-teal-200 dark:border-teal-700/60 bg-teal-50/70 dark:bg-[#102329] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_10px_26px_-10px_rgba(0,0,0,0.55)]">
        <div>
          <h3 className="text-sm font-semibold text-teal-950 dark:text-teal-100">
            {t.inviteCodeTitle}
          </h3>
          <p className="mt-1 text-xs text-teal-800 dark:text-teal-300">
            {t.inviteCodeHint}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-4 py-2 rounded-xl bg-white dm-well border border-teal-200 dark:border-teal-700/70 font-mono text-lg font-bold tracking-widest text-teal-900 dark:text-teal-200 select-all">
            {account.coachCode}
          </span>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {copied ? (
              <ClipboardCheck className="w-4 h-4" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copied ? t.copiedCode : t.copyCode}</span>
          </button>
        </div>
      </section>

      {/* Trainees List + Selected Trainee Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white dm-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.traineesListTitle}
            </h3>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {allTrainees.length}
            </span>
          </div>

          {traineesLoading ? (
            <div className="space-y-2.5 animate-pulse" aria-busy="true">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-4 w-28 rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="h-3.5 w-10 rounded bg-slate-200 dark:bg-slate-700" />
                  </div>
                  <div className="h-3 w-40 rounded bg-slate-200/80 dark:bg-slate-800" />
                </div>
              ))}
            </div>
          ) : allTrainees.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 leading-relaxed">
              {t.noTraineesYet}
            </p>
          ) : (
            <div className="space-y-2.5">
              <ul className="space-y-2">
                {allTrainees.map((tr) => {
                  const active = tr.traineeId === selectedTrainee?.traineeId;
                  return (
                    <li key={tr.traineeId}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(tr.traineeId)}
                        className={`w-full text-start rounded-xl border p-3.5 transition-colors ${
                          active
                            ? 'border-teal-500 bg-teal-50/70 dark:bg-[#10252b]'
                            : 'border-slate-200 hover:bg-slate-50 dm-block-interactive'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {tr.displayName}
                          </span>
                          <span className="font-mono text-xs font-bold tabular-nums text-teal-700 dark:text-teal-300 shrink-0">
                            {tr.completedWorkoutsThisWeek}/{tr.weeklyWorkoutGoal}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          <span className="font-mono" dir="ltr">
                            {tr.todayConsumedKcal} / {tr.targetKcal} kcal
                          </span>
                          {tr.latestWeightKg > 0 ? (
                            <>
                              {' '}
                              ·{' '}
                              <span className="font-mono" dir="ltr">
                                {formatWeightNumber(tr.latestWeightKg, weightUnit, 1)}
                              </span>{' '}
                              <span>{unitLabel}</span>
                            </>
                          ) : null}
                        </p>
                        {tr.deloadSuggested && (
                          <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.deloadAlert}</span>
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {hasMoreTrainees && (
                <button
                  type="button"
                  disabled={loadingMoreTrainees}
                  onClick={() => void handleLoadMoreTrainees()}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-60 transition-colors"
                >
                  {loadingMoreTrainees ? t.loadingMore : t.loadMore}
                </button>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-8 space-y-6">
          {traineesLoading ? (
            <div
              className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5 animate-pulse"
              aria-busy="true"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="h-6 w-40 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-10 w-36 rounded-xl bg-slate-200 dark:bg-slate-700" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dm-divider">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/80"
                  />
                ))}
              </div>
            </div>
          ) : !selectedTrainee ? (
            <div className="rounded-2xl border border-slate-200 bg-white dm-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.selectTraineePrompt}
            </div>
          ) : (
            <>
              {/* Trainee KPI Summary */}
              <div className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                      {selectedTrainee.displayName}
                    </h3>
                    {selectedTrainee.deloadSuggested && (
                      <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{t.deloadAlert}</span>
                      </p>
                    )}
                  </div>

                  {/* Coach Goal Stepper */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {t.adjustWeeklyGoal}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleGoalStep(-1)}
                      disabled={selectedTrainee.weeklyWorkoutGoal <= 1}
                      className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-7 text-center font-mono text-sm font-bold tabular-nums">
                      {selectedTrainee.weeklyWorkoutGoal}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleGoalStep(1)}
                      disabled={selectedTrainee.weeklyWorkoutGoal >= 7}
                      className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dm-divider">
                  <div className="rounded-xl border border-slate-200/70 bg-slate-50 dm-block p-4 flex items-center gap-3">
                    <MiniRing
                      done={selectedTrainee.completedWorkoutsThisWeek}
                      goal={selectedTrainee.weeklyWorkoutGoal}
                    />
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.weeklyProgress}
                      </p>
                      <p className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {selectedTrainee.completedWorkoutsThisWeek} /{' '}
                        {selectedTrainee.weeklyWorkoutGoal}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200/70 bg-slate-50 dm-block p-4">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Flame className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>{t.nutritionToday}</span>
                    </div>
                    <p className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {selectedTrainee.todayConsumedKcal} /{' '}
                      {selectedTrainee.targetKcal} kcal
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      P {selectedTrainee.proteinG}g · C {selectedTrainee.carbsG}g · F{' '}
                      {selectedTrainee.fatG}g
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200/70 bg-slate-50 dm-block p-4">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Scale className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>{t.latestWeight}</span>
                    </div>
                    <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {selectedTrainee.latestWeightKg > 0 ? (
                        <>
                          <span className="font-mono">
                            {formatWeightNumber(selectedTrainee.latestWeightKg, weightUnit, 1)}
                          </span>{' '}
                          <span>{unitLabel}</span>
                        </>
                      ) : (
                        <span className="font-mono">—</span>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Trainee Recent Sessions */}
              <div className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.recentSessions}
                </h4>
                {sessionsLoading ? (
                  <div className="space-y-3 animate-pulse" aria-busy="true">
                    {[0, 1, 2].map((idx) => (
                      <div
                        key={idx}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="space-y-1.5">
                          <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-700" />
                          <div className="h-3 w-48 rounded bg-slate-200/80 dark:bg-slate-800" />
                        </div>
                        <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-700" />
                      </div>
                    ))}
                  </div>
                ) : displayedSessions.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t.noSessions}
                  </p>
                ) : (
                  <div className="space-y-3">
                    <ul className="divide-y divide-slate-100 dm-divide-list">
                      {displayedSessions.map((s) => (
                        <li
                          key={s.sessionId}
                          className="py-3 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {lang === 'ar' ? s.titleAr : s.titleEn}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {formatEpochDay(
                                getLocalEpochDay(new Date(s.startedAt)),
                                lang
                              )}{' '}
                              · {s.exerciseCount} ex · {s.setCount} sets
                            </p>
                          </div>
                          <span className="text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                            <span className="font-mono">
                              {toDisplayVolume(s.totalVolumeKg, weightUnit)}
                            </span>{' '}
                            <span>{unitLabel}</span>
                          </span>
                        </li>
                      ))}
                    </ul>

                    {hasMoreSessions && (
                      <button
                        type="button"
                        disabled={loadingMoreSessions}
                        onClick={() => void handleLoadMoreSessions()}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-60 transition-colors"
                      >
                        {loadingMoreSessions ? t.loadingMore : t.loadMore}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Send Coaching Note & History */}
              <div className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.sendNoteTitle}
                </h4>
                <form onSubmit={handleSendNote} noValidate className="space-y-2">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={500}
                      value={noteInput}
                      onChange={(e) => {
                        setNoteInput(e.target.value);
                        if (noteError) setNoteError(null);
                      }}
                      placeholder={t.notePlaceholder}
                      className="min-w-0 flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="submit"
                      disabled={sendingNote || !noteInput.trim()}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {sendingNote ? (
                        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Send className="w-4 h-4 shrink-0" />
                      )}
                      <span>{sendingNote ? t.sendingNoteBtn : t.sendNoteBtn}</span>
                    </button>
                  </div>
                  {noteError && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2">
                      <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                        {noteError}
                      </p>
                      <button
                        type="button"
                        disabled={sendingNote}
                        onClick={() => void handleSendNote()}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{t.errors.retryBtn}</span>
                      </button>
                    </div>
                  )}
                </form>

                {notesLoading ? (
                  <div className="space-y-3 animate-pulse pt-2" aria-busy="true">
                    {[0, 1].map((idx) => (
                      <div key={idx} className="py-2 space-y-1.5">
                        <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                        <div className="h-3 w-24 rounded bg-slate-200/80 dark:bg-slate-800" />
                      </div>
                    ))}
                  </div>
                ) : displayedNotes.length > 0 && (
                  <div className="space-y-3">
                    <ul className="divide-y divide-slate-100 dm-divide-list pt-2">
                      {displayedNotes.map((note) => (
                        <li
                          key={note.noteId}
                          className="py-3 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                              {note.message}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                              {formatEpochDay(
                                getLocalEpochDay(new Date(note.createdAtMs)),
                                lang
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteNoteOptimistic(note)}
                            aria-label={t.deleteNote}
                            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 flex items-center justify-center shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      ))}
                    </ul>

                    {hasMoreNotes && (
                      <button
                        type="button"
                        disabled={loadingMoreNotes}
                        onClick={() => void handleLoadMoreNotes()}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-60 transition-colors"
                      >
                        {loadingMoreNotes ? t.loadingMore : t.loadMore}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <AccountDangerSection
        lang={lang}
        onDeleteAccount={onDeleteAccount}
        onError={onError}
      />
    </div>
  );
}

function AccountDangerSection({
  lang,
  onDeleteAccount,
  onError,
}: {
  lang: Language;
  onDeleteAccount: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const t = getStrings(lang).coach;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletingRef = useRef(false);

  const handleConfirm = async () => {
    if (deleting || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteAccount();
      setConfirmOpen(false);
    } catch (err) {
      const errCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (errCode === 'account/server-cleanup-failed') {
        setDeleteError(t.errors.serverCleanupFailed);
      } else {
        setDeleteError(getFriendlyAuthError(err, t.errors, 'create'));
      }
      onError(err);
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-white dm-card p-5 sm:p-6 space-y-3">
      {deleteError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/35 p-3 flex items-start gap-2 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{deleteError}</span>
        </div>
      )}
      {!confirmOpen ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setConfirmOpen(true);
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800/70 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>{t.deleteAccountBtn}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300 leading-relaxed">
            {t.deleteAccountConfirm}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirm()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {deleting ? t.deletingAccount : t.deleteAccountYes}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setDeleteError(null);
                setConfirmOpen(false);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {t.deleteAccountCancel}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function MiniRing({ done, goal }: { done: number; goal: number }) {
  const size = 48;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(1, Math.max(0, done / Math.max(1, goal)));
  const offset = circumference * (1 - ratio);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={strokeWidth}
        className="stroke-slate-200 dark:stroke-[#1d283b]"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="stroke-teal-600 dark:stroke-teal-400 transition-[stroke-dashoffset] duration-300"
      />
    </svg>
  );
}

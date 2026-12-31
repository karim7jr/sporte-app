import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  UserCredential,
} from 'firebase/auth';
import { AlertTriangle, ArrowLeft, CheckCircle2, LogIn, RefreshCw } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { Language } from '../domain/types';
import {
  getAuthErrorCode,
  getFriendlyAuthError,
} from '../firebase/authMessages';
import { auth, googleProvider } from '../firebase/firebaseAuth';

interface ApkAuthScreenProps {
  lang: Language;
}

export function ApkAuthScreen({ lang }: ApkAuthScreenProps) {
  const strings = getStrings(lang);
  const t = strings.coach;
  const [status, setStatus] = useState<'idle' | 'signing' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const signingRef = useRef(false);

  const forwardCredential = useCallback(
    async (result: UserCredential) => {
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken ?? null;
      const accessToken = cred?.accessToken ?? null;

      if (!idToken && !accessToken) {
        setStatus('error');
        setErrorMsg(t.errors.invalidCredential);
        return;
      }

      try {
        await fetch('/__apk_auth_done', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken, accessToken }),
        });
        setStatus('success');
      } catch {
        setStatus('error');
        setErrorMsg(t.errors.networkError);
      }
    },
    [t.errors.invalidCredential, t.errors.networkError]
  );

  useEffect(() => {
    let active = true;
    void getRedirectResult(auth)
      .then((res) => {
        if (active && res) {
          setStatus('signing');
          void forwardCredential(res);
        }
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setErrorMsg(getFriendlyAuthError(err, t.errors, 'signin'));
      });
    return () => {
      active = false;
    };
  }, [forwardCredential, t.errors]);

  const handleContinue = async () => {
    if (signingRef.current || status === 'signing') return;
    signingRef.current = true;
    setErrorMsg(null);
    setStatus('signing');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await forwardCredential(result);
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setStatus('error');
          setErrorMsg(getFriendlyAuthError(redirectErr, t.errors, 'signin'));
          return;
        }
      }
      setStatus('error');
      setErrorMsg(getFriendlyAuthError(err, t.errors, 'signin'));
    } finally {
      signingRef.current = false;
    }
  };

  const handleReturnToApp = async () => {
    try {
      await fetch('/__apk_auth_cancel', { method: 'POST' });
    } catch {
      // Ignore if localhost closed
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-slate-50 dm-canvas text-slate-900 dark:text-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white dm-card p-6 sm:p-8 space-y-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <picture aria-hidden="true">
            <source srcSet="/app-logo-thumb.webp" type="image/webp" />
            <img
              src="/app-logo-thumb.webp"
              alt=""
              aria-hidden="true"
              width={64}
              height={64}
              loading="eager"
              decoding="async"
              className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-[#2a384f] object-cover"
            />
          </picture>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
            {t.apkAuthTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.apkAuthSubtitle}
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2.5 text-start text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {status === 'success' ? (
          <div className="rounded-xl border border-teal-200 dark:border-teal-700/60 bg-teal-50/70 dark:bg-[#10252b] p-4 flex items-center justify-center gap-2 text-sm font-semibold text-teal-800 dark:text-teal-200">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{t.apkAuthSuccess}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={status === 'signing'}
              onClick={() => void handleContinue()}
              className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {status === 'signing' ? (
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              ) : status === 'error' ? (
                <RefreshCw className="w-4 h-4 shrink-0" />
              ) : (
                <LogIn className="w-4 h-4 shrink-0" />
              )}
              <span>
                {status === 'signing'
                  ? t.apkAuthSigningIn
                  : status === 'error'
                  ? t.errors.retryBtn
                  : t.apkAuthContinueBtn}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleReturnToApp()}
              className="min-h-[44px] w-full px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.apkAuthBackBtn}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

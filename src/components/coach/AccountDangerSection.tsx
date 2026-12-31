import { useRef, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { Language } from '../../domain/types';
import { getFriendlyAuthError } from '../../firebase/authMessages';

export function AccountDangerSection({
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

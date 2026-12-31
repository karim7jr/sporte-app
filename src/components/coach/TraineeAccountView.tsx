import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  Check,
  Copy,
  Link2,
  LogOut,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { formatEpochDay, getLocalEpochDay } from '../../domain/nutrition';
import { Language } from '../../domain/types';
import {
  CoachNoteDoc,
  fetchMoreCoachNotes,
  linkTraineeToCoach,
  subscribeCoachNotes,
  unlinkTraineeFromCoach,
  UserAccount,
} from '../../firebase/coachService';
import { normalizeDigits } from '../../utils/digits';
import { AccountDangerSection } from './AccountDangerSection';
import { CloudErrorBanner } from './CloudErrorBanner';

export function TraineeAccountView({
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

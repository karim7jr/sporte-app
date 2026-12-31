import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  AlertTriangle,
  ClipboardCheck,
  Copy,
  Dumbbell,
  Flame,
  Link2,
  LogOut,
  MessageSquare,
  Minus,
  Plus,
  RefreshCw,
  Scale,
  Send,
  Trash2,
  Unlink,
  Users,
} from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { formatEpochDay, getLocalEpochDay } from '../../domain/nutrition';
import { Language, WeightUnit } from '../../domain/types';
import {
  formatWeightNumber,
  getUnitLabel,
  toDisplayVolume,
} from '../../domain/units';
import {
  CoachNoteDoc,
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
} from '../../firebase/coachService';
import {
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
} from '../../utils/digits';
import { AccountDangerSection } from './AccountDangerSection';
import { CloudErrorBanner } from './CloudErrorBanner';
import { MiniRing } from './MiniRing';

const COACH_NOTE_DRAFT_PREFIX = 'sf_coach_note_draft_v1_';

export function CoachDashboardView({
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

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Dumbbell,
  Flame,
  Home,
  MessageSquareText,
  PlayCircle,
  Plus,
  Save,
  Trash2,
  TrendingUp,
  Watch,
} from 'lucide-react';
import { WORKOUT_TEMPLATES, WorkoutTemplate } from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import { formatEpochDay, getLocalEpochDay } from '../domain/nutrition';
import { ProgressionEngine } from '../domain/progressionEngine';
import {
  Exercise,
  Language,
  SavedRunSession,
  SavedWorkoutSession,
  SessionExercise,
  WeightUnit,
} from '../domain/types';
import {
  formatWeightNumber,
  fromDisplayWeight,
  getUnitLabel,
  toDisplayVolume,
} from '../domain/units';
import { getRecentSessionsForExercise } from '../storage/fitnessStore';
import { PhysicalConditionsSection } from './PhysicalConditionsSection';
import { RunTrackerSection } from './RunTrackerSection';
import { UnitToggle } from './UnitToggle';
import { WarmupSection } from './WarmupSection';
import { WeightLossProgramsSection } from './WeightLossProgramsSection';

export type WorkoutWorkspaceMode = 'gym' | 'home' | 'weight_loss' | 'rehab' | 'run';

interface WorkoutTabProps {
  lang: Language;
  weightUnit: WeightUnit;
  onChangeWeightUnit: (unit: WeightUnit) => void;
  workoutMode: WorkoutWorkspaceMode;
  onChangeWorkoutMode: (mode: WorkoutWorkspaceMode) => void;
  bodyWeightKg: number;
  runHistory: SavedRunSession[];
  onSaveRun: (run: SavedRunSession) => void;
  onDeleteRun: (id: string) => void;
  activeSession: { startedAt: number; exercises: SessionExercise[] } | null;
  workoutHistory: SavedWorkoutSession[];
  restTimerNode: React.ReactNode;
  onStartTemplate: (template: WorkoutTemplate) => void;
  onUpdateSet: (
    exerciseId: string,
    setIndex: number,
    patch: Partial<{ weight: number; reps: number; rpe: number; done: boolean }>
  ) => void;
  onAddSet: (exerciseId: string) => void;
  onUpdateExerciseNotes: (exerciseId: string, notes: string) => void;
  onRemoveExercise: (exerciseId: string) => void;
  onFinishSession: (deloadActive: boolean) => boolean;
  onDiscardSession: () => void;
  onBrowseCatalog: () => void;
  onWatchVideo: (exercise: Exercise) => void;
}

export function WorkoutTab({
  lang,
  weightUnit,
  onChangeWeightUnit,
  workoutMode,
  onChangeWorkoutMode,
  bodyWeightKg,
  runHistory,
  onSaveRun,
  onDeleteRun,
  activeSession,
  workoutHistory,
  restTimerNode,
  onStartTemplate,
  onUpdateSet,
  onAddSet,
  onUpdateExerciseNotes,
  onRemoveExercise,
  onFinishSession,
  onDiscardSession,
  onBrowseCatalog,
  onWatchVideo,
}: WorkoutTabProps) {
  const t = getStrings(lang).workout;
  const catStrings = getStrings(lang).catalog;
  const unitLabel = getUnitLabel(weightUnit, lang);
  const [dismissedDeload, setDismissedDeload] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    variant: 'success' | 'warning';
  } | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const exercises = activeSession?.exercises ?? [];
  const totalSets = exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const doneSets = exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.done).length,
    0
  );
  const progress = totalSets === 0 ? 0 : doneSets / totalSets;

  const deloadSuggested = useMemo(() => {
    if (exercises.length === 0) return false;
    return exercises.some((ex) => {
      const recent = getRecentSessionsForExercise(
        workoutHistory,
        ex.exercise.id,
        4
      );
      return ProgressionEngine.needsDeload(recent);
    });
  }, [exercises, workoutHistory]);

  const visibleTemplates = useMemo(() => {
    const category = workoutMode === 'home' ? 'home' : 'gym';
    return WORKOUT_TEMPLATES.filter((tpl) => tpl.category === category);
  }, [workoutMode]);

  const handleFinish = () => {
    const ok = onFinishSession(deloadSuggested);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    if (!ok) {
      setFeedback({ message: t.needDoneSet, variant: 'warning' });
      feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 3500);
      return;
    }
    setFeedback({ message: t.sessionSaved, variant: 'success' });
    setDismissedDeload(false);
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
            {t.title}
          </h2>
          {activeSession && workoutMode !== 'run' && (
            <span className="text-xs sm:text-sm font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {t.setsCompleted(doneSets, totalSets)}
            </span>
          )}
        </div>
        <UnitToggle lang={lang} unit={weightUnit} onChange={onChangeWeightUnit} />
      </div>

      {/* 5-Mode Workspace Switcher: Gym / Home / Weight-Loss / Rehab / Run & Smartwatch */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 p-1.5 rounded-2xl border border-slate-200/80 bg-slate-100 dm-track">
        {(
          [
            { key: 'gym', label: t.modeGym, icon: Dumbbell },
            { key: 'home', label: t.modeHome, icon: Home },
            { key: 'weight_loss', label: t.modeWeightLoss, icon: Flame },
            { key: 'rehab', label: t.modeRehab, icon: Activity },
            { key: 'run', label: t.modeRun, icon: Watch },
          ] as const
        ).map((mode) => {
          const Icon = mode.icon;
          const active = workoutMode === mode.key;
          return (
            <button
              key={mode.key}
              type="button"
              onClick={() => onChangeWorkoutMode(mode.key)}
              className={`pressable min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 ${
                active
                  ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <span className="truncate">{mode.label}</span>
            </button>
          );
        })}
      </div>

      <div key={workoutMode} className="animate-view-enter space-y-6">
      {workoutMode === 'run' ? (
        <RunTrackerSection
          lang={lang}
          bodyWeightKg={bodyWeightKg}
          runHistory={runHistory}
          onSaveRun={onSaveRun}
          onDeleteRun={onDeleteRun}
        />
      ) : workoutMode === 'weight_loss' ? (
        <div className="space-y-5">
          {activeSession && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/70 dark:bg-[#102228] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs sm:text-sm font-medium text-teal-900 dark:text-teal-200 tabular-nums">
                {t.setsCompleted(doneSets, totalSets)}
              </span>
              <button
                type="button"
                onClick={() => onChangeWorkoutMode('home')}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors"
              >
                {t.activeSessionReturnBtn}
              </button>
            </div>
          )}
          <WeightLossProgramsSection
            lang={lang}
            onStartTemplate={onStartTemplate}
          />
        </div>
      ) : workoutMode === 'rehab' ? (
        <div className="space-y-5">
          {activeSession && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/70 dark:bg-[#102228] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs sm:text-sm font-medium text-teal-900 dark:text-teal-200 tabular-nums">
                {t.setsCompleted(doneSets, totalSets)}
              </span>
              <button
                type="button"
                onClick={() => onChangeWorkoutMode('home')}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors"
              >
                {t.activeSessionReturnBtn}
              </button>
            </div>
          )}
          <PhysicalConditionsSection
            lang={lang}
            onStartTemplate={onStartTemplate}
          />
        </div>
      ) : (
        <>
          {/* Background-capable Rest Timer */}
          {restTimerNode}

          {feedback && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                feedback.variant === 'warning'
                  ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                  : 'border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200'
              }`}
            >
              {feedback.message}
            </div>
          )}

          {/* Deload Suggestion Alert */}
          {activeSession && deloadSuggested && !dismissedDeload && (
            <div
              role="status"
              className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 p-4 sm:p-5 flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                    {t.deloadTitle}
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-amber-800 dark:text-amber-200/90 leading-relaxed">
                    {t.deloadBody}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedDeload(true)}
                className="min-h-[44px] px-3 text-xs font-medium text-amber-900 dark:text-amber-200 hover:underline whitespace-nowrap shrink-0"
              >
                {t.dismiss}
              </button>
            </div>
          )}

          {!activeSession ? (
            <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {workoutMode === 'home'
                    ? t.homeTemplatesTitle
                    : t.gymTemplatesTitle}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {workoutMode === 'home' ? t.homeTemplatesSubtitle : t.emptyBody}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {visibleTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="card-hover rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4 bg-slate-50/70 dm-block"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tpl.title[lang]}
                      </h4>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {tpl.subtitle[lang]} · {tpl.durationMinutes}{' '}
                        {t.minutesSuffix}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartTemplate(tpl)}
                      className="pressable min-h-[44px] w-full px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                    >
                      {t.startTemplate}
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onBrowseCatalog}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-2 transition-colors"
                >
                  <Dumbbell className="w-4 h-4" />
                  <span>{t.browseCatalog}</span>
                </button>
              </div>
            </section>
          ) : (
            <div className="space-y-5">
              {/* Session progress bar */}
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#1a2435] overflow-hidden">
                <div
                  className="h-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-200"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>

              {/* Dynamic Mobility Warmup Section */}
              <WarmupSection lang={lang} exercises={exercises} />

          {exercises.map((sessionEx) => {
            const recent = getRecentSessionsForExercise(
              workoutHistory,
              sessionEx.exercise.id,
              4
            );
            const suggestion = ProgressionEngine.suggestNextTarget(
              sessionEx.exercise,
              recent,
              deloadSuggested,
              weightUnit
            );

            return (
              <section
                key={sessionEx.exercise.id}
                className="rounded-2xl border border-slate-200 bg-white dm-card p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {sessionEx.exercise.name[lang]}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {catStrings.muscles[sessionEx.exercise.muscle]} ·{' '}
                      {catStrings.equipment[sessionEx.exercise.equipment]} ·{' '}
                      {sessionEx.exercise.repRangeMin}–{sessionEx.exercise.repRangeMax}{' '}
                      {t.reps}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(sessionEx.exercise)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 dm-btn-secondary hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <PlayCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <span>{catStrings.watchVideo}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveExercise(sessionEx.exercise.id)}
                      aria-label={t.removeExercise}
                      className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-50 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {suggestion && (
                  <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60 bg-teal-50/70 dark:bg-[#102228] rounded-xl px-3 py-2">
                    <TrendingUp className="w-4 h-4 shrink-0" />
                    <span className="tabular-nums">
                      {sessionEx.exercise.equipment === 'bodyweight' &&
                      suggestion.recommendedWeight === 0
                        ? t.suggestion[suggestion.reasonKey](
                            0,
                            suggestion.recommendedReps,
                            t.bodyweightLabel
                          )
                        : t.suggestion[suggestion.reasonKey](
                            suggestion.recommendedWeight,
                            suggestion.recommendedReps,
                            unitLabel
                          )}
                    </span>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="grid grid-cols-12 gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 px-1">
                    <span className="col-span-2">{t.setLabel}</span>
                    <span className="col-span-3">{t.weightCol(unitLabel)}</span>
                    <span className="col-span-3">{t.reps}</span>
                    <span className="col-span-2">{t.rpe}</span>
                    <span className="col-span-2 text-center">✓</span>
                  </div>

                  {sessionEx.sets.map((set) => (
                    <div
                      key={set.index}
                      className={`grid grid-cols-12 gap-2 items-center rounded-xl border p-1.5 transition-colors ${
                        set.done
                          ? 'border-teal-200/80 dark:border-teal-700/60 bg-teal-50/60 dark:bg-[#102228]'
                          : 'border-slate-200/70 bg-slate-50 dm-block'
                      }`}
                    >
                      <span className="col-span-2 text-center font-mono text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                        {set.index}
                      </span>

                      <SetWeightInput
                        weightKg={set.weight}
                        unit={weightUnit}
                        onCommitKg={(kg) =>
                          onUpdateSet(sessionEx.exercise.id, set.index, {
                            weight: kg,
                          })
                        }
                      />

                      <input
                        type="number"
                        min={0}
                        inputMode="numeric"
                        value={set.reps}
                        onChange={(e) =>
                          onUpdateSet(sessionEx.exercise.id, set.index, {
                            reps: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="col-span-3 min-h-[44px] px-2 rounded-lg border border-slate-200 bg-white dm-well text-sm font-mono tabular-nums text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />

                      <SetRpeInput
                        rpe={set.rpe}
                        onCommitRpe={(rpe) =>
                          onUpdateSet(sessionEx.exercise.id, set.index, { rpe })
                        }
                      />

                      <div className="col-span-2 flex justify-center">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSet(sessionEx.exercise.id, set.index, {
                              done: !set.done,
                            })
                          }
                          aria-pressed={set.done}
                          className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                            set.done
                              ? 'bg-teal-600 text-white'
                              : 'bg-white border border-slate-200 dm-well text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          <Check className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onAddSet(sessionEx.exercise.id)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addSet}</span>
                </button>

                <div className="pt-3 border-t border-slate-100 dm-divider">
                  <label
                    htmlFor={`exercise-note-${sessionEx.exercise.id}`}
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    <MessageSquareText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>{t.exerciseNotesLabel}</span>
                  </label>
                  <input
                    id={`exercise-note-${sessionEx.exercise.id}`}
                    type="text"
                    maxLength={300}
                    value={sessionEx.notes ?? ''}
                    onChange={(e) =>
                      onUpdateExerciseNotes(sessionEx.exercise.id, e.target.value)
                    }
                    placeholder={t.exerciseNotesPlaceholder}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </section>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleFinish}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>{t.finishSession}</span>
              </button>
              <button
                type="button"
                onClick={onBrowseCatalog}
                className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-200 dm-btn-secondary text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{t.browseCatalog}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onDiscardSession}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            >
              {t.clearSession}
            </button>
          </div>
        </div>
      )}

      {/* Completed Workout History */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
          {t.historyTitle}
        </h3>
        {workoutHistory.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
            {t.noHistory}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dm-divide-list">
            {[...workoutHistory]
              .sort((a, b) => b.startedAt - a.startedAt)
              .slice(0, 8)
              .map((session) => {
                const notedExercises = session.exercises.filter(
                  (e) => e.notes && e.notes.trim().length > 0
                );
                return (
                  <li
                    key={session.id}
                    className="py-3.5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {session.title[lang]}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatEpochDay(
                            getLocalEpochDay(new Date(session.startedAt)),
                            lang
                          )}{' '}
                          · {session.exercises.map((e) => e.exerciseName[lang]).join(' · ')}
                        </p>
                      </div>
                      <span className="text-sm font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                        {t.volumeLabel(
                          toDisplayVolume(session.totalVolumeKg, weightUnit),
                          unitLabel
                        )}
                      </span>
                    </div>
                    {notedExercises.length > 0 && (
                      <ul className="space-y-1 pt-1">
                        {notedExercises.map((ex) => (
                          <li
                            key={ex.exerciseId}
                            className="text-xs text-slate-600 dark:text-slate-300"
                          >
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {ex.exerciseName[lang]}:
                            </span>{' '}
                            {ex.notes}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
          </ul>
        )}
      </section>
        </>
      )}
      </div>
    </div>
  );
}

function SetWeightInput({
  weightKg,
  unit,
  onCommitKg,
}: {
  weightKg: number;
  unit: WeightUnit;
  onCommitKg: (kg: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatWeightNumber(weightKg, unit, 1));

  useEffect(() => {
    if (!focused) {
      setDraft(formatWeightNumber(weightKg, unit, 1));
    }
  }, [weightKg, unit, focused]);

  return (
    <input
      type="number"
      step="0.5"
      min={0}
      inputMode="decimal"
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseFloat(draft);
        const safeVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
        const kg = fromDisplayWeight(safeVal, unit);
        onCommitKg(kg);
        setDraft(formatWeightNumber(kg, unit, 1));
      }}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        const parsed = parseFloat(next);
        if (Number.isFinite(parsed) && parsed >= 0) {
          onCommitKg(fromDisplayWeight(parsed, unit));
        } else if (next === '') {
          onCommitKg(0);
        }
      }}
      className="col-span-3 min-h-[44px] px-2 rounded-lg border border-slate-200 bg-white dm-well text-sm font-mono tabular-nums text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
    />
  );
}

function SetRpeInput({
  rpe,
  onCommitRpe,
}: {
  rpe: number;
  onCommitRpe: (rpe: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(rpe));

  useEffect(() => {
    if (!focused) {
      setDraft(String(rpe));
    }
  }, [rpe, focused]);

  return (
    <input
      type="number"
      step="0.5"
      min={5}
      max={10}
      inputMode="decimal"
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseFloat(draft);
        const clamped = Number.isFinite(parsed)
          ? Math.min(10, Math.max(5, parsed))
          : 8;
        onCommitRpe(clamped);
        setDraft(String(clamped));
      }}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        const parsed = parseFloat(next);
        if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 10) {
          onCommitRpe(parsed);
        }
      }}
      className="col-span-2 min-h-[44px] px-1.5 rounded-lg border border-slate-200 bg-white dm-well text-sm font-mono tabular-nums text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
    />
  );
}

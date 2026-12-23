import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Check,
  Dumbbell,
  Flame,
  Home,
  MessageSquareText,
  Plus,
  Save,
  Trash2,
  TrendingUp,
  Watch,
  X,
} from 'lucide-react';
import {
  EXERCISE_CATALOG,
  WORKOUT_TEMPLATES,
  WorkoutTemplate,
} from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import { formatEpochDay, getLocalEpochDay } from '../domain/nutrition';
import { ProgressionEngine } from '../domain/progressionEngine';
import {
  filterLocalizedNumericInput,
  parseLocalizedFloat,
  parseLocalizedInt,
} from '../utils/digits';
import {
  Exercise,
  Gender,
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
import { UnitToggle } from './UnitToggle';
import { WarmupSection } from './WarmupSection';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const PhysicalConditionsSection = lazyWithRetry(() =>
  import('./PhysicalConditionsSection').then((m) => ({
    default: m.PhysicalConditionsSection,
  }))
);
const RunTrackerSection = lazyWithRetry(() =>
  import('./RunTrackerSection').then((m) => ({ default: m.RunTrackerSection }))
);
const WeightLossProgramsSection = lazyWithRetry(() =>
  import('./WeightLossProgramsSection').then((m) => ({
    default: m.WeightLossProgramsSection,
  }))
);
const Home3DModelsShowcase = lazyWithRetry(() =>
  import('./Home3DModelsShowcase').then((m) => ({
    default: m.Home3DModelsShowcase,
  }))
);

function WorkoutSectionFallback() {
  return (
    <div className="space-y-4">
      <div className="h-44 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
      <div className="h-44 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
    </div>
  );
}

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
  defaultGender?: Gender;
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
  defaultGender = Gender.MALE,
}: WorkoutTabProps) {
  const t = getStrings(lang).workout;
  const catStrings = getStrings(lang).catalog;
  const unitLabel = getUnitLabel(weightUnit, lang);
  const [dismissedDeload, setDismissedDeload] = useState(false);
  const [confirmModal, setConfirmModal] = useState<'finish' | 'discard' | null>(null);
  const [feedback, setFeedback] = useState<{
    message: string;
    variant: 'success' | 'warning';
  } | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const [lastTrainingMode, setLastTrainingMode] = useState<'gym' | 'home'>(() =>
    workoutMode === 'gym' ? 'gym' : 'home'
  );

  useEffect(() => {
    if (workoutMode === 'gym' || workoutMode === 'home') {
      setLastTrainingMode(workoutMode);
    }
  }, [workoutMode]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!confirmModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmModal]);

  const exercises = activeSession?.exercises ?? [];
  const totalSets = exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const doneSets = exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.done).length,
    0
  );
  const doneExercisesCount = exercises.filter((ex) =>
    ex.sets.some((s) => s.done)
  ).length;
  const liveVolumeKg = exercises.reduce(
    (sum, ex) =>
      sum +
      ex.sets
        .filter((s) => s.done && s.reps > 0 && s.weight > 0)
        .reduce((sSum, s) => sSum + s.weight * s.reps, 0),
    0
  );
  const liveDoneReps = exercises.reduce(
    (sum, ex) =>
      sum +
      ex.sets
        .filter((s) => s.done && s.reps > 0)
        .reduce((sSum, s) => sSum + s.reps, 0),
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

  const showToast = (message: string, variant: 'success' | 'warning') => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback({ message, variant });
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 4500);
  };

  const requestFinishConfirmation = () => {
    if (doneSets === 0) {
      onDiscardSession();
      showToast(t.emptySessionCancelled, 'warning');
      return;
    }
    setConfirmModal('finish');
  };

  const handleConfirmFinish = () => {
    setConfirmModal(null);
    const ok = onFinishSession(deloadSuggested);
    if (!ok) {
      onDiscardSession();
      showToast(t.emptySessionCancelled, 'warning');
      return;
    }
    showToast(t.sessionSaved, 'success');
    setDismissedDeload(false);
  };

  const handleConfirmDiscard = () => {
    setConfirmModal(null);
    onDiscardSession();
    if (doneSets === 0) {
      showToast(t.emptySessionCancelled, 'warning');
    }
  };

  const handleRemoveExerciseClick = (exerciseId: string) => {
    const isLastAndEmpty = exercises.length <= 1 && doneSets === 0;
    onRemoveExercise(exerciseId);
    if (isLastAndEmpty) {
      showToast(t.emptySessionCancelled, 'warning');
    }
  };

  const liveVolumeDisplayText =
    liveVolumeKg > 0
      ? t.liveVolumeBadge(toDisplayVolume(liveVolumeKg, weightUnit), unitLabel)
      : t.bodyweightSetsSummary(liveDoneReps);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
            {t.title}
          </h2>
          {activeSession && workoutMode !== 'run' && (
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm font-mono tabular-nums text-slate-600 dark:text-slate-400">
              <span>{t.setsCompleted(doneSets, totalSets)}</span>
              {doneSets > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-teal-700 dark:text-teal-300">
                    {liveVolumeDisplayText}
                  </span>
                </>
              )}
            </div>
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
              className={`pressable min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                active
                  ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <span>{mode.label}</span>
            </button>
          );
        })}
      </div>

      <div key={workoutMode} className="animate-view-enter space-y-6">
      {workoutMode === 'run' ? (
        <Suspense fallback={<WorkoutSectionFallback />}>
          <RunTrackerSection
            lang={lang}
            bodyWeightKg={bodyWeightKg}
            runHistory={runHistory}
            onSaveRun={onSaveRun}
            onDeleteRun={onDeleteRun}
          />
        </Suspense>
      ) : workoutMode === 'weight_loss' ? (
        <Suspense fallback={<WorkoutSectionFallback />}>
          <div className="space-y-5">
            {activeSession && (
              <div className="rounded-xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/70 dark:bg-[#102228] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs sm:text-sm font-medium text-teal-900 dark:text-teal-200 tabular-nums">
                  {t.setsCompleted(doneSets, totalSets)}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeWorkoutMode(lastTrainingMode)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors"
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
        </Suspense>
      ) : workoutMode === 'rehab' ? (
        <Suspense fallback={<WorkoutSectionFallback />}>
          <div className="space-y-5">
            {activeSession && (
              <div className="rounded-xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/70 dark:bg-[#102228] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs sm:text-sm font-medium text-teal-900 dark:text-teal-200 tabular-nums">
                  {t.setsCompleted(doneSets, totalSets)}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeWorkoutMode(lastTrainingMode)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors"
                >
                  {t.activeSessionReturnBtn}
                </button>
              </div>
            )}
            <PhysicalConditionsSection
              lang={lang}
              onStartTemplate={onStartTemplate}
              onPreviewExercise={onWatchVideo}
            />
          </div>
        </Suspense>
      ) : (
        <>
          {/* Background-capable Rest Timer */}
          {restTimerNode}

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
            <div className="space-y-6">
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

                <div
                  className={
                    visibleTemplates.length >= 4
                      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                      : 'grid grid-cols-1 md:grid-cols-3 gap-4'
                  }
                >
                  {visibleTemplates.map((tpl) => {
                    const tplExercises =
                      workoutMode === 'home'
                        ? tpl.exerciseIds
                            .map((exId) =>
                              EXERCISE_CATALOG.find((e) => e.id === exId)
                            )
                            .filter((e): e is Exercise => Boolean(e))
                        : [];
                    return (
                      <div
                        key={tpl.id}
                        className="card-hover rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4 bg-slate-50/70 dm-block"
                      >
                        <div className="space-y-2.5">
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {tpl.title[lang]}
                            </h4>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {tpl.subtitle[lang]} · {tpl.durationMinutes}{' '}
                              {t.minutesSuffix}
                            </p>
                          </div>

                          {tplExercises.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {tplExercises.map((ex) => (
                                <button
                                  key={ex.id}
                                  type="button"
                                  onClick={() => onWatchVideo(ex)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200/90 bg-white dm-btn-secondary hover:border-teal-400 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition-colors"
                                >
                                  <Box className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                                  <span className="truncate max-w-[140px]">
                                    {ex.name[lang]}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartTemplate(tpl)}
                          className="pressable min-h-[44px] w-full px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                        >
                          {t.startTemplate}
                        </button>
                      </div>
                    );
                  })}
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

              {workoutMode === 'home' && (
                <Suspense fallback={<WorkoutSectionFallback />}>
                  <Home3DModelsShowcase
                    lang={lang}
                    defaultGender={defaultGender}
                    onExpandVideo={onWatchVideo}
                  />
                </Suspense>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Session progress bar */}
              <div
                role="progressbar"
                aria-label={t.setsCompleted(doneSets, totalSets)}
                aria-valuenow={Math.round(progress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#1a2435] overflow-hidden"
              >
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

            const isBodyweightEx = sessionEx.exercise.equipment === 'bodyweight';
            const exDoneSets = sessionEx.sets.filter((s) => s.done && s.reps > 0);
            const exVolumeKg = exDoneSets.reduce(
              (sum, s) => sum + Math.max(0, s.weight) * Math.max(0, s.reps),
              0
            );
            const exDoneReps = exDoneSets.reduce((sum, s) => sum + s.reps, 0);

            return (
              <section
                key={sessionEx.exercise.id}
                className="rounded-2xl border border-slate-200 bg-white dm-card p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {sessionEx.exercise.name[lang]}
                      </h3>
                      {isBodyweightEx &&
                        sessionEx.sets.every((s) => s.weight === 0) && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 text-teal-700 dark:text-teal-300">
                            {t.bodyweightNoAddedWeight}
                          </span>
                        )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {catStrings.muscles[sessionEx.exercise.muscle]} ·{' '}
                      {catStrings.equipment[sessionEx.exercise.equipment]} ·{' '}
                      {sessionEx.exercise.repRangeMin}–{sessionEx.exercise.repRangeMax}{' '}
                      {t.reps}
                      {exDoneSets.length > 0 && (
                        <>
                          {' '}·{' '}
                          <span className="font-semibold text-teal-700 dark:text-teal-300">
                            {exVolumeKg > 0
                              ? t.volumeLabel(
                                  toDisplayVolume(exVolumeKg, weightUnit),
                                  unitLabel
                                )
                              : t.bodyweightSetsSummary(exDoneReps)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(sessionEx.exercise)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 dm-btn-secondary hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Box className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <span>{catStrings.watchVideo}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveExerciseClick(sessionEx.exercise.id)}
                      aria-label={t.removeExercise}
                      className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-slate-50 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors"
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
                    <span className="col-span-3">
                      {isBodyweightEx ? t.addedWeightCol(unitLabel) : t.weightCol(unitLabel)}
                    </span>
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
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={set.reps}
                        onChange={(e) => {
                          const filtered = filterLocalizedNumericInput(e.target.value, false);
                          const parsed = parseLocalizedInt(filtered);
                          onUpdateSet(sessionEx.exercise.id, set.index, {
                            reps: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                          });
                        }}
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
                          aria-label={`${t.setLabel} ${set.index}`}
                          className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                            set.done
                              ? 'bg-teal-700 text-white'
                              : 'bg-white border border-slate-200 dm-well text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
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
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </section>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={requestFinishConfirmation}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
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
              onClick={() => setConfirmModal('discard')}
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
                const sessionReps = session.exercises.reduce(
                  (sum, ex) =>
                    sum + ex.sets.reduce((sSum, s) => sSum + (s.reps || 0), 0),
                  0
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
                        {session.totalVolumeKg > 0
                          ? t.volumeLabel(
                              toDisplayVolume(session.totalVolumeKg, weightUnit),
                              unitLabel
                            )
                          : t.bodyweightSetsSummary(sessionReps)}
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

      {/* Finish / Discard Session Confirmation Modal */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="workout-confirm-modal-title"
          className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setConfirmModal(null)}
        >
          <div
            className="animate-modal-pop w-full max-w-md rounded-2xl border border-slate-200 bg-white dm-modal p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    confirmModal === 'discard'
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                      : 'bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400'
                  }`}
                >
                  {confirmModal === 'discard' ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Save className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-1 min-w-0">
                  <h3
                    id="workout-confirm-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-50"
                  >
                    {confirmModal === 'finish'
                      ? t.confirmFinishTitle
                      : t.confirmDiscardTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {confirmModal === 'finish'
                      ? t.confirmFinishBody(
                          doneSets,
                          doneExercisesCount,
                          liveVolumeDisplayText
                        )
                      : t.confirmDiscardBody}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                aria-label={t.cancelModalBtn}
                className="min-h-[44px] min-w-[44px] -mt-1 -me-1 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
              >
                {t.cancelModalBtn}
              </button>
              <button
                type="button"
                onClick={
                  confirmModal === 'finish'
                    ? handleConfirmFinish
                    : handleConfirmDiscard
                }
                className={`min-h-[44px] px-5 py-2 rounded-xl text-white text-sm font-bold inline-flex items-center gap-2 transition-colors ${
                  confirmModal === 'discard'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                <span>
                  {confirmModal === 'finish'
                    ? t.confirmFinishBtn
                    : t.confirmDiscardBtn}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Floating Toast Notification */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 md:bottom-6 inset-x-4 sm:inset-x-auto sm:end-6 z-50 max-w-md rounded-2xl border px-4 py-3.5 text-sm font-semibold shadow-2xl flex items-center justify-between gap-3 ${
            feedback.variant === 'warning'
              ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-[#2a1f0e] text-amber-950 dark:text-amber-100'
              : 'border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-[#0e2624] text-teal-950 dark:text-teal-100'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {feedback.variant === 'warning' ? (
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : (
              <Check className="w-5 h-5 shrink-0 text-teal-600 dark:text-teal-400" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label={t.dismiss}
            className="min-h-[44px] min-w-[44px] -my-1 -me-1 rounded-xl opacity-75 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0 transition-opacity"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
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
      type="text"
      inputMode="decimal"
      dir="ltr"
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseLocalizedFloat(draft);
        const safeVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
        const kg = fromDisplayWeight(safeVal, unit);
        onCommitKg(kg);
        setDraft(formatWeightNumber(kg, unit, 1));
      }}
      onChange={(e) => {
        const next = filterLocalizedNumericInput(e.target.value, true);
        setDraft(next);
        const parsed = parseLocalizedFloat(next);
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
      type="text"
      inputMode="decimal"
      dir="ltr"
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseLocalizedFloat(draft);
        const clamped = Number.isFinite(parsed)
          ? Math.min(10, Math.max(5, parsed))
          : 8;
        onCommitRpe(clamped);
        setDraft(String(clamped));
      }}
      onChange={(e) => {
        const next = filterLocalizedNumericInput(e.target.value, true);
        setDraft(next);
        const parsed = parseLocalizedFloat(next);
        if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 10) {
          onCommitRpe(parsed);
        }
      }}
      className="col-span-2 min-h-[44px] px-1.5 rounded-lg border border-slate-200 bg-white dm-well text-sm font-mono tabular-nums text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
    />
  );
}

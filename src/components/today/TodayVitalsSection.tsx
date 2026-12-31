import {
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  Plus,
} from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { MAX_DAILY_WATER_ML } from '../../domain/nutrition';
import { Language, UserProfile } from '../../domain/types';
import { VitalProgressRing } from './TodayWidgets';

interface TodayVitalsSectionProps {
  lang: Language;
  profile: UserProfile | null;
  recoveryScore: number;
  progress: number;
  consumedKcal: number;
  targetKcal: number;
  waterProgressPct: number;
  waterNumbersDisplay: string;
  waterUnitText: string;
  dailyWaterGoalMl: number;
  todayWaterMl: number;
  weeklyProgressPct: number;
  sessionsThisWeekCount: number;
  weeklyGoal: number;
  stepsProgressPct: number;
  todaySteps: number;
  dailyStepsGoal: number;
  anyReminderActive: boolean;
  focusMealLog: () => void;
  scrollToWaterCard: () => void;
  switchWorkspaceView: (view: 'daily' | 'progress' | 'tools') => void;
  onAddWater: (ml: number) => void;
  onNavigateToProfile: () => void;
  onNavigateToWorkout: () => void;
}

export function TodayVitalsSection({
  lang,
  profile,
  recoveryScore,
  progress,
  consumedKcal,
  targetKcal,
  waterProgressPct,
  waterNumbersDisplay,
  waterUnitText,
  dailyWaterGoalMl,
  todayWaterMl,
  weeklyProgressPct,
  sessionsThisWeekCount,
  weeklyGoal,
  stepsProgressPct,
  todaySteps,
  dailyStepsGoal,
  anyReminderActive,
  focusMealLog,
  scrollToWaterCard,
  switchWorkspaceView,
  onAddWater,
  onNavigateToProfile,
  onNavigateToWorkout,
}: TodayVitalsSectionProps) {
  const t = getStrings(lang).today;
  const recoveryAnalysis = { score: recoveryScore };

  return (
      <section aria-labelledby="daily-vitals-heading" className="space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="daily-vitals-heading"
              className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]"
            >
              {t.vitalsTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {t.vitalsSubtitle}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
            <HeartPulse className="w-4 h-4 shrink-0" />
            <span>{t.vitalsReadinessLabel(recoveryAnalysis.score)}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Vital Card 1: Calories & Nutrition */}
          <article className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={() => (profile ? focusMealLog() : onNavigateToProfile())}
              className="w-full text-start flex flex-col gap-3 focus:outline-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {t.workspace.pulse.calories}
                  </span>
                </div>
                <VitalProgressRing
                  percent={profile ? Math.round(progress * 100) : 0}
                  strokeClass="text-amber-500 dark:text-amber-400"
                />
              </div>

              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  {profile ? (
                    <span className="font-mono tabular-nums" dir="ltr">
                      {consumedKcal} / {targetKcal}
                    </span>
                  ) : (
                    <span>{t.workspace.pulse.caloriesNoProfile}</span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {profile ? t.remaining(targetKcal - consumedKcal) : t.goToProfile}
                </p>
              </div>
            </button>

            <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => (profile ? focusMealLog() : onNavigateToProfile())}
                className="min-h-[36px] text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{profile ? t.vitalsActionLogMeal : t.vitalsActionSetupGoal}</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </div>
          </article>

          {/* Vital Card 2: Daily Water Hydration */}
          <article className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={scrollToWaterCard}
              className="w-full text-start flex flex-col gap-3 focus:outline-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200/70 dark:border-sky-800/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Droplets className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {t.workspace.pulse.water}
                  </span>
                </div>
                <VitalProgressRing
                  percent={waterProgressPct}
                  strokeClass="text-sky-500 dark:text-sky-400"
                />
              </div>

              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  <span className="font-mono tabular-nums" dir="ltr">
                    {waterNumbersDisplay}
                  </span>{' '}
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {waterUnitText}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {t.water.remaining(Math.max(0, dailyWaterGoalMl - todayWaterMl))}
                </p>
              </div>
            </button>

            <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={todayWaterMl >= MAX_DAILY_WATER_ML}
                title={
                  todayWaterMl >= MAX_DAILY_WATER_ML
                    ? t.water.maxReachedNote
                    : undefined
                }
                onClick={() => onAddWater(250)}
                className="pressable min-h-[36px] px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 disabled:opacity-45 disabled:cursor-not-allowed text-sky-700 dark:text-sky-300 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{t.vitalsActionAddWater}</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </div>
          </article>

          {/* Vital Card 3: Weekly Workouts & Streak */}
          <article className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={() => switchWorkspaceView('progress')}
              className="w-full text-start flex flex-col gap-3 focus:outline-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Dumbbell className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {t.workspace.pulse.workouts}
                  </span>
                </div>
                <VitalProgressRing
                  percent={weeklyProgressPct}
                  strokeClass="text-teal-600 dark:text-teal-400"
                />
              </div>

              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  <span className="font-mono tabular-nums" dir="ltr">
                    {sessionsThisWeekCount} / {weeklyGoal}
                  </span>{' '}
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {t.vitalsSessionsUnit}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {sessionsThisWeekCount >= weeklyGoal
                    ? t.weeklyTracker.goalReached
                    : t.weeklyTracker.remaining(Math.max(0, weeklyGoal - sessionsThisWeekCount))}
                </p>
              </div>
            </button>

            <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onNavigateToWorkout}
                className="min-h-[36px] text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
              >
                <span>{t.vitalsActionStartWorkout}</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </div>
          </article>

          {/* Vital Card 4: Daily Steps & Recovery Readiness */}
          <article className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={() => switchWorkspaceView('progress')}
              className="w-full text-start flex flex-col gap-3 focus:outline-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Footprints className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {t.workspace.pulse.steps}
                  </span>
                </div>
                <VitalProgressRing
                  percent={stepsProgressPct}
                  strokeClass="text-indigo-600 dark:text-indigo-400"
                />
              </div>

              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  <span className="font-mono tabular-nums" dir="ltr">
                    {todaySteps.toLocaleString('en-US')}
                  </span>{' '}
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    / {dailyStepsGoal.toLocaleString('en-US')} {t.vitalsStepsUnit}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {t.vitalsReadinessLabel(recoveryAnalysis.score)}
                  {anyReminderActive ? ` · ${t.workspace.pulse.remindersShortcut}` : ''}
                </p>
              </div>
            </button>

            <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => switchWorkspaceView('tools')}
                className="min-h-[36px] text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline inline-flex items-center gap-1"
              >
                <span>{t.vitalsActionSyncSteps}</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </div>
          </article>
        </div>
      </section>
  );
}

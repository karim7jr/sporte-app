import { Check, Dumbbell, Flame, Minus, Plus } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { getLocalEpochDay } from '../domain/nutrition';
import { Language, SavedWorkoutSession } from '../domain/types';

interface WeeklyFrequencyCardProps {
  lang: Language;
  todayEpochDay: number;
  workoutHistory: SavedWorkoutSession[];
  weeklyGoal: number;
  onUpdateWeeklyGoal: (goal: number) => void;
  onStartWorkout: () => void;
}

function getWeekStartEpochDay(epochDay: number, lang: Language): number {
  const jsDay = new Date(epochDay * 86_400_000).getUTCDay(); // 0=Sun..6=Sat
  const offset =
    lang === 'ar'
      ? (jsDay + 1) % 7 // Saturday = 0
      : (jsDay + 6) % 7; // Monday = 0
  return epochDay - offset;
}

export function calculateWeeklyConsistencyStreak(
  workoutHistory: SavedWorkoutSession[],
  weeklyGoal: number,
  todayEpochDay: number,
  lang: Language
): { streak: number; currentWeekMet: boolean } {
  const goal = Math.max(1, weeklyGoal);
  const currentWeekStart = getWeekStartEpochDay(todayEpochDay, lang);

  if (workoutHistory.length === 0) {
    return { streak: 0, currentWeekMet: false };
  }

  const sessionsPerWeek = new Map<number, number>();
  let earliestWeekStart = currentWeekStart;

  for (const session of workoutHistory) {
    const day = getLocalEpochDay(new Date(session.startedAt));
    const weekStart = getWeekStartEpochDay(day, lang);
    sessionsPerWeek.set(weekStart, (sessionsPerWeek.get(weekStart) ?? 0) + 1);
    if (weekStart < earliestWeekStart) {
      earliestWeekStart = weekStart;
    }
  }

  const currentWeekMet = (sessionsPerWeek.get(currentWeekStart) ?? 0) >= goal;
  let checkWeek = currentWeekMet ? currentWeekStart : currentWeekStart - 7;
  let streak = 0;

  while (checkWeek >= earliestWeekStart) {
    const count = sessionsPerWeek.get(checkWeek) ?? 0;
    if (count < goal) {
      break;
    }
    streak += 1;
    checkWeek -= 7;
  }

  return { streak, currentWeekMet };
}

export function WeeklyFrequencyCard({
  lang,
  todayEpochDay,
  workoutHistory,
  weeklyGoal,
  onUpdateWeeklyGoal,
  onStartWorkout,
}: WeeklyFrequencyCardProps) {
  const t = getStrings(lang).today.weeklyTracker;

  const weekStart = getWeekStartEpochDay(todayEpochDay, lang);
  const weekEnd = weekStart + 6;
  const weekEpochDays = Array.from({ length: 7 }, (_, i) => weekStart + i);

  const sessionsThisWeek = workoutHistory.filter((session) => {
    const day = getLocalEpochDay(new Date(session.startedAt));
    return day >= weekStart && day <= weekEnd;
  });

  const completedCount = sessionsThisWeek.length;
  const activeDays = new Set(
    sessionsThisWeek.map((s) => getLocalEpochDay(new Date(s.startedAt)))
  );

  const goalReached = completedCount >= weeklyGoal;
  const remaining = Math.max(0, weeklyGoal - completedCount);
  const { streak, currentWeekMet } = calculateWeeklyConsistencyStreak(
    workoutHistory,
    weeklyGoal,
    todayEpochDay,
    lang
  );

  const streakHint =
    streak === 0
      ? t.streakZero
      : currentWeekMet
      ? t.streakActiveThisWeek
      : t.streakActiveInProgress;

  const size = 96;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(1, Math.max(0, completedCount / Math.max(1, weeklyGoal)));
  const dashOffset = circumference * (1 - progress);

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Progress Ring + Consistency Streak + Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="relative w-24 h-24 shrink-0">
              <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="-rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  strokeWidth={strokeWidth}
                  className="stroke-slate-100 dark:stroke-[#1d283b]"
                />
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  strokeWidth={strokeWidth}
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                  className="stroke-teal-600 dark:stroke-teal-400 transition-[stroke-dashoffset] duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="sr-only">
                  {t.sessionsOfGoal(completedCount, weeklyGoal)}
                </span>
                <span
                  aria-hidden="true"
                  className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50"
                >
                  {completedCount}/{weeklyGoal}
                </span>
              </div>
            </div>

            {/* Visual Consistency Streak Counter next to Progress Ring */}
            <div
              aria-label={t.streakTitle}
              className="flex items-center gap-3 min-w-0"
            >
              <div
                className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                  streak > 0
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/80 text-amber-600 dark:text-amber-400'
                    : 'bg-slate-50 border-slate-200 dm-block text-slate-500 dark:text-slate-400'
                }`}
              >
                <Flame className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t.streakTitle}
                </p>
                <p
                  className={`text-lg sm:text-xl font-bold tabular-nums ${
                    streak > 0
                      ? 'text-slate-900 dark:text-slate-50'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.streakWeeks(streak)}
                </p>
                <p
                  className={`text-xs font-medium ${
                    streak > 0
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {streakHint}
                </p>
              </div>
            </div>
          </div>

          <div className="hidden sm:block h-12 w-px bg-slate-200 dark:bg-[#1d2738] shrink-0" aria-hidden="true" />

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
              <Dumbbell className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{t.title}</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
              {t.sessionsOfGoal(completedCount, weeklyGoal)}
            </p>
            <p
              className={`mt-0.5 text-xs sm:text-sm font-medium ${
                goalReached
                  ? 'text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {goalReached ? t.goalReached : t.remaining(remaining)}
            </p>
          </div>
        </div>

        {/* Goal Stepper + Action */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-300 me-1">
              {t.weeklyGoalLabel}
            </span>
            <button
              type="button"
              onClick={() => onUpdateWeeklyGoal(Math.max(1, weeklyGoal - 1))}
              disabled={weeklyGoal <= 1}
              aria-label={t.decreaseGoal}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-7 text-center font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {weeklyGoal}
            </span>
            <button
              type="button"
              onClick={() => onUpdateWeeklyGoal(Math.min(7, weeklyGoal + 1))}
              disabled={weeklyGoal >= 7}
              aria-label={t.increaseGoal}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {!goalReached && (
            <button
              type="button"
              onClick={onStartWorkout}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              {t.startWorkout}
            </button>
          )}
        </div>
      </div>

      {/* 7-Day Week Activity Strip */}
      <div className="mt-5 pt-4 border-t border-slate-100 dm-divider grid grid-cols-7 gap-2">
        {weekEpochDays.map((day, idx) => {
          const done = activeDays.has(day);
          const isToday = day === todayEpochDay;
          return (
            <div key={day} className="flex flex-col items-center gap-1.5">
              <span
                className={`text-xs font-medium ${
                  isToday
                    ? 'text-teal-700 dark:text-teal-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.daysShort[idx]}
              </span>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  done
                    ? 'bg-teal-700 text-white'
                    : isToday
                    ? 'border-2 border-teal-600 dark:border-teal-400 text-teal-700 dark:text-teal-300'
                    : 'bg-slate-100 dark:bg-[#1a2435] border border-transparent dark:border-[#27354b] text-slate-500 dark:text-slate-400'
                }`}
              >
                {done ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-current opacity-40" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

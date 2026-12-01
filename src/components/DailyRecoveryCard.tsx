import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  HeartPulse,
  Minus,
  Moon,
  Plus,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { analyzeDailyRecovery, TrendDirection } from '../domain/recoveryScore';
import {
  Language,
  RecoveryCheckIn,
  SavedWorkoutSession,
} from '../domain/types';

interface DailyRecoveryCardProps {
  lang: Language;
  todayEpochDay: number;
  checkIns: RecoveryCheckIn[];
  workoutHistory: SavedWorkoutSession[];
  onSaveCheckIn: (entry: {
    sleepHours: number;
    sleepQuality: 1 | 2 | 3 | 4 | 5;
    sorenessLevel: 1 | 2 | 3 | 4 | 5;
  }) => void;
  onStartWorkout: () => void;
}

function TrendIcon({ trend }: { trend: TrendDirection }) {
  if (trend === 'up') {
    return (
      <TrendingUp className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
    );
  }
  if (trend === 'down') {
    return (
      <TrendingDown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
    );
  }
  return (
    <Minus className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
  );
}

export function DailyRecoveryCard({
  lang,
  todayEpochDay,
  checkIns,
  workoutHistory,
  onSaveCheckIn,
  onStartWorkout,
}: DailyRecoveryCardProps) {
  const t = getStrings(lang).today.recovery;

  const analysis = useMemo(
    () =>
      analyzeDailyRecovery({
        todayEpochDay,
        checkIns,
        workoutHistory,
      }),
    [todayEpochDay, checkIns, workoutHistory]
  );

  const [isEditing, setIsEditing] = useState(!analysis.hasTodayCheckIn);
  const [sleepHours, setSleepHours] = useState<number>(
    analysis.todayCheckIn?.sleepHours ?? 7.5
  );
  const [sleepQuality, setSleepQuality] = useState<1 | 2 | 3 | 4 | 5>(
    analysis.todayCheckIn?.sleepQuality ?? 4
  );
  const [sorenessLevel, setSorenessLevel] = useState<1 | 2 | 3 | 4 | 5>(
    analysis.todayCheckIn?.sorenessLevel ?? 2
  );

  useEffect(() => {
    if (analysis.todayCheckIn) {
      setSleepHours(analysis.todayCheckIn.sleepHours);
      setSleepQuality(analysis.todayCheckIn.sleepQuality);
      setSorenessLevel(analysis.todayCheckIn.sorenessLevel);
      setIsEditing(false);
    } else {
      setIsEditing(true);
    }
  }, [analysis.todayCheckIn, todayEpochDay]);

  const rec = t.recommendations[analysis.readiness];

  const strokeColor =
    analysis.readiness === 'high_intensity'
      ? 'stroke-teal-600 dark:stroke-teal-400'
      : analysis.readiness === 'moderate'
      ? 'stroke-amber-500 dark:stroke-amber-400'
      : 'stroke-rose-500 dark:stroke-rose-400';

  const accentText =
    analysis.readiness === 'high_intensity'
      ? 'text-teal-700 dark:text-teal-300'
      : analysis.readiness === 'moderate'
      ? 'text-amber-700 dark:text-amber-300'
      : 'text-rose-700 dark:text-rose-300';

  const ringSize = 84;
  const strokeWidth = 7;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    circumference * (1 - Math.min(1, Math.max(0, analysis.score / 100)));

  const handleSave = () => {
    onSaveCheckIn({
      sleepHours,
      sleepQuality,
      sorenessLevel,
    });
    setIsEditing(false);
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      {/* Header + Score Ring + Recommendation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <div className="relative shrink-0" style={{ width: ringSize, height: ringSize }}>
            <svg
              width={ringSize}
              height={ringSize}
              viewBox={`0 0 ${ringSize} ${ringSize}`}
              className="-rotate-90"
            >
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                strokeWidth={strokeWidth}
                className="stroke-slate-100 dark:stroke-slate-800"
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                strokeWidth={strokeWidth}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                className={`${strokeColor} transition-[stroke-dashoffset] duration-300`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50 leading-none">
                {analysis.score}
              </span>
              <span className="mt-1 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                {t.scoreSuffix}
              </span>
            </div>
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <HeartPulse className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{t.title}</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className={analysis.hasTodayCheckIn ? 'text-teal-700 dark:text-teal-300' : ''}>
                {analysis.hasTodayCheckIn ? t.checkInSaved : t.checkInPrompt}
              </span>
            </div>

            <h3 className={`text-base sm:text-lg font-bold ${accentText}`}>
              {rec.headline}
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              {rec.detail}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {analysis.hasTodayCheckIn && !isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
            >
              {t.editCheckIn}
            </button>
          )}
          <button
            type="button"
            onClick={onStartWorkout}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span>{rec.cta}</span>
          </button>
        </div>
      </div>

      {/* Interactive Check-In Form (Sleep & Muscle Soreness) */}
      {isEditing && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Sleep Hours Stepper */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.sleepHoursLabel}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSleepHours((h) => Math.max(3, Number((h - 0.5).toFixed(1))))
                  }
                  aria-label="-0.5"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="flex-1 text-center font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {sleepHours.toFixed(1)}h
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSleepHours((h) => Math.min(12, Number((h + 0.5).toFixed(1))))
                  }
                  aria-label="+0.5"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Sleep Quality 1..5 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t.sleepQualityLabel}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {t.sleepQualities[sleepQuality - 1]}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as const).map((val) => {
                  const active = sleepQuality === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSleepQuality(val)}
                      className={`min-h-[44px] rounded-xl border font-mono text-sm font-semibold tabular-nums transition-colors ${
                        active
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Muscle Soreness 1..5 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t.sorenessLabel}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {t.sorenessLevels[sorenessLevel - 1]}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as const).map((val) => {
                  const active = sorenessLevel === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSorenessLevel(val)}
                      className={`min-h-[44px] rounded-xl border font-mono text-sm font-semibold tabular-nums transition-colors ${
                        active
                          ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>{t.saveCheckInBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* 3-Pillar Trend Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Moon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{t.pillars.sleepTitle}</span>
            </div>
            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {t.pillars.sleepValue(analysis.avgSleepHours)}
            </p>
          </div>
          <div className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
            <TrendIcon trend={analysis.sleepTrend} />
            <span>{t.trends[analysis.sleepTrend]}</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{t.pillars.sorenessTitle}</span>
            </div>
            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {t.pillars.sorenessValue(analysis.avgSoreness)}
            </p>
          </div>
          <div className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
            <TrendIcon trend={analysis.sorenessTrend} />
            <span>{t.trends[analysis.sorenessTrend]}</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Zap className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{t.pillars.intensityTitle}</span>
            </div>
            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {t.pillars.intensityValue(
                analysis.recentAvgRpe,
                analysis.recentSessions7d
              )}
            </p>
          </div>
          <div className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
            <TrendIcon trend={analysis.intensityTrend} />
            <span>{t.trends[analysis.intensityTrend]}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

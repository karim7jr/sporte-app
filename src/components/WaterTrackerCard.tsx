import { Bell, BookOpenCheck, Droplets, Minus, Plus, RotateCcw } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { MAX_DAILY_WATER_ML } from '../domain/nutrition';
import { Language } from '../domain/types';

interface WaterTrackerCardProps {
  lang: Language;
  todayWaterMl: number;
  dailyWaterGoalMl: number;
  onAddWater: (deltaMl: number) => void;
  onResetWater: () => void;
  onUpdateWaterGoal: (goalMl: number) => void;
  onNavigateToGuide?: () => void;
  onOpenReminders?: () => void;
}

export function WaterTrackerCard({
  lang,
  todayWaterMl,
  dailyWaterGoalMl,
  onAddWater,
  onResetWater,
  onUpdateWaterGoal,
  onNavigateToGuide,
  onOpenReminders,
}: WaterTrackerCardProps) {
  const fullToday = getStrings(lang).today;
  const t = fullToday.water;
  const reminderBtnLabel = fullToday.workspace.waterReminderBtn;

  const progressRatio =
    dailyWaterGoalMl > 0 ? Math.min(1, Math.max(0, todayWaterMl / dailyWaterGoalMl)) : 0;
  const pct = Math.round(progressRatio * 100);
  const leftMl = Math.max(0, dailyWaterGoalMl - todayWaterMl);
  const goalReached = todayWaterMl >= dailyWaterGoalMl;
  const maxReached = todayWaterMl >= MAX_DAILY_WATER_ML;
  const cupsLogged = Math.floor(todayWaterMl / 250);
  const goalCups = Math.max(1, Math.round(dailyWaterGoalMl / 250));

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 flex flex-col justify-between gap-5"
    >
      <div className="space-y-4">
        {/* Header + Goal Adjuster */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400">
              <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>{t.title}</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {t.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateWaterGoal(Math.max(1500, dailyWaterGoalMl - 250))}
              disabled={dailyWaterGoalMl <= 1500}
              aria-label={t.decreaseGoal}
              className="pressable min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="min-w-[68px] text-center text-xs font-semibold text-slate-800 dark:text-slate-200">
              <span className="font-mono tabular-nums" dir="ltr">
                {(dailyWaterGoalMl / 1000).toFixed(2).replace(/\.?0+$/, '')}
              </span>{' '}
              <span>{lang === 'ar' ? 'لتر' : 'L'}</span>
            </span>
            <button
              type="button"
              onClick={() => onUpdateWaterGoal(Math.min(5000, dailyWaterGoalMl + 250))}
              disabled={dailyWaterGoalMl >= 5000}
              aria-label={t.increaseGoal}
              className="pressable min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Progress Number & Bar */}
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
              <span className="font-mono tabular-nums" dir="ltr">
                {(todayWaterMl / 1000).toFixed(2).replace(/\.?0+$/, '')} /{' '}
                {(dailyWaterGoalMl / 1000).toFixed(2).replace(/\.?0+$/, '')}
              </span>{' '}
              <span>{lang === 'ar' ? 'لتر' : 'L'}</span>
            </p>
            <span
              className={`text-xs sm:text-sm font-semibold tabular-nums ${
                goalReached
                  ? 'text-teal-700 dark:text-teal-300'
                  : 'text-sky-700 dark:text-sky-300'
              }`}
            >
              {t.remaining(leftMl)}
            </span>
          </div>

          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>{t.progressMl(todayWaterMl, dailyWaterGoalMl)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{pct}%</span>
            <span aria-hidden="true">·</span>
            <span>{t.cupsLabel(cupsLogged, goalCups)}</span>
          </div>

          <div
            role="progressbar"
            aria-label={t.title}
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1a2435] overflow-hidden"
          >
            <div
              className={`h-full transition-[width] duration-300 ease-out ${
                goalReached
                  ? 'bg-teal-600 dark:bg-teal-400'
                  : 'bg-sky-600 dark:bg-sky-400'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Cup Segment Visual */}
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${Math.min(16, goalCups)}, minmax(0, 1fr))`,
          }}
          aria-hidden="true"
        >
          {Array.from({ length: Math.min(16, goalCups) }, (_, idx) => {
            const filled = idx < cupsLogged;
            return (
              <div
                key={idx}
                className={`h-2 rounded-sm transition-colors duration-200 ${
                  filled
                    ? goalReached
                      ? 'bg-teal-500 dark:bg-teal-400'
                      : 'bg-sky-500 dark:bg-sky-400'
                    : 'bg-slate-100 dark:bg-[#1a2435]'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Quick Action Buttons */}
      <div className="pt-4 border-t border-slate-100 dm-divider space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            disabled={maxReached}
            title={maxReached ? t.maxReachedNote : undefined}
            onClick={() => onAddWater(250)}
            className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t.add250}</span>
          </button>
          <button
            type="button"
            disabled={maxReached}
            title={maxReached ? t.maxReachedNote : undefined}
            onClick={() => onAddWater(500)}
            className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t.add500}</span>
          </button>
          <button
            type="button"
            disabled={maxReached}
            title={maxReached ? t.maxReachedNote : undefined}
            onClick={() => onAddWater(750)}
            className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-100 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t.add750}</span>
          </button>
        </div>
        {maxReached && (
          <p
            role="status"
            className="text-xs font-medium text-amber-700 dark:text-amber-300"
          >
            {t.maxReachedNote}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAddWater(-250)}
                disabled={todayWaterMl <= 0}
                className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <Minus className="w-3.5 h-3.5 shrink-0" />
                <span>{t.undo250}</span>
              </button>
              {todayWaterMl > 0 && (
                <button
                  type="button"
                  onClick={onResetWater}
                  className="pressable min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-slate-50 dark:hover:bg-[#1e293c] inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.resetToday}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {onOpenReminders && (
                <button
                  type="button"
                  onClick={onOpenReminders}
                  className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span>{reminderBtnLabel}</span>
                </button>
              )}
              {onNavigateToGuide && (
                <button
                  type="button"
                  onClick={onNavigateToGuide}
                  className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1.5"
                >
                  <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.openGuideBtn}</span>
                </button>
              )}
            </div>
        </div>
      </div>
    </section>
  );
}

import { useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { formatEpochDay, getLocalEpochDay } from '../domain/nutrition';
import { Language, SavedWorkoutSession, WeightUnit } from '../domain/types';
import { getUnitLabel, toDisplayVolume } from '../domain/units';

interface WorkoutCalendarCardProps {
  lang: Language;
  weightUnit: WeightUnit;
  todayEpochDay: number;
  workoutHistory: SavedWorkoutSession[];
  onStartWorkout: () => void;
}

function epochDayToYearMonth(epochDay: number): { year: number; month: number } {
  const d = new Date(epochDay * 86_400_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

function getMonthEpochRange(year: number, month: number) {
  const firstUtcMs = Date.UTC(year, month, 1);
  const firstEpochDay = Math.floor(firstUtcMs / 86_400_000);
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstJsDay = new Date(firstUtcMs).getUTCDay(); // 0=Sun..6=Sat
  return { firstEpochDay, daysInMonth, firstJsDay };
}

function formatMonthYear(year: number, month: number, lang: Language): string {
  const date = new Date(Date.UTC(year, month, 1));
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function WorkoutCalendarCard({
  lang,
  weightUnit,
  todayEpochDay,
  workoutHistory,
  onStartWorkout,
}: WorkoutCalendarCardProps) {
  const t = getStrings(lang).today.calendar;
  const unitLabel = getUnitLabel(weightUnit, lang);

  const todayYm = epochDayToYearMonth(todayEpochDay);
  const [viewYear, setViewYear] = useState(todayYm.year);
  const [viewMonth, setViewMonth] = useState(todayYm.month);
  const [selectedEpochDay, setSelectedEpochDay] = useState(todayEpochDay);

  const sessionsByDay = useMemo(() => {
    const map = new Map<number, SavedWorkoutSession[]>();
    for (const session of workoutHistory) {
      const day = getLocalEpochDay(new Date(session.startedAt));
      const existing = map.get(day);
      if (existing) {
        existing.push(session);
      } else {
        map.set(day, [session]);
      }
    }
    return map;
  }, [workoutHistory]);

  const { firstEpochDay, daysInMonth, firstJsDay } = useMemo(
    () => getMonthEpochRange(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  // Leading empty cells: Saturday-start for Arabic, Monday-start for English
  const leadingEmpty =
    lang === 'ar' ? (firstJsDay + 1) % 7 : (firstJsDay + 6) % 7;

  const { monthActiveDays, monthTotalSessions } = useMemo(() => {
    let activeDays = 0;
    let totalSessions = 0;
    for (let i = 0; i < daysInMonth; i++) {
      const list = sessionsByDay.get(firstEpochDay + i);
      if (list && list.length > 0) {
        activeDays += 1;
        totalSessions += list.length;
      }
    }
    return { monthActiveDays: activeDays, monthTotalSessions: totalSessions };
  }, [daysInMonth, firstEpochDay, sessionsByDay]);

  const stepMonth = (delta: number) => {
    const nextDate = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    const nextYear = nextDate.getUTCFullYear();
    const nextMonth = nextDate.getUTCMonth();
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    const nextRange = getMonthEpochRange(nextYear, nextMonth);
    if (nextYear === todayYm.year && nextMonth === todayYm.month) {
      setSelectedEpochDay(todayEpochDay);
    } else {
      setSelectedEpochDay(nextRange.firstEpochDay);
    }
  };

  const jumpToToday = () => {
    setViewYear(todayYm.year);
    setViewMonth(todayYm.month);
    setSelectedEpochDay(todayEpochDay);
  };

  const isCurrentMonth =
    viewYear === todayYm.year && viewMonth === todayYm.month;
  const selectedSessions = sessionsByDay.get(selectedEpochDay) ?? [];

  const PrevIcon = lang === 'ar' ? ChevronRight : ChevronLeft;
  const NextIcon = lang === 'ar' ? ChevronLeft : ChevronRight;

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400">
            <CalendarDays className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>{t.title}</span>
          </div>
          <p className="mt-1 text-xs sm:text-sm font-medium tabular-nums text-slate-800 dark:text-slate-200">
            {t.activeDaysCount(monthActiveDays, monthTotalSessions)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 max-w-full">
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={jumpToToday}
              className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
            >
              {t.todayBtn}
            </button>
          )}
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            aria-label={t.prevMonth}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 flex items-center justify-center transition-colors"
          >
            <PrevIcon className="w-4 h-4" />
          </button>
          <span className="min-w-[120px] text-center text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {formatMonthYear(viewYear, viewMonth, lang)}
          </span>
          <button
            type="button"
            onClick={() => stepMonth(1)}
            aria-label={t.nextMonth}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 flex items-center justify-center transition-colors"
          >
            <NextIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {t.weekdaysShort.map((dayLabel, i) => (
          <div
            key={`${dayLabel}-${i}`}
            className="text-center text-xs font-medium text-slate-500 dark:text-slate-400 pb-1"
          >
            {dayLabel}
          </div>
        ))}

        {/* Leading empty slots */}
        {Array.from({ length: leadingEmpty }, (_, i) => (
          <div key={`empty-${i}`} aria-hidden="true" />
        ))}

        {/* Month Days */}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const dayNum = i + 1;
          const epochDay = firstEpochDay + i;
          const daySessions = sessionsByDay.get(epochDay) ?? [];
          const hasWorkout = daySessions.length > 0;
          const isToday = epochDay === todayEpochDay;
          const isSelected = epochDay === selectedEpochDay;

          return (
            <button
              key={epochDay}
              type="button"
              onClick={() => setSelectedEpochDay(epochDay)}
              aria-pressed={isSelected}
              aria-label={`${formatEpochDay(epochDay, lang)}${
                hasWorkout ? ` (${daySessions.length})` : ''
              }`}
              className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs sm:text-sm font-mono tabular-nums transition-colors relative ${
                hasWorkout
                  ? 'bg-teal-600 dark:bg-teal-500 text-white font-semibold hover:bg-teal-700 dark:hover:bg-teal-600'
                  : isToday
                    ? 'border-2 border-teal-600 dark:border-teal-400 text-teal-700 dark:text-teal-300 font-bold hover:bg-teal-50/50 dark:hover:bg-teal-950/30'
                    : 'border border-transparent bg-slate-50 dm-block-interactive text-slate-700 dark:text-slate-300 hover:bg-slate-100'
              } ${
                isSelected
                  ? 'ring-2 ring-slate-900 dark:ring-slate-100 ring-offset-1 ring-offset-white dark:ring-offset-[#111824]'
                  : ''
              }`}
            >
              <span>{dayNum}</span>
              {hasWorkout ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] leading-none">
                  <Check className="w-3 h-3 stroke-[2.5]" />
                  {daySessions.length > 1 && <span>{daySessions.length}</span>}
                </span>
              ) : (
                <span className="h-3" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {/* Legend + Selected Day Details */}
      <div className="pt-4 border-t border-slate-100 dm-divider space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {formatEpochDay(selectedEpochDay, lang)}
          </span>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-teal-600 dark:bg-teal-500 inline-flex items-center justify-center text-white">
                <Check className="w-2.5 h-2.5" />
              </span>
              <span>{t.legendTrained}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded border-2 border-teal-600 dark:border-teal-400" />
              <span>{t.legendToday}</span>
            </span>
          </div>
        </div>

        {selectedSessions.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.noWorkoutsOnDay}
            </p>
            {selectedEpochDay === todayEpochDay && (
              <button
                type="button"
                onClick={onStartWorkout}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
              >
                {t.startWorkout}
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dm-divide-list">
            {selectedSessions.map((session) => {
              const sessionReps = session.exercises.reduce(
                (sum, ex) =>
                  sum + ex.sets.reduce((sSum, s) => sSum + (s.reps || 0), 0),
                0
              );
              return (
                <li
                  key={session.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {session.title[lang]}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.exercisesCount(session.exercises.length)} ·{' '}
                      {session.exercises.map((e) => e.exerciseName[lang]).join(' · ')}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                    {session.totalVolumeKg > 0 ? (
                      <>
                        <span className="font-mono tabular-nums">
                          {toDisplayVolume(session.totalVolumeKg, weightUnit).toLocaleString('en-US')}
                        </span>{' '}
                        <span>{unitLabel}</span>
                      </>
                    ) : (
                      getStrings(lang).workout.bodyweightSetsSummary(sessionReps)
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

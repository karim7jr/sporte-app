import { useMemo } from 'react';
import { TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getStrings } from '../domain/i18n';
import { getLocalEpochDay } from '../domain/nutrition';
import { Language, SavedWorkoutSession, WeightUnit } from '../domain/types';
import { getUnitLabel, toDisplayVolume } from '../domain/units';

interface WeeklyVolumeChartProps {
  lang: Language;
  weightUnit: WeightUnit;
  todayEpochDay: number;
  workoutHistory: SavedWorkoutSession[];
}

interface WeeklyBucket {
  label: string;
  rangeLabel: string;
  volumeDisplay: number;
  sessions: number;
}

function getWeekStartEpochDay(todayEpochDay: number, lang: Language): number {
  const jsDay = new Date(todayEpochDay * 86_400_000).getUTCDay();
  const offset = lang === 'ar' ? (jsDay + 1) % 7 : (jsDay + 6) % 7;
  return todayEpochDay - offset;
}

function formatShortDate(epochDay: number, lang: Language): string {
  const date = new Date(epochDay * 86_400_000);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function WeeklyVolumeChart({
  lang,
  weightUnit,
  todayEpochDay,
  workoutHistory,
}: WeeklyVolumeChartProps) {
  const t = getStrings(lang).today.volumeChart;
  const unitLabel = getUnitLabel(weightUnit, lang);

  const { buckets, totalMonthVolume, weekDeltaPct } = useMemo(() => {
    const currentWeekStart = getWeekStartEpochDay(todayEpochDay, lang);
    const weekStarts = [
      currentWeekStart - 21,
      currentWeekStart - 14,
      currentWeekStart - 7,
      currentWeekStart,
    ];

    const list: WeeklyBucket[] = weekStarts.map((start, idx) => {
      const end = start + 6;
      const inWeek = workoutHistory.filter((s) => {
        const d = getLocalEpochDay(new Date(s.startedAt));
        return d >= start && d <= end;
      });
      const volumeKg = inWeek.reduce((sum, s) => sum + s.totalVolumeKg, 0);
      return {
        label: idx === 3 ? t.thisWeekLabel : formatShortDate(start, lang),
        rangeLabel: `${formatShortDate(start, lang)} – ${formatShortDate(end, lang)}`,
        volumeDisplay: toDisplayVolume(volumeKg, weightUnit),
        sessions: inWeek.length,
      };
    });

    const total = list.reduce((sum, b) => sum + b.volumeDisplay, 0);
    const prev = list[2].volumeDisplay;
    const curr = list[3].volumeDisplay;
    const delta =
      prev > 0 ? Math.round(((curr - prev) / prev) * 100) : null;

    return { buckets: list, totalMonthVolume: total, weekDeltaPct: delta };
  }, [lang, t.thisWeekLabel, todayEpochDay, weightUnit, workoutHistory]);

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400">
            <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>{t.title}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t.subtitle}
          </p>
        </div>

        <div className="text-end">
          <p className="text-base sm:text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {t.totalMonth(totalMonthVolume, unitLabel)}
          </p>
          {weekDeltaPct !== null && (
            <p
              className={`text-xs font-mono font-semibold tabular-nums ${
                weekDeltaPct >= 0
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {weekDeltaPct >= 0 ? `+${weekDeltaPct}%` : `${weekDeltaPct}%`}
            </p>
          )}
        </div>
      </div>

      {totalMonthVolume === 0 && (
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          {t.emptyHint}
        </p>
      )}

      <div dir="ltr" className="w-full h-56">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={buckets}
            margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="strengthFitnessVolumeFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0d9488" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#94a3b8"
              strokeOpacity={0.2}
            />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: '#64748b', fontSize: 12 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={48}
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickFormatter={(v: number) =>
                v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
              }
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const item = payload[0].payload as WeeklyBucket;
                return (
                  <div
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    className="rounded-xl border border-slate-200 bg-white dm-modal px-3.5 py-2.5 shadow-sm text-xs space-y-1"
                  >
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {item.rangeLabel}
                    </p>
                    <p className="font-bold tabular-nums text-teal-700 dark:text-teal-300">
                      {t.volumeKg}:{' '}
                      <span className="font-mono tabular-nums">
                        {item.volumeDisplay.toLocaleString('en-US')}
                      </span>{' '}
                      <span>{unitLabel}</span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {t.sessionsCount(item.sessions)}
                    </p>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="volumeDisplay"
              stroke="#0d9488"
              strokeWidth={2.5}
              fill="url(#strengthFitnessVolumeFill)"
              dot={{ r: 4, fill: '#0d9488', strokeWidth: 2, stroke: '#ffffff' }}
              activeDot={{ r: 6, fill: '#0d9488', strokeWidth: 2, stroke: '#ffffff' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

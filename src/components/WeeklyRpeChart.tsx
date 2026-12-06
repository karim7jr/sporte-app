import { useMemo } from 'react';
import { Activity } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getStrings } from '../domain/i18n';
import { getLocalEpochDay } from '../domain/nutrition';
import { Language, SavedWorkoutSession } from '../domain/types';

interface WeeklyRpeChartProps {
  lang: Language;
  todayEpochDay: number;
  workoutHistory: SavedWorkoutSession[];
  onStartWorkout: () => void;
}

interface RpePoint {
  id: string;
  shortDate: string;
  fullDate: string;
  title: string;
  avgRpe: number;
  setsCount: number;
}

function formatShortDate(epochDay: number, lang: Language): string {
  const date = new Date(epochDay * 86_400_000);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function WeeklyRpeChart({
  lang,
  todayEpochDay,
  workoutHistory,
  onStartWorkout,
}: WeeklyRpeChartProps) {
  const t = getStrings(lang).today.rpeChart;

  const { points, monthlyAvgRpe } = useMemo(() => {
    const startEpochDay = todayEpochDay - 29;
    const recentSessions = workoutHistory
      .filter((session) => {
        const d = getLocalEpochDay(new Date(session.startedAt));
        return d >= startEpochDay && d <= todayEpochDay;
      })
      .sort((a, b) => a.startedAt - b.startedAt);

    const chartPoints: RpePoint[] = [];
    for (const session of recentSessions) {
      let rpeSum = 0;
      let rpeCount = 0;
      for (const ex of session.exercises) {
        for (const set of ex.sets) {
          if (typeof set.rpe === 'number' && Number.isFinite(set.rpe) && set.rpe > 0) {
            rpeSum += set.rpe;
            rpeCount += 1;
          }
        }
      }
      if (rpeCount === 0) continue;

      const epochDay = getLocalEpochDay(new Date(session.startedAt));
      const shortDate = formatShortDate(epochDay, lang);
      chartPoints.push({
        id: session.id,
        shortDate,
        fullDate: shortDate,
        title: session.title[lang],
        avgRpe: Number((rpeSum / rpeCount).toFixed(1)),
        setsCount: rpeCount,
      });
    }

    const overall =
      chartPoints.length > 0
        ? Number(
            (
              chartPoints.reduce((sum, p) => sum + p.avgRpe, 0) /
              chartPoints.length
            ).toFixed(1)
          )
        : null;

    return { points: chartPoints, monthlyAvgRpe: overall };
  }, [lang, todayEpochDay, workoutHistory]);

  const pointLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const pt of points) {
      map[pt.id] = pt.shortDate;
    }
    return map;
  }, [points]);

  const effortStatus =
    monthlyAvgRpe === null
      ? null
      : monthlyAvgRpe < 7
        ? { label: t.effortLight, color: 'text-sky-700 dark:text-sky-400' }
        : monthlyAvgRpe <= 8.5
          ? { label: t.effortOptimal, color: 'text-teal-700 dark:text-teal-400' }
          : { label: t.effortHigh, color: 'text-amber-700 dark:text-amber-400' };

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400">
            <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>{t.title}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t.subtitle}
          </p>
        </div>

        <div className="text-end">
          <p className="text-base sm:text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {monthlyAvgRpe !== null ? t.avgLabel(monthlyAvgRpe) : t.noDataBadge}
          </p>
          {effortStatus && (
            <p className={`text-xs font-medium ${effortStatus.color}`}>
              {effortStatus.label} · {t.sessionsCount(points.length)}
            </p>
          )}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="flex-1 min-h-[14rem] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 dm-block p-5 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
            {t.emptyHint}
          </p>
          <button
            type="button"
            onClick={onStartWorkout}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            {t.startWorkout}
          </button>
        </div>
      ) : (
        <div dir="ltr" className="w-full h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={points}
              margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#94a3b8"
                strokeOpacity={0.2}
              />
              <XAxis
                dataKey="id"
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#64748b', fontSize: 12 }}
                tickFormatter={(id: string) => pointLabelMap[id] ?? ''}
                interval="preserveStartEnd"
              />
              <YAxis
                domain={[5, 10]}
                ticks={[5, 6, 7, 8, 9, 10]}
                tickLine={false}
                axisLine={false}
                width={36}
                tick={{ fill: '#64748b', fontSize: 11 }}
              />
              <ReferenceLine
                y={8}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                strokeOpacity={0.45}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const item = payload[0].payload as RpePoint;
                  return (
                    <div
                      dir={lang === 'ar' ? 'rtl' : 'ltr'}
                      className="rounded-xl border border-slate-200 bg-white dm-modal px-3.5 py-2.5 shadow-sm text-xs space-y-1"
                    >
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {item.fullDate}
                      </p>
                      <p className="font-bold tabular-nums text-sky-700 dark:text-sky-300">
                        {t.rpeValue}:{' '}
                        <span className="font-mono tabular-nums" dir="ltr">
                          {item.avgRpe.toFixed(1)} / 10
                        </span>
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {t.setsLogged(item.setsCount)}
                      </p>
                    </div>
                  );
                }}
              />
              <Line
                type="monotone"
                dataKey="avgRpe"
                stroke="#0284c7"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#0284c7', strokeWidth: 2, stroke: '#ffffff' }}
                activeDot={{ r: 6, fill: '#0284c7', strokeWidth: 2, stroke: '#ffffff' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

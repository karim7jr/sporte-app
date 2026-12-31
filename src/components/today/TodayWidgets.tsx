export function TodaySubViewFallback() {
  return (
    <div className="space-y-4">
      <div className="h-36 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
      <div className="h-52 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
    </div>
  );
}

export function VitalProgressRing({
  percent,
  strokeClass,
}: {
  percent: number;
  strokeClass: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative w-11 h-11 flex items-center justify-center shrink-0"
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-11 h-11 -rotate-90">
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="3.5"
          className="stroke-slate-100 dark:stroke-[#1d293c]"
        />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={`${strokeClass} stroke-current transition-[stroke-dashoffset] duration-300 ease-out`}
        />
      </svg>
      <span className="absolute text-[10px] font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200">
        {clamped}%
      </span>
    </div>
  );
}

export function MacroItem({
  label,
  consumed,
  target,
  unit,
  barColor,
}: {
  label: string;
  consumed: number;
  target: number;
  unit: string;
  barColor: string;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((consumed / target) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs mb-1.5">
        <span className="font-medium text-slate-700 dark:text-slate-200">{label}</span>
        <span className="text-slate-600 dark:text-slate-300">
          <span className="font-mono tabular-nums" dir="ltr">
            {consumed} / {target}
          </span>{' '}
          <span>{unit}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#1a2435] overflow-hidden"
      >
        <div
          className={`h-full transition-[width] duration-300 ease-out ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

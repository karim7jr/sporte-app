import { Bell, BellOff, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { Language } from '../domain/types';

interface RestTimerBarProps {
  lang: Language;
  durationSec: number;
  remainingSec: number;
  isRunning: boolean;
  isPaused: boolean;
  justFinished: boolean;
  notificationPermission: NotificationPermission;
  onStart: (seconds?: number) => void;
  onPause: () => void;
  onReset: (seconds?: number) => void;
  onAdjust: (deltaSec: number) => void;
  onRequestNotifications: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const PRESETS = [60, 90, 120, 180];

export function RestTimerBar({
  lang,
  durationSec,
  remainingSec,
  isRunning,
  isPaused,
  justFinished,
  notificationPermission,
  onStart,
  onPause,
  onReset,
  onAdjust,
  onRequestNotifications,
}: RestTimerBarProps) {
  const t = getStrings(lang).timer;
  const progress =
    durationSec > 0
      ? Math.max(0, Math.min(1, (durationSec - remainingSec) / durationSec))
      : 0;

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 bg-white dm-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <Timer className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.title}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {justFinished ? t.finished : t.runningInBg}
            </p>
          </div>
        </div>

        {typeof Notification !== 'undefined' && (
          <button
            type="button"
            onClick={onRequestNotifications}
            disabled={notificationPermission === 'granted'}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {notificationPermission === 'granted' ? (
              <Bell className="w-4 h-4 text-teal-700 dark:text-teal-300" />
            ) : (
              <BellOff className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            )}
            <span>
              {notificationPermission === 'granted' ? t.alertsEnabled : t.enableAlerts}
            </span>
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <span
            className={`font-mono text-4xl font-bold tracking-tight tabular-nums ${
              justFinished
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {formatTime(remainingSec)}
          </span>
          <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            / {formatTime(durationSec)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onAdjust(-15)}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors"
          >
            -15{t.secondsSuffix}
          </button>
          <button
            type="button"
            onClick={() => onAdjust(15)}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors"
          >
            +15{t.secondsSuffix}
          </button>

          {isRunning ? (
            <button
              type="button"
              onClick={onPause}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Pause className="w-4 h-4" />
              <span>{t.pause}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStart()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{isPaused ? t.resume : t.start}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onReset()}
            aria-label={t.reset}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-50 inline-flex items-center justify-center transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={t.title}
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-4 h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#1a2435] overflow-hidden"
      >
        <div
          className="h-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-200"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {PRESETS.map((preset) => {
          const active = durationSec === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onStart(preset)}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-mono font-medium tabular-nums transition-colors ${
                active
                  ? 'bg-teal-50 dark:bg-[#10252b] text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-700/70'
                  : 'bg-slate-50 dm-block-interactive text-slate-600 dark:text-slate-300 border border-transparent hover:border-slate-200'
              }`}
            >
              {preset}
              {t.secondsSuffix}
            </button>
          );
        })}
      </div>
    </section>
  );
}

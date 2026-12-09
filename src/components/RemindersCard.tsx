import { Bell, BellRing, Check, Droplets, Dumbbell, Play } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import {
  Language,
  ReminderSettings,
  WaterReminderInterval,
} from '../domain/types';
import { ActiveReminderAlert } from '../hooks/useSmartReminders';

interface RemindersCardProps {
  lang: Language;
  settings: ReminderSettings;
  hasCompletedWorkoutToday: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  activeAlert: ActiveReminderAlert | null;
  onUpdateSettings: (patch: Partial<ReminderSettings>) => void;
  onRequestNotifications: () => void;
  onTestReminder: (type: 'water' | 'workout') => void;
  onDismissAlert: () => void;
  onQuickAddWater: (ml: number) => void;
  onStartWorkout: () => void;
}

const INTERVAL_OPTIONS: WaterReminderInterval[] = [60, 90, 120, 180];

function formatHourOption(h: number): string {
  return `${String(h).padStart(2, '0')}:00`;
}

export function RemindersCard({
  lang,
  settings,
  hasCompletedWorkoutToday,
  notificationPermission,
  activeAlert,
  onUpdateSettings,
  onRequestNotifications,
  onTestReminder,
  onDismissAlert,
  onQuickAddWater,
  onStartWorkout,
}: RemindersCardProps) {
  const t = getStrings(lang).today.reminders;

  const toggleDay = (day: number) => {
    const exists = settings.workoutDays.includes(day);
    const nextDays = exists
      ? settings.workoutDays.filter((d) => d !== day)
      : [...settings.workoutDays, day];
    onUpdateSettings({ workoutDays: nextDays });
  };

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5"
    >
      {/* Header + Device Notification Permission */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400">
            <Bell className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>{t.title}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t.subtitle}
          </p>
        </div>

        {notificationPermission === 'default' && (
          <button
            type="button"
            onClick={onRequestNotifications}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-[#10252b] text-xs font-semibold text-teal-800 dark:text-teal-200 hover:bg-teal-100/70 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" />
            <span>{t.enableAlertsBtn}</span>
          </button>
        )}

        {notificationPermission === 'granted' && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{t.alertsEnabledLabel}</span>
          </span>
        )}
      </div>

      {notificationPermission === 'denied' && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          {t.alertsBlockedLabel}
        </p>
      )}

      {/* Active In-App Reminder Banner */}
      {activeAlert && (
        <div
          role="status"
          className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-[#10252b] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {activeAlert.type === 'water' ? (
              <Droplets className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            ) : (
              <Dumbbell className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeAlert.type === 'water'
                  ? t.bannerWaterTitle
                  : t.bannerWorkoutTitle}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {activeAlert.type === 'water'
                  ? t.bannerWaterBody
                  : t.bannerWorkoutBody}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeAlert.type === 'water') {
                  onQuickAddWater(250);
                } else {
                  onStartWorkout();
                }
                onDismissAlert();
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap transition-colors"
            >
              {activeAlert.type === 'water'
                ? t.bannerWaterAction
                : t.bannerWorkoutAction}
            </button>
            <button
              type="button"
              onClick={onDismissAlert}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white transition-colors"
            >
              {t.dismissBtn}
            </button>
          </div>
        </div>
      )}

      {/* Water Reminder Block */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.waterToggleTitle}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.waterToggleDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.waterEnabled}
            aria-label={t.waterToggleTitle}
            onClick={() =>
              onUpdateSettings({
                waterEnabled: !settings.waterEnabled,
                lastWaterNotifiedAt: !settings.waterEnabled ? Date.now() : settings.lastWaterNotifiedAt,
              })
            }
            className="min-h-[44px] min-w-[48px] shrink-0 inline-flex items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                settings.waterEnabled
                  ? 'bg-sky-600 dark:bg-sky-500'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  settings.waterEnabled
                    ? lang === 'ar'
                      ? '-translate-x-6'
                      : 'translate-x-6'
                    : lang === 'ar'
                    ? '-translate-x-1'
                    : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {t.waterIntervalLabel}
            </span>
            <button
              type="button"
              onClick={() => onTestReminder('water')}
              className="min-h-[44px] px-2 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-1"
            >
              <Play className="w-3 h-3 shrink-0" />
              <span>{t.testWaterBtn}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {INTERVAL_OPTIONS.map((minutes) => {
              const active = settings.waterIntervalMinutes === minutes;
              return (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => onUpdateSettings({ waterIntervalMinutes: minutes })}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200'
                      : 'border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {t.intervals[minutes]}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-medium">{t.activeHoursLabel}</span>
            <label className="inline-flex items-center gap-1.5">
              <span>{t.fromHour}</span>
              <select
                aria-label={`${t.activeHoursLabel} ${t.fromHour}`}
                value={settings.waterStartHour}
                onChange={(e) => {
                  const start = Number(e.target.value);
                  onUpdateSettings({
                    waterStartHour: start,
                    waterEndHour: Math.max(start + 1, settings.waterEndHour),
                  });
                }}
                className="min-h-[44px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
              >
                {Array.from({ length: 18 }, (_, i) => i + 5).map((h) => (
                  <option key={h} value={h}>
                    {formatHourOption(h)}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>{t.toHour}</span>
              <select
                aria-label={`${t.activeHoursLabel} ${t.toHour}`}
                value={settings.waterEndHour}
                onChange={(e) =>
                  onUpdateSettings({
                    waterEndHour: Math.max(
                      settings.waterStartHour + 1,
                      Number(e.target.value)
                    ),
                  })
                }
                className="min-h-[44px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
              >
                {Array.from(
                  { length: 23 - settings.waterStartHour },
                  (_, i) => settings.waterStartHour + 1 + i
                ).map((h) => (
                  <option key={h} value={h}>
                    {formatHourOption(h)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Workout Reminder Block */}
      <div className="pt-4 border-t border-slate-100 dm-divider space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Dumbbell className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.workoutToggleTitle}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.workoutToggleDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.workoutEnabled}
            aria-label={t.workoutToggleTitle}
            onClick={() =>
              onUpdateSettings({ workoutEnabled: !settings.workoutEnabled })
            }
            className="min-h-[44px] min-w-[48px] shrink-0 inline-flex items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                settings.workoutEnabled
                  ? 'bg-teal-600 dark:bg-teal-500'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  settings.workoutEnabled
                    ? lang === 'ar'
                      ? '-translate-x-6'
                      : 'translate-x-6'
                    : lang === 'ar'
                    ? '-translate-x-1'
                    : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>{t.workoutTimeLabel}</span>
            <input
              type="time"
              value={settings.workoutTime}
              onChange={(e) => {
                if (e.target.value) {
                  onUpdateSettings({
                    workoutTime: e.target.value,
                    lastWorkoutNotifiedDay: undefined,
                  });
                }
              }}
              className="min-h-[44px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </label>

          <button
            type="button"
            onClick={() => onTestReminder('workout')}
            className="min-h-[44px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
          >
            <Play className="w-3 h-3 shrink-0" />
            <span>{t.testWorkoutBtn}</span>
          </button>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            {t.workoutDaysLabel}
          </span>
          <div className="grid grid-cols-7 gap-2">
            {t.weekdays.map(({ day, label }) => {
              const selected = settings.workoutDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleDay(day)}
                  className={`min-h-[44px] px-1 rounded-xl text-[11px] sm:text-xs font-semibold border transition-colors ${
                    selected
                      ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500'
                      : 'border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {hasCompletedWorkoutToday && (
          <p className="text-xs font-medium text-teal-700 dark:text-teal-300">
            {t.workoutCompletedTodayNote}
          </p>
        )}
      </div>
    </section>
  );
}

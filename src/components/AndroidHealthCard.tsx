import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  Flame,
  Footprints,
  HelpCircle,
  Minus,
  Plus,
  RefreshCw,
  Smartphone,
  Upload,
} from 'lucide-react';
import { ParsedHealthRecord, parseHealthExportFile } from '../domain/healthImport';
import { getStrings } from '../domain/i18n';
import {
  DailyActivityEntry,
  HealthSyncSource,
  Language,
} from '../domain/types';
import {
  filterLocalizedNumericInput,
  parseLocalizedInt,
} from '../utils/digits';

interface AndroidHealthCardProps {
  lang: Language;
  todayEpochDay: number;
  dailyActivity: DailyActivityEntry[];
  dailyStepsGoal: number;
  isNativeBridgeAvailable: boolean;
  onRequestNativeSync: () => boolean;
  onUpdateStepsGoal: (goal: number) => void;
  onSaveTodayActivity: (entry: {
    steps: number;
    activeCalories: number;
    source?: HealthSyncSource;
  }) => void;
  onImportHealthRecords: (records: ParsedHealthRecord[]) => {
    daysImported: number;
    sleepDaysSynced: number;
    weightDaysSynced: number;
  };
}

export function AndroidHealthCard({
  lang,
  todayEpochDay,
  dailyActivity,
  dailyStepsGoal,
  isNativeBridgeAvailable,
  onRequestNativeSync,
  onUpdateStepsGoal,
  onSaveTodayActivity,
  onImportHealthRecords,
}: AndroidHealthCardProps) {
  const t = getStrings(lang).today.androidHealth;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const todayEntry = dailyActivity.find((d) => d.dateEpochDay === todayEpochDay);
  const currentSteps = todayEntry?.steps ?? 0;
  const currentCalories = todayEntry?.activeCalories ?? 0;
  const source: HealthSyncSource = todayEntry?.source ?? 'manual';

  const [isEditing, setIsEditing] = useState(false);
  const [stepsInput, setStepsInput] = useState(String(currentSteps));
  const [caloriesInput, setCaloriesInput] = useState(String(currentCalories));
  const [showGuide, setShowGuide] = useState(false);
  const [stepsError, setStepsError] = useState<string | null>(null);
  const [caloriesError, setCaloriesError] = useState<string | null>(null);
  const savingManualRef = useRef(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setStepsInput(String(currentSteps));
      setCaloriesInput(String(currentCalories));
    }
  }, [currentSteps, currentCalories, isEditing]);

  const progress =
    dailyStepsGoal > 0
      ? Math.max(0, Math.min(1, currentSteps / dailyStepsGoal))
      : 0;
  const goalReached = currentSteps >= dailyStepsGoal;
  const remaining = Math.max(0, dailyStepsGoal - currentSteps);

  const handleQuickAddSteps = (delta: number) => {
    const nextSteps = Math.min(200_000, currentSteps + delta);
    const addedKcal = Math.round(delta * 0.04);
    const nextCalories = currentCalories + addedKcal;
    setStatusMessage(null);
    onSaveTodayActivity({
      steps: nextSteps,
      activeCalories: nextCalories,
      source: 'manual',
    });
  };

  const handleManualSave = (e: FormEvent) => {
    e.preventDefault();
    if (savingManualRef.current) return;
    const rawSteps = parseLocalizedInt(stepsInput);
    const rawCalories = parseLocalizedInt(caloriesInput);
    const nextStepsErr =
      !Number.isFinite(rawSteps) || rawSteps < 0 || rawSteps > 200_000
        ? t.stepsErrorRange
        : null;
    const nextCalErr =
      !Number.isFinite(rawCalories) || rawCalories < 0 || rawCalories > 20_000
        ? t.caloriesErrorRange
        : null;
    setStepsError(nextStepsErr);
    setCaloriesError(nextCalErr);
    if (nextStepsErr || nextCalErr) return;

    savingManualRef.current = true;
    try {
      setStatusMessage(null);
      onSaveTodayActivity({
        steps: rawSteps,
        activeCalories: rawCalories,
        source: 'manual',
      });
      setIsEditing(false);
    } finally {
      window.setTimeout(() => {
        savingManualRef.current = false;
      }, 250);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const MAX_HEALTH_FILE_BYTES = 5 * 1024 * 1024;
    if (!/\.(csv|json)$/i.test(file.name) || file.size > MAX_HEALTH_FILE_BYTES) {
      setStatusMessage({ type: 'error', text: t.importEmptyError });
      return;
    }

    try {
      const content = await file.text();
      const parsed = parseHealthExportFile(file.name, content, 'import');
      if (parsed.records.length === 0) {
        setStatusMessage({ type: 'error', text: t.importEmptyError });
        return;
      }
      const summary = onImportHealthRecords(parsed.records);
      setStatusMessage({
        type: 'success',
        text: t.importSuccess(
          summary.daysImported,
          summary.sleepDaysSynced,
          summary.weightDaysSynced
        ),
      });
    } catch {
      setStatusMessage({ type: 'error', text: t.importEmptyError });
    }
  };

  const handleNativeSync = () => {
    const synced = onRequestNativeSync();
    if (synced) {
      setStatusMessage({ type: 'success', text: t.nativeSyncedNotice });
    }
  };

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="text-slate-700 dark:text-slate-200">{t.title}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                source === 'health_connect'
                  ? 'text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-300'
              }
            >
              {t.sourceLabels[source]}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          {isNativeBridgeAvailable && (
            <button
              type="button"
              onClick={handleNativeSync}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 sm:whitespace-nowrap text-start transition-colors"
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>{t.nativeSyncBtn}</span>
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 sm:whitespace-nowrap text-start transition-colors"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>{t.importBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 sm:whitespace-nowrap text-start transition-colors"
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>{t.howToExportBtn}</span>
          </button>
        </div>
      </div>

      {showGuide && (
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed rounded-xl bg-slate-50 dm-block p-3.5 border border-slate-200">
          {t.howToExportBody}
        </p>
      )}

      {statusMessage && (
        <p
          role="status"
          className={`text-xs sm:text-sm font-medium rounded-xl p-3 border ${
            statusMessage.type === 'success'
              ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-900 text-teal-800 dark:text-teal-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
          }`}
        >
          {statusMessage.text}
        </p>
      )}

      {/* Steps & Active Burn Summary */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center pt-1">
        <div className="md:col-span-8 space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Footprints className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{t.stepsLabel}</span>
            </div>
            <span
              className={`text-xs font-medium tabular-nums ${
                goalReached
                  ? 'text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {goalReached ? t.goalReached : t.remainingSteps(remaining)}
            </span>
          </div>

          <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
            <span className="font-mono tabular-nums" dir="ltr">
              {currentSteps.toLocaleString('en-US')} / {dailyStepsGoal.toLocaleString('en-US')}
            </span>{' '}
            <span>{lang === 'ar' ? 'خطوة' : 'steps'}</span>
          </p>

          <div
            role="progressbar"
            aria-label={t.stepsLabel}
            aria-valuenow={Math.round(progress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1a2435] overflow-hidden"
          >
            <div
              className="h-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-200"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>

        <div className="md:col-span-4 flex flex-col sm:flex-row md:flex-col justify-between gap-3 md:border-s md:border-slate-100 md:dark:border-[#1d2738] md:ps-5">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{t.activeBurnLabel}</span>
            </div>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-50">
              <span className="font-mono tabular-nums">
                {currentCalories.toLocaleString('en-US')}
              </span>{' '}
              <span>{lang === 'ar' ? 'سعرة' : 'kcal'}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-300 me-1">
              {t.stepsGoalLabel}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateStepsGoal(Math.max(2000, dailyStepsGoal - 500))
              }
              disabled={dailyStepsGoal <= 2000}
              aria-label={t.decreaseStepsGoal}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="min-w-[54px] text-center font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {dailyStepsGoal.toLocaleString('en-US')}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateStepsGoal(Math.min(30000, dailyStepsGoal + 500))
              }
              disabled={dailyStepsGoal >= 30000}
              aria-label={t.increaseStepsGoal}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Actions & Manual Edit */}
      <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-slate-100 dm-divider">
        <button
          type="button"
          onClick={() => handleQuickAddSteps(1000)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap transition-colors"
        >
          {t.quickAdd1k}
        </button>
        <button
          type="button"
          onClick={() => handleQuickAddSteps(2500)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap transition-colors"
        >
          {t.quickAdd2500}
        </button>
        <button
          type="button"
          onClick={() => setIsEditing((v) => !v)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap transition-colors"
        >
          {t.editTodayBtn}
        </button>
      </div>

      {isEditing && (
        <form
          onSubmit={handleManualSave}
          noValidate
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1"
        >
          <div className="space-y-1">
            <label
              htmlFor="android-health-steps"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t.stepsInputLabel}
            </label>
            <input
              id="android-health-steps"
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={stepsInput}
              aria-invalid={Boolean(stepsError)}
              aria-describedby={stepsError ? 'android-health-steps-err' : undefined}
              onChange={(e) => {
                setStepsInput(filterLocalizedNumericInput(e.target.value, false));
                if (stepsError) setStepsError(null);
              }}
              className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                stepsError ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
              }`}
            />
            {stepsError && (
              <p
                id="android-health-steps-err"
                role="alert"
                className="text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {stepsError}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <label
              htmlFor="android-health-calories"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t.caloriesInputLabel}
            </label>
            <input
              id="android-health-calories"
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={caloriesInput}
              aria-invalid={Boolean(caloriesError)}
              aria-describedby={caloriesError ? 'android-health-calories-err' : undefined}
              onChange={(e) => {
                setCaloriesInput(filterLocalizedNumericInput(e.target.value, false));
                if (caloriesError) setCaloriesError(null);
              }}
              className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                caloriesError ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
              }`}
            />
            {caloriesError && (
              <p
                id="android-health-calories-err"
                role="alert"
                className="text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {caloriesError}
              </p>
            )}
          </div>
          <div className="flex items-start sm:pt-5">
            <button
              type="submit"
              className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>{t.saveTodayBtn}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

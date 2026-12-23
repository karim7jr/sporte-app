import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  ChefHat,
  ChevronRight,
  Crown,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Headphones,
  HeartPulse,
  Home,
  LayoutDashboard,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Smartphone,
  Sparkles,
  Trash2,
  Watch,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../domain/appVersion';
import { ParsedHealthRecord } from '../domain/healthImport';
import { getStrings } from '../domain/i18n';
import { isProPlan } from '../domain/monetization';
import {
  clearFormDraft,
  filterLocalizedNumericInput,
  loadFormDraft,
  parseLocalizedFloat,
  saveFormDraft,
} from '../utils/digits';

const MEAL_DRAFT_KEY = 'sf_meal_draft_v1';

interface MealDraft {
  name: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
}

interface MealFieldErrors {
  name?: string;
  kcal?: string;
  protein?: string;
  carbs?: string;
  fat?: string;
}
import {
  formatEpochDay,
  getLocalEpochDay,
  MAX_DAILY_WATER_ML,
  MAX_MEAL_KCAL,
  MAX_MEAL_MACRO_G,
  ProfileValidator,
} from '../domain/nutrition';
import { analyzeDailyRecovery } from '../domain/recoveryScore';
import {
  DailyActivityEntry,
  HealthSyncSource,
  Language,
  MealEntry,
  PlanTier,
  RecoveryCheckIn,
  ReminderSettings,
  SavedRunSession,
  SavedWorkoutSession,
  SubscriptionRecord,
  UserProfile,
  WaterIntakeEntry,
  WeightEntry,
  WeightUnit,
} from '../domain/types';
import {
  formatWeightNumber,
  fromDisplayWeight,
  getUnitLabel,
} from '../domain/units';
import { ActiveReminderAlert } from '../hooks/useSmartReminders';
import { AppCoverShowcase } from './AppCoverShowcase';
import { DailyFitnessTipCard } from './DailyFitnessTipCard';
import { GoogleAdSenseBanner } from './GoogleAdSenseBanner';
import { UnitToggle } from './UnitToggle';
import { WaterTrackerCard } from './WaterTrackerCard';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const AndroidHealthCard = lazyWithRetry(() =>
  import('./AndroidHealthCard').then((m) => ({ default: m.AndroidHealthCard }))
);
const DailyRecoveryCard = lazyWithRetry(() =>
  import('./DailyRecoveryCard').then((m) => ({ default: m.DailyRecoveryCard }))
);
const MembershipSummaryCard = lazyWithRetry(() =>
  import('./MembershipSummaryCard').then((m) => ({ default: m.MembershipSummaryCard }))
);
const RemindersCard = lazyWithRetry(() =>
  import('./RemindersCard').then((m) => ({ default: m.RemindersCard }))
);
const WeeklyFrequencyCard = lazyWithRetry(() =>
  import('./WeeklyFrequencyCard').then((m) => ({ default: m.WeeklyFrequencyCard }))
);
const WeeklyRpeChart = lazyWithRetry(() =>
  import('./WeeklyRpeChart').then((m) => ({ default: m.WeeklyRpeChart }))
);
const WeeklyVolumeChart = lazyWithRetry(() =>
  import('./WeeklyVolumeChart').then((m) => ({ default: m.WeeklyVolumeChart }))
);
const WorkoutCalendarCard = lazyWithRetry(() =>
  import('./WorkoutCalendarCard').then((m) => ({ default: m.WorkoutCalendarCard }))
);

function TodaySubViewFallback() {
  return (
    <div className="space-y-4">
      <div className="h-36 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
      <div className="h-52 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
    </div>
  );
}

type TodayWorkspaceView = 'daily' | 'progress' | 'tools';

interface TodayTabProps {
  lang: Language;
  weightUnit: WeightUnit;
  planTier: PlanTier;
  subscription: SubscriptionRecord | null;
  onChangeWeightUnit: (unit: WeightUnit) => void;
  todayEpochDay: number;
  profile: UserProfile | null;
  meals: MealEntry[];
  weights: WeightEntry[];
  workoutHistory: SavedWorkoutSession[];
  runHistory?: SavedRunSession[];
  recoveryCheckIns: RecoveryCheckIn[];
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
  weeklyGoal: number;
  onUpdateWeeklyGoal: (goal: number) => void;
  onSaveRecoveryCheckIn: (entry: {
    sleepHours: number;
    sleepQuality: 1 | 2 | 3 | 4 | 5;
    sorenessLevel: 1 | 2 | 3 | 4 | 5;
  }) => void;
  onAddMeal: (meal: {
    name: string;
    kcal: number;
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
  }) => void;
  onUpdateMeal?: (
    id: string,
    patch: {
      name: string;
      kcal: number;
      proteinG?: number;
      carbsG?: number;
      fatG?: number;
    }
  ) => void;
  onDeleteMeal: (id: string) => void;
  onLogWeight: (weightKg: number) => void;
  onNavigateToProfile: () => void;
  onNavigateToWorkout: () => void;
  onNavigateToCatalog?: () => void;
  onNavigateToHomeWorkouts?: () => void;
  onNavigateToWeightLoss?: () => void;
  onNavigateToRehab?: () => void;
  onNavigateToRecipes?: () => void;
  onNavigateToNutritionGuide?: () => void;
  onNavigateToRunTracker?: () => void;
  waterIntake: WaterIntakeEntry[];
  dailyWaterGoalMl: number;
  onAddWater: (deltaMl: number) => void;
  onResetWater: () => void;
  onUpdateWaterGoal: (goalMl: number) => void;
  reminderSettings: ReminderSettings;
  notificationPermission: NotificationPermission | 'unsupported';
  activeReminderAlert: ActiveReminderAlert | null;
  onUpdateReminderSettings: (patch: Partial<ReminderSettings>) => void;
  onRequestReminderNotifications: () => void;
  onTestReminder: (type: 'water' | 'workout') => void;
  onDismissReminderAlert: () => void;
  onOpenAssistant?: () => void;
  onOpenUpdates?: () => void;
  onOpenSupport?: () => void;
  onOpenProModal: () => void;
}

function getWeekStartEpoch(epochDay: number, lang: Language): number {
  const jsDay = new Date(epochDay * 86_400_000).getUTCDay();
  const offset = lang === 'ar' ? (jsDay + 1) % 7 : (jsDay + 6) % 7;
  return epochDay - offset;
}

export function TodayTab({
  lang,
  weightUnit,
  planTier,
  subscription,
  onChangeWeightUnit,
  todayEpochDay,
  profile,
  meals,
  weights,
  workoutHistory,
  runHistory = [],
  recoveryCheckIns,
  dailyActivity,
  dailyStepsGoal,
  isNativeBridgeAvailable,
  onRequestNativeSync,
  onUpdateStepsGoal,
  onSaveTodayActivity,
  onImportHealthRecords,
  weeklyGoal,
  onUpdateWeeklyGoal,
  onSaveRecoveryCheckIn,
  onAddMeal,
  onUpdateMeal,
  onDeleteMeal,
  onLogWeight,
  onNavigateToProfile,
  onNavigateToWorkout,
  onNavigateToCatalog,
  onNavigateToHomeWorkouts,
  onNavigateToWeightLoss,
  onNavigateToRehab,
  onNavigateToRecipes,
  onNavigateToNutritionGuide,
  onNavigateToRunTracker,
  waterIntake,
  dailyWaterGoalMl,
  onAddWater,
  onResetWater,
  onUpdateWaterGoal,
  reminderSettings,
  notificationPermission,
  activeReminderAlert,
  onUpdateReminderSettings,
  onRequestReminderNotifications,
  onTestReminder,
  onDismissReminderAlert,
  onOpenAssistant,
  onOpenUpdates,
  onOpenSupport,
  onOpenProModal,
}: TodayTabProps) {
  const allStrings = getStrings(lang);
  const t = allStrings.today;
  const uStrings = allStrings.updates;
  const sStrings = allStrings.support;
  const runStrings = allStrings.running;
  const unitLabel = getUnitLabel(weightUnit, lang);

  const [workspaceView, setWorkspaceView] = useState<TodayWorkspaceView>('daily');
  const [hasAnimatedWorkspace, setHasAnimatedWorkspace] = useState(false);
  const mealFormRef = useRef<HTMLInputElement | null>(null);
  const waterSectionRef = useRef<HTMLDivElement | null>(null);
  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const switchWorkspaceView = (nextView: TodayWorkspaceView) => {
    setHasAnimatedWorkspace(true);
    setWorkspaceView(nextView);
  };
  const focusMealLog = () => {
    switchWorkspaceView('daily');
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      mealFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      mealFormRef.current?.focus();
    }, 60);
  };
  const scrollToWaterCard = () => {
    switchWorkspaceView('daily');
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      waterSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const initialMealDraftRef = useRef<MealDraft | null>(
    loadFormDraft<MealDraft>(MEAL_DRAFT_KEY)
  );
  const [mealName, setMealName] = useState(initialMealDraftRef.current?.name ?? '');
  const [mealKcal, setMealKcal] = useState(initialMealDraftRef.current?.kcal ?? '');
  const [mealProtein, setMealProtein] = useState(initialMealDraftRef.current?.protein ?? '');
  const [mealCarbs, setMealCarbs] = useState(initialMealDraftRef.current?.carbs ?? '');
  const [mealFat, setMealFat] = useState(initialMealDraftRef.current?.fat ?? '');
  const [mealDraftRestored, setMealDraftRestored] = useState(() =>
    Boolean(
      initialMealDraftRef.current?.name ||
        initialMealDraftRef.current?.kcal ||
        initialMealDraftRef.current?.protein ||
        initialMealDraftRef.current?.carbs ||
        initialMealDraftRef.current?.fat
    )
  );
  const [mealFieldErrors, setMealFieldErrors] = useState<MealFieldErrors>({});

  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editMealName, setEditMealName] = useState('');
  const [editMealKcal, setEditMealKcal] = useState('');
  const [editMealProtein, setEditMealProtein] = useState('');
  const [editMealCarbs, setEditMealCarbs] = useState('');
  const [editMealFat, setEditMealFat] = useState('');
  const [editMealFieldErrors, setEditMealFieldErrors] = useState<MealFieldErrors>({});

  const [weightInput, setWeightInput] = useState('');
  const [weightError, setWeightError] = useState<string | null>(null);

  const submittingMealRef = useRef(false);
  const savingEditMealRef = useRef(false);
  const submittingWeightRef = useRef(false);

  useEffect(() => {
    if (mealName || mealKcal || mealProtein || mealCarbs || mealFat) {
      saveFormDraft<MealDraft>(MEAL_DRAFT_KEY, {
        name: mealName,
        kcal: mealKcal,
        protein: mealProtein,
        carbs: mealCarbs,
        fat: mealFat,
      });
    } else {
      clearFormDraft(MEAL_DRAFT_KEY);
    }
  }, [mealName, mealKcal, mealProtein, mealCarbs, mealFat]);

  const todayMeals = meals
    .filter((m) => m.dateEpochDay === todayEpochDay)
    .sort((a, b) => b.loggedAt - a.loggedAt);

  const todayRunKm = runHistory
    .filter((r) => getLocalEpochDay(new Date(r.startedAt)) === todayEpochDay)
    .reduce((sum, r) => sum + r.distanceKm, 0);

  const todayWaterMl =
    waterIntake.find((w) => w.dateEpochDay === todayEpochDay)?.ml ?? 0;

  const todaySteps =
    dailyActivity.find((a) => a.dateEpochDay === todayEpochDay)?.steps ?? 0;

  const hasCompletedWorkoutToday = workoutHistory.some(
    (s) => getLocalEpochDay(new Date(s.startedAt)) === todayEpochDay
  );

  const sessionsThisWeekCount = useMemo(() => {
    const weekStart = getWeekStartEpoch(todayEpochDay, lang);
    const weekEnd = weekStart + 6;
    return workoutHistory.filter((s) => {
      const d = getLocalEpochDay(new Date(s.startedAt));
      return d >= weekStart && d <= weekEnd;
    }).length;
  }, [lang, todayEpochDay, workoutHistory]);

  const consumedKcal = todayMeals.reduce((sum, m) => sum + m.kcal, 0);
  const consumedProtein = todayMeals.reduce((sum, m) => sum + (m.proteinG ?? 0), 0);
  const consumedCarbs = todayMeals.reduce((sum, m) => sum + (m.carbsG ?? 0), 0);
  const consumedFat = todayMeals.reduce((sum, m) => sum + (m.fatG ?? 0), 0);

  const targetKcal = profile?.targetKcal ?? 0;
  const progress =
    targetKcal > 0 ? Math.max(0, Math.min(1, consumedKcal / targetKcal)) : 0;
  const isOverTarget = targetKcal > 0 && consumedKcal > targetKcal;

  const waterProgressPct =
    dailyWaterGoalMl > 0
      ? Math.min(100, Math.round((todayWaterMl / dailyWaterGoalMl) * 100))
      : 0;
  const weeklyProgressPct =
    weeklyGoal > 0
      ? Math.min(100, Math.round((sessionsThisWeekCount / weeklyGoal) * 100))
      : 0;
  const stepsProgressPct =
    dailyStepsGoal > 0
      ? Math.min(100, Math.round((todaySteps / dailyStepsGoal) * 100))
      : 0;

  const recoveryAnalysis = useMemo(
    () =>
      analyzeDailyRecovery({
        todayEpochDay,
        checkIns: recoveryCheckIns,
        workoutHistory,
      }),
    [todayEpochDay, recoveryCheckIns, workoutHistory]
  );

  const validateMealInputs = (
    rawName: string,
    rawKcal: string,
    rawProtein: string,
    rawCarbs: string,
    rawFat: string
  ):
    | {
        ok: true;
        payload: {
          name: string;
          kcal: number;
          proteinG?: number;
          carbsG?: number;
          fatG?: number;
        };
      }
    | { ok: false; fieldErrors: MealFieldErrors } => {
    const fieldErrors: MealFieldErrors = {};
    const cleanName = rawName.trim();
    if (!cleanName) {
      fieldErrors.name = t.mealErrorNameEmpty;
    }

    const trimmedKcal = rawKcal.trim();
    const kcal = trimmedKcal ? parseLocalizedFloat(trimmedKcal) : Number.NaN;
    if (!trimmedKcal) {
      fieldErrors.kcal = t.mealErrorKcalEmpty;
    } else if (!Number.isFinite(kcal) || kcal <= 0 || kcal > MAX_MEAL_KCAL) {
      fieldErrors.kcal = t.mealErrorKcalRange;
    }

    const parseOptionalMacro = (
      raw: string
    ): { valid: true; value: number | undefined } | { valid: false } => {
      const trimmed = raw.trim();
      if (!trimmed) return { valid: true, value: undefined };
      const num = parseLocalizedFloat(trimmed);
      if (!Number.isFinite(num) || num < 0 || num > MAX_MEAL_MACRO_G) {
        return { valid: false };
      }
      const rounded = Math.round(num);
      return { valid: true, value: rounded > 0 ? rounded : undefined };
    };

    const p = parseOptionalMacro(rawProtein);
    const c = parseOptionalMacro(rawCarbs);
    const f = parseOptionalMacro(rawFat);
    if (!p.valid) fieldErrors.protein = t.mealErrorMacroRangeShort;
    if (!c.valid) fieldErrors.carbs = t.mealErrorMacroRangeShort;
    if (!f.valid) fieldErrors.fat = t.mealErrorMacroRangeShort;

    if (
      fieldErrors.name ||
      fieldErrors.kcal ||
      fieldErrors.protein ||
      fieldErrors.carbs ||
      fieldErrors.fat
    ) {
      return { ok: false, fieldErrors };
    }

    return {
      ok: true,
      payload: {
        name: cleanName.slice(0, 120),
        kcal: Math.round(kcal),
        proteinG: p.valid ? p.value : undefined,
        carbsG: c.valid ? c.value : undefined,
        fatG: f.valid ? f.value : undefined,
      },
    };
  };

  const handleMealSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submittingMealRef.current) return;
    const result = validateMealInputs(
      mealName,
      mealKcal,
      mealProtein,
      mealCarbs,
      mealFat
    );
    if (result.ok === false) {
      setMealFieldErrors(result.fieldErrors);
      return;
    }
    submittingMealRef.current = true;
    try {
      setMealFieldErrors({});
      setMealDraftRestored(false);
      onAddMeal(result.payload);
      clearFormDraft(MEAL_DRAFT_KEY);
      setMealName('');
      setMealKcal('');
      setMealProtein('');
      setMealCarbs('');
      setMealFat('');
    } finally {
      window.setTimeout(() => {
        submittingMealRef.current = false;
      }, 250);
    }
  };

  const startEditMeal = (meal: MealEntry) => {
    setEditingMealId(meal.id);
    setEditMealName(meal.name);
    setEditMealKcal(String(meal.kcal));
    setEditMealProtein(meal.proteinG ? String(meal.proteinG) : '');
    setEditMealCarbs(meal.carbsG ? String(meal.carbsG) : '');
    setEditMealFat(meal.fatG ? String(meal.fatG) : '');
    setEditMealFieldErrors({});
  };

  const handleSaveEditedMeal = (e: FormEvent, mealId: string) => {
    e.preventDefault();
    if (savingEditMealRef.current) return;
    const result = validateMealInputs(
      editMealName,
      editMealKcal,
      editMealProtein,
      editMealCarbs,
      editMealFat
    );
    if (result.ok === false) {
      setEditMealFieldErrors(result.fieldErrors);
      return;
    }
    savingEditMealRef.current = true;
    try {
      setEditMealFieldErrors({});
      onUpdateMeal?.(mealId, result.payload);
      setEditingMealId(null);
    } finally {
      window.setTimeout(() => {
        savingEditMealRef.current = false;
      }, 250);
    }
  };

  const handleWeightSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submittingWeightRef.current) return;
    const raw = parseLocalizedFloat(weightInput);
    const weightKg = fromDisplayWeight(raw, weightUnit);
    const errs = ProfileValidator.validate(25, weightKg, 175);
    if (errs.weight) {
      setWeightError(t.weightError(weightUnit));
      return;
    }
    submittingWeightRef.current = true;
    try {
      setWeightError(null);
      onLogWeight(Number(weightKg.toFixed(2)));
      setWeightInput('');
    } finally {
      window.setTimeout(() => {
        submittingWeightRef.current = false;
      }, 250);
    }
  };

  const recentWeights = [...weights]
    .sort((a, b) => b.dateEpochDay - a.dateEpochDay)
    .slice(0, 5);

  const waterNumbersDisplay = `${(todayWaterMl / 1000)
    .toFixed(2)
    .replace(/\.?0+$/, '')} / ${(dailyWaterGoalMl / 1000)
    .toFixed(2)
    .replace(/\.?0+$/, '')}`;
  const waterUnitText = lang === 'ar' ? 'لتر' : 'L';

  const anyReminderActive =
    reminderSettings.waterEnabled || reminderSettings.workoutEnabled;

  return (
    <div className="space-y-6">
      {/* Page Title & Weight Unit */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
            {t.title}
          </p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {formatEpochDay(todayEpochDay, lang)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenProModal}
            className={`pressable min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              isProPlan(planTier)
                ? 'border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 hover:bg-teal-100'
                : 'border border-slate-200 bg-white dm-btn-secondary text-slate-800 dark:text-slate-100 hover:border-teal-400'
            }`}
          >
            <Crown className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>
              {planTier === 'coach_monthly'
                ? allStrings.monetization.quickCoachBadge
                : isProPlan(planTier)
                ? allStrings.monetization.quickProBadge
                : allStrings.monetization.quickFreeBadge}
            </span>
          </button>
          <UnitToggle lang={lang} unit={weightUnit} onChange={onChangeWeightUnit} />
        </div>
      </div>

      {/* Hero Cover */}
      <AppCoverShowcase lang={lang} onStartWorkout={onNavigateToWorkout} />

      {/* 1. Interactive Daily Vital Indicators Summary */}
      <section aria-labelledby="daily-vitals-heading" className="space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="daily-vitals-heading"
              className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]"
            >
              {t.vitalsTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {t.vitalsSubtitle}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
            <HeartPulse className="w-4 h-4 shrink-0" />
            <span>{t.vitalsReadinessLabel(recoveryAnalysis.score)}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Vital Card 1: Calories & Nutrition */}
          <article className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={() => (profile ? focusMealLog() : onNavigateToProfile())}
              className="w-full text-start flex flex-col gap-3 focus:outline-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {t.workspace.pulse.calories}
                  </span>
                </div>
                <VitalProgressRing
                  percent={profile ? Math.round(progress * 100) : 0}
                  strokeClass="text-amber-500 dark:text-amber-400"
                />
              </div>

              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  {profile ? (
                    <span className="font-mono tabular-nums" dir="ltr">
                      {consumedKcal} / {targetKcal}
                    </span>
                  ) : (
                    <span>{t.workspace.pulse.caloriesNoProfile}</span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {profile ? t.remaining(targetKcal - consumedKcal) : t.goToProfile}
                </p>
              </div>
            </button>

            <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => (profile ? focusMealLog() : onNavigateToProfile())}
                className="min-h-[36px] text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{profile ? t.vitalsActionLogMeal : t.vitalsActionSetupGoal}</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </div>
          </article>

          {/* Vital Card 2: Daily Water Hydration */}
          <article className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={scrollToWaterCard}
              className="w-full text-start flex flex-col gap-3 focus:outline-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200/70 dark:border-sky-800/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Droplets className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {t.workspace.pulse.water}
                  </span>
                </div>
                <VitalProgressRing
                  percent={waterProgressPct}
                  strokeClass="text-sky-500 dark:text-sky-400"
                />
              </div>

              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  <span className="font-mono tabular-nums" dir="ltr">
                    {waterNumbersDisplay}
                  </span>{' '}
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {waterUnitText}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {t.water.remaining(Math.max(0, dailyWaterGoalMl - todayWaterMl))}
                </p>
              </div>
            </button>

            <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={todayWaterMl >= MAX_DAILY_WATER_ML}
                title={
                  todayWaterMl >= MAX_DAILY_WATER_ML
                    ? t.water.maxReachedNote
                    : undefined
                }
                onClick={() => onAddWater(250)}
                className="pressable min-h-[36px] px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 disabled:opacity-45 disabled:cursor-not-allowed text-sky-700 dark:text-sky-300 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{t.vitalsActionAddWater}</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </div>
          </article>

          {/* Vital Card 3: Weekly Workouts & Streak */}
          <article className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={() => switchWorkspaceView('progress')}
              className="w-full text-start flex flex-col gap-3 focus:outline-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Dumbbell className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {t.workspace.pulse.workouts}
                  </span>
                </div>
                <VitalProgressRing
                  percent={weeklyProgressPct}
                  strokeClass="text-teal-600 dark:text-teal-400"
                />
              </div>

              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  <span className="font-mono tabular-nums" dir="ltr">
                    {sessionsThisWeekCount} / {weeklyGoal}
                  </span>{' '}
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {t.vitalsSessionsUnit}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {sessionsThisWeekCount >= weeklyGoal
                    ? t.weeklyTracker.goalReached
                    : t.weeklyTracker.remaining(Math.max(0, weeklyGoal - sessionsThisWeekCount))}
                </p>
              </div>
            </button>

            <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onNavigateToWorkout}
                className="min-h-[36px] text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
              >
                <span>{t.vitalsActionStartWorkout}</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </div>
          </article>

          {/* Vital Card 4: Daily Steps & Recovery Readiness */}
          <article className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={() => switchWorkspaceView('progress')}
              className="w-full text-start flex flex-col gap-3 focus:outline-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Footprints className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {t.workspace.pulse.steps}
                  </span>
                </div>
                <VitalProgressRing
                  percent={stepsProgressPct}
                  strokeClass="text-indigo-600 dark:text-indigo-400"
                />
              </div>

              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  <span className="font-mono tabular-nums" dir="ltr">
                    {todaySteps.toLocaleString('en-US')}
                  </span>{' '}
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    / {dailyStepsGoal.toLocaleString('en-US')} {t.vitalsStepsUnit}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {t.vitalsReadinessLabel(recoveryAnalysis.score)}
                  {anyReminderActive ? ` · ${t.workspace.pulse.remindersShortcut}` : ''}
                </p>
              </div>
            </button>

            <div className="pt-2.5 border-t border-slate-100 dm-divider flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => switchWorkspaceView('tools')}
                className="min-h-[36px] text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline inline-flex items-center gap-1"
              >
                <span>{t.vitalsActionSyncSteps}</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </div>
          </article>
        </div>
      </section>

      {/* 2. Organized Visual Grid for Main Sections (Workouts, 3D Library, Recipes, Rehab, Run, AI) */}
      <section aria-labelledby="main-sections-heading" className="space-y-3.5">
        <div>
          <h2
            id="main-sections-heading"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]"
          >
            {t.quickShortcutsTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {t.quickShortcutsSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* 1. Gym & Strength */}
          <button
            type="button"
            onClick={onNavigateToWorkout}
            className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-teal-400 dark:hover:border-teal-600 p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Dumbbell className="w-5 h-5" />
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.quickGymTitle}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.quickGymDesc}
              </p>
            </div>
            <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              {t.quickGymMeta}
            </p>
          </button>

          {/* 2. 3D Exercise Library */}
          {onNavigateToCatalog && (
            <button
              type="button"
              onClick={onNavigateToCatalog}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-indigo-400 dark:hover:border-indigo-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickCatalogTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickCatalogDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                {t.quickCatalogMeta}
              </p>
            </button>
          )}

          {/* 3. Healthy Recipes */}
          {onNavigateToRecipes && (
            <button
              type="button"
              onClick={onNavigateToRecipes}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-emerald-400 dark:hover:border-emerald-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <ChefHat className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickRecipesTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickRecipesDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {t.quickRecipesMeta}
              </p>
            </button>
          )}

          {/* 4. Weight-Loss Programs */}
          {onNavigateToWeightLoss && (
            <button
              type="button"
              onClick={onNavigateToWeightLoss}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-amber-400 dark:hover:border-amber-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickWeightLossTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickWeightLossDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {t.quickWeightLossMeta}
              </p>
            </button>
          )}

          {/* 5. Home Workouts */}
          {onNavigateToHomeWorkouts && (
            <button
              type="button"
              onClick={onNavigateToHomeWorkouts}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-cyan-400 dark:hover:border-cyan-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200/70 dark:border-cyan-800/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                  <Home className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickHomeTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickHomeDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                {t.quickHomeMeta}
              </p>
            </button>
          )}

          {/* 6. Disc & Physical Rehab */}
          {onNavigateToRehab && (
            <button
              type="button"
              onClick={onNavigateToRehab}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-rose-400 dark:hover:border-rose-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200/70 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickRehabTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickRehabDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                {t.quickRehabMeta}
              </p>
            </button>
          )}

          {/* 7. Smartwatch & GPS Run */}
          {onNavigateToRunTracker && (
            <button
              type="button"
              onClick={onNavigateToRunTracker}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-sky-400 dark:hover:border-sky-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/70 dark:border-sky-800/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Watch className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickRunTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickRunDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 font-mono tabular-nums">
                {todayRunKm > 0
                  ? `${todayRunKm.toFixed(2)} ${runStrings.kmUnit} · ${t.quickRunMeta}`
                  : t.quickRunMeta}
              </p>
            </button>
          )}

          {/* 8. Smart AI Assistant */}
          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-violet-400 dark:hover:border-violet-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200/70 dark:border-violet-800/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickAssistantTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickAssistantDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                {t.quickAssistantMeta}
              </p>
            </button>
          )}
        </div>
      </section>

      {/* Active Reminder Alert Banner (floating overlay to prevent CLS) */}
      {workspaceView !== 'tools' && activeReminderAlert && (
        <div
          role="status"
          className="animate-card-enter fixed top-16 sm:top-20 inset-x-4 z-40 max-w-2xl mx-auto rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/95 dark:bg-[#10252b]/95 backdrop-blur-md shadow-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {activeReminderAlert.type === 'water' ? (
              <Droplets className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            ) : (
              <Dumbbell className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeReminderAlert.type === 'water'
                  ? t.reminders.bannerWaterTitle
                  : t.reminders.bannerWorkoutTitle}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {activeReminderAlert.type === 'water'
                  ? t.reminders.bannerWaterBody
                  : t.reminders.bannerWorkoutBody}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeReminderAlert.type === 'water') {
                  onAddWater(250);
                } else {
                  onNavigateToWorkout();
                }
                onDismissReminderAlert();
              }}
              className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold whitespace-nowrap"
            >
              {activeReminderAlert.type === 'water'
                ? t.reminders.bannerWaterAction
                : t.reminders.bannerWorkoutAction}
            </button>
            <button
              type="button"
              onClick={onDismissReminderAlert}
              className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white"
            >
              {t.reminders.dismissBtn}
            </button>
          </div>
        </div>
      )}

      {/* Clean 3-Tab Today Workspace Switcher */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl border border-slate-200/80 bg-slate-100 dm-track">
        {(
          [
            { key: 'daily', label: t.workspace.tabs.daily, icon: LayoutDashboard },
            { key: 'progress', label: t.workspace.tabs.progress, icon: BarChart3 },
            { key: 'tools', label: t.workspace.tabs.tools, icon: Bell },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = workspaceView === tab.key;
          return (
              <button
              key={tab.key}
              type="button"
              onClick={() => switchWorkspaceView(tab.key)}
              className={`pressable min-h-[44px] px-2 sm:px-4 py-2 rounded-xl text-[11px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1 sm:gap-2 whitespace-nowrap ${
                active
                  ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Workspace Content */}
      <div
        key={workspaceView}
        className={hasAnimatedWorkspace ? 'animate-view-enter space-y-6' : 'space-y-6'}
      >
        {workspaceView === 'daily' && (
          <>
            {/* 1. Calories + Water Side-by-Side */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 flex flex-col justify-between">
                {profile ? (
                  <>
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                            <Flame className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            <span>{t.caloriesTitle}</span>
                          </div>
                          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
                            <span className="font-mono tabular-nums" dir="ltr">
                              {consumedKcal} / {targetKcal}
                            </span>{' '}
                            <span>{t.calorieUnit}</span>
                          </p>
                        </div>
                        <span
                          className={`text-sm font-medium tabular-nums ${
                            isOverTarget
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-teal-700 dark:text-teal-300'
                          }`}
                        >
                          {t.remaining(targetKcal - consumedKcal)}
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label={t.caloriesTitle}
                        aria-valuenow={Math.round(progress * 100)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="mt-4 h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1a2435] overflow-hidden"
                      >
                        <div
                          className={`h-full transition-[width] duration-300 ease-out ${
                            isOverTarget
                              ? 'bg-amber-500 dark:bg-amber-400'
                              : 'bg-teal-600 dark:bg-teal-400'
                          }`}
                          style={{ width: `${Math.round(progress * 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-slate-100 dm-divider">
                      <MacroItem
                        label={t.macros.protein}
                        consumed={consumedProtein}
                        target={profile.proteinG}
                        unit={t.macros.gramUnit}
                        barColor="bg-teal-600 dark:bg-teal-400"
                      />
                      <MacroItem
                        label={t.macros.carbs}
                        consumed={consumedCarbs}
                        target={profile.carbsG}
                        unit={t.macros.gramUnit}
                        barColor="bg-sky-600 dark:bg-sky-400"
                      />
                      <MacroItem
                        label={t.macros.fat}
                        consumed={consumedFat}
                        target={profile.fatG}
                        unit={t.macros.gramUnit}
                        barColor="bg-amber-500 dark:bg-amber-400"
                      />
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col justify-between gap-4 h-full">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                        <Flame className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                        <span>{t.caloriesTitle}</span>
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {t.setupProfilePrompt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onNavigateToProfile}
                      className="pressable min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold whitespace-nowrap self-start"
                    >
                      {t.goToProfile}
                    </button>
                  </div>
                )}
              </section>

              <div ref={waterSectionRef}>
                <WaterTrackerCard
                  lang={lang}
                  todayWaterMl={todayWaterMl}
                  dailyWaterGoalMl={dailyWaterGoalMl}
                  onAddWater={onAddWater}
                  onResetWater={onResetWater}
                  onUpdateWaterGoal={onUpdateWaterGoal}
                  onNavigateToGuide={onNavigateToNutritionGuide}
                  onOpenReminders={() => switchWorkspaceView('tools')}
                />
              </div>
            </div>

            {/* 2. Meal Log & Weight Tracker */}
            <div className="cv-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t.addMealTitle}
                  </h2>
                  {onNavigateToRecipes && (
                    <button
                      type="button"
                      onClick={onNavigateToRecipes}
                      className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 dm-btn-secondary hover:bg-slate-100 text-xs font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1.5"
                    >
                      <ChefHat className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.browseRecipesBtn}</span>
                    </button>
                  )}
                </div>

                <form onSubmit={handleMealSubmit} noValidate className="space-y-3">
                  {mealDraftRestored && (
                    <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                      {t.draftRestoredHint}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <input
                        ref={mealFormRef}
                        type="text"
                        maxLength={120}
                        value={mealName}
                        aria-invalid={Boolean(mealFieldErrors.name)}
                        aria-describedby={mealFieldErrors.name ? 'meal-name-err' : undefined}
                        onChange={(e) => {
                          setMealName(e.target.value);
                          if (mealFieldErrors.name) {
                            setMealFieldErrors((prev) => ({ ...prev, name: undefined }));
                          }
                        }}
                        aria-label={t.mealNamePlaceholder}
                        placeholder={t.mealNamePlaceholder}
                        className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                          mealFieldErrors.name ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                        }`}
                      />
                      {mealFieldErrors.name && (
                        <p id="meal-name-err" role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                          {mealFieldErrors.name}
                        </p>
                      )}
                    </div>
                    <div>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={mealKcal}
                        aria-invalid={Boolean(mealFieldErrors.kcal)}
                        aria-describedby={mealFieldErrors.kcal ? 'meal-kcal-err' : undefined}
                        onChange={(e) => {
                          setMealKcal(filterLocalizedNumericInput(e.target.value, false));
                          if (mealFieldErrors.kcal) {
                            setMealFieldErrors((prev) => ({ ...prev, kcal: undefined }));
                          }
                        }}
                        aria-label={t.mealKcalPlaceholder}
                        placeholder={t.mealKcalPlaceholder}
                        className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                          mealFieldErrors.kcal ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                        }`}
                      />
                      {mealFieldErrors.kcal && (
                        <p id="meal-kcal-err" role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                          {mealFieldErrors.kcal}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={mealProtein}
                        aria-invalid={Boolean(mealFieldErrors.protein)}
                        aria-describedby={mealFieldErrors.protein ? 'meal-protein-err' : undefined}
                        onChange={(e) => {
                          setMealProtein(filterLocalizedNumericInput(e.target.value, false));
                          if (mealFieldErrors.protein) {
                            setMealFieldErrors((prev) => ({ ...prev, protein: undefined }));
                          }
                        }}
                        aria-label={t.mealProteinPlaceholder}
                        placeholder={t.mealProteinPlaceholder}
                        className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                          mealFieldErrors.protein ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                        }`}
                      />
                      {mealFieldErrors.protein && (
                        <p id="meal-protein-err" role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {mealFieldErrors.protein}
                        </p>
                      )}
                    </div>
                    <div>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={mealCarbs}
                        aria-invalid={Boolean(mealFieldErrors.carbs)}
                        aria-describedby={mealFieldErrors.carbs ? 'meal-carbs-err' : undefined}
                        onChange={(e) => {
                          setMealCarbs(filterLocalizedNumericInput(e.target.value, false));
                          if (mealFieldErrors.carbs) {
                            setMealFieldErrors((prev) => ({ ...prev, carbs: undefined }));
                          }
                        }}
                        aria-label={t.mealCarbsPlaceholder}
                        placeholder={t.mealCarbsPlaceholder}
                        className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                          mealFieldErrors.carbs ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                        }`}
                      />
                      {mealFieldErrors.carbs && (
                        <p id="meal-carbs-err" role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {mealFieldErrors.carbs}
                        </p>
                      )}
                    </div>
                    <div>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={mealFat}
                        aria-invalid={Boolean(mealFieldErrors.fat)}
                        aria-describedby={mealFieldErrors.fat ? 'meal-fat-err' : undefined}
                        onChange={(e) => {
                          setMealFat(filterLocalizedNumericInput(e.target.value, false));
                          if (mealFieldErrors.fat) {
                            setMealFieldErrors((prev) => ({ ...prev, fat: undefined }));
                          }
                        }}
                        aria-label={t.mealFatPlaceholder}
                        placeholder={t.mealFatPlaceholder}
                        className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                          mealFieldErrors.fat ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                        }`}
                      />
                      {mealFieldErrors.fat && (
                        <p id="meal-fat-err" role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {mealFieldErrors.fat}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="pressable min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.addMealBtn}</span>
                  </button>
                </form>

                <div className="pt-4 border-t border-slate-100 dm-divider">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">
                    {t.mealsToday}
                  </h3>
                  {todayMeals.length === 0 ? (
                    <p className="text-sm text-slate-600 dark:text-slate-300 py-3">
                      {t.noMeals}
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dm-divide-list">
                      {todayMeals.map((meal) =>
                        editingMealId === meal.id ? (
                          <li key={meal.id} className="py-3">
                            <form
                              noValidate
                              onSubmit={(e) => handleSaveEditedMeal(e, meal.id)}
                              className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/40 dark:bg-[#102228] p-3 space-y-2.5"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="sm:col-span-2">
                                  <input
                                    type="text"
                                    maxLength={120}
                                    value={editMealName}
                                    aria-invalid={Boolean(editMealFieldErrors.name)}
                                    onChange={(e) => {
                                      setEditMealName(e.target.value);
                                      if (editMealFieldErrors.name) {
                                        setEditMealFieldErrors((prev) => ({ ...prev, name: undefined }));
                                      }
                                    }}
                                    placeholder={t.mealNamePlaceholder}
                                    className={`w-full min-h-[44px] px-3 rounded-lg border bg-white dm-input text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                                      editMealFieldErrors.name ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                                    }`}
                                  />
                                  {editMealFieldErrors.name && (
                                    <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                      {editMealFieldErrors.name}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    dir="ltr"
                                    value={editMealKcal}
                                    aria-invalid={Boolean(editMealFieldErrors.kcal)}
                                    onChange={(e) => {
                                      setEditMealKcal(filterLocalizedNumericInput(e.target.value, false));
                                      if (editMealFieldErrors.kcal) {
                                        setEditMealFieldErrors((prev) => ({ ...prev, kcal: undefined }));
                                      }
                                    }}
                                    placeholder={t.mealKcalPlaceholder}
                                    className={`w-full min-h-[44px] px-3 rounded-lg border bg-white dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                                      editMealFieldErrors.kcal ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                                    }`}
                                  />
                                  {editMealFieldErrors.kcal && (
                                    <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                      {editMealFieldErrors.kcal}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    dir="ltr"
                                    value={editMealProtein}
                                    aria-invalid={Boolean(editMealFieldErrors.protein)}
                                    onChange={(e) => {
                                      setEditMealProtein(filterLocalizedNumericInput(e.target.value, false));
                                      if (editMealFieldErrors.protein) {
                                        setEditMealFieldErrors((prev) => ({ ...prev, protein: undefined }));
                                      }
                                    }}
                                    placeholder={t.mealProteinPlaceholder}
                                    className={`w-full min-h-[44px] px-2.5 rounded-lg border bg-white dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                                      editMealFieldErrors.protein ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                                    }`}
                                  />
                                  {editMealFieldErrors.protein && (
                                    <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                      {editMealFieldErrors.protein}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    dir="ltr"
                                    value={editMealCarbs}
                                    aria-invalid={Boolean(editMealFieldErrors.carbs)}
                                    onChange={(e) => {
                                      setEditMealCarbs(filterLocalizedNumericInput(e.target.value, false));
                                      if (editMealFieldErrors.carbs) {
                                        setEditMealFieldErrors((prev) => ({ ...prev, carbs: undefined }));
                                      }
                                    }}
                                    placeholder={t.mealCarbsPlaceholder}
                                    className={`w-full min-h-[44px] px-2.5 rounded-lg border bg-white dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                                      editMealFieldErrors.carbs ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                                    }`}
                                  />
                                  {editMealFieldErrors.carbs && (
                                    <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                      {editMealFieldErrors.carbs}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    dir="ltr"
                                    value={editMealFat}
                                    aria-invalid={Boolean(editMealFieldErrors.fat)}
                                    onChange={(e) => {
                                      setEditMealFat(filterLocalizedNumericInput(e.target.value, false));
                                      if (editMealFieldErrors.fat) {
                                        setEditMealFieldErrors((prev) => ({ ...prev, fat: undefined }));
                                      }
                                    }}
                                    placeholder={t.mealFatPlaceholder}
                                    className={`w-full min-h-[44px] px-2.5 rounded-lg border bg-white dm-input text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                                      editMealFieldErrors.fat ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                                    }`}
                                  />
                                  {editMealFieldErrors.fat && (
                                    <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                      {editMealFieldErrors.fat}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMealId(null);
                                    setEditMealFieldErrors({});
                                  }}
                                  className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>{t.cancelEditMeal}</span>
                                </button>
                                <button
                                  type="submit"
                                  className="min-h-[44px] px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{t.saveMealChanges}</span>
                                </button>
                              </div>
                            </form>
                          </li>
                        ) : (
                          <li
                            key={meal.id}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                                {meal.name}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                                {meal.kcal} kcal
                                {meal.proteinG ? ` · P ${meal.proteinG}${t.macros.gramUnit}` : ''}
                                {meal.carbsG ? ` · C ${meal.carbsG}${t.macros.gramUnit}` : ''}
                                {meal.fatG ? ` · F ${meal.fatG}${t.macros.gramUnit}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {onUpdateMeal && (
                                <button
                                  type="button"
                                  onClick={() => startEditMeal(meal)}
                                  aria-label={t.editMeal}
                                  title={t.editMeal}
                                  className="pressable min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-50 dark:hover:bg-[#1e293c] flex items-center justify-center"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteMeal(meal.id)}
                                aria-label={t.deleteMeal}
                                title={t.deleteMeal}
                                className="pressable min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-slate-50 dark:hover:bg-[#1e293c] flex items-center justify-center"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </li>
                        )
                      )}
                    </ul>
                  )}
                </div>
              </section>

              <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t.weightTitle}
                  </h2>
                </div>

                <form onSubmit={handleWeightSubmit} noValidate className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={weightInput}
                      aria-invalid={Boolean(weightError)}
                      onChange={(e) => {
                        setWeightInput(filterLocalizedNumericInput(e.target.value, true));
                        if (weightError) setWeightError(null);
                      }}
                      aria-label={t.weightPlaceholder(unitLabel)}
                      placeholder={t.weightPlaceholder(unitLabel)}
                      className={`min-w-0 flex-1 min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                        weightError
                          ? 'border-rose-400 dark:border-rose-500'
                          : 'border-slate-200'
                      }`}
                    />
                    <button
                      type="submit"
                      className="pressable min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold whitespace-nowrap shrink-0"
                    >
                      {t.logWeightBtn}
                    </button>
                  </div>
                  {weightError && (
                    <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {weightError}
                    </p>
                  )}
                </form>

                <div className="pt-4 border-t border-slate-100 dm-divider">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">
                    {t.recentWeights}
                  </h3>
                  {recentWeights.length === 0 ? (
                    <p className="text-sm text-slate-600 dark:text-slate-300 py-2">
                      {t.noWeights}
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dm-divide-list">
                      {recentWeights.map((w) => (
                        <li
                          key={w.dateEpochDay}
                          className="py-2.5 flex items-center justify-between text-sm"
                        >
                          <span className="text-slate-600 dark:text-slate-300">
                            {formatEpochDay(w.dateEpochDay, lang)}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            <span className="font-mono tabular-nums" dir="ltr">
                              {formatWeightNumber(w.weightKg, weightUnit, 1)}
                            </span>{' '}
                            <span>{unitLabel}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </div>

            {/* 3. Daily Fitness Tip */}
            <div className="cv-auto-sm">
              <DailyFitnessTipCard lang={lang} />
            </div>
          </>
        )}

        {workspaceView === 'progress' && (
          <Suspense fallback={<TodaySubViewFallback />}>
            <DailyRecoveryCard
              lang={lang}
              todayEpochDay={todayEpochDay}
              checkIns={recoveryCheckIns}
              workoutHistory={workoutHistory}
              onSaveCheckIn={onSaveRecoveryCheckIn}
              onStartWorkout={onNavigateToWorkout}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <WeeklyFrequencyCard
                  lang={lang}
                  todayEpochDay={todayEpochDay}
                  workoutHistory={workoutHistory}
                  weeklyGoal={weeklyGoal}
                  onUpdateWeeklyGoal={onUpdateWeeklyGoal}
                  onStartWorkout={onNavigateToWorkout}
                />
              </div>
              <div className="lg:col-span-7">
                <WorkoutCalendarCard
                  lang={lang}
                  weightUnit={weightUnit}
                  todayEpochDay={todayEpochDay}
                  workoutHistory={workoutHistory}
                  onStartWorkout={onNavigateToWorkout}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              <WeeklyVolumeChart
                lang={lang}
                weightUnit={weightUnit}
                todayEpochDay={todayEpochDay}
                workoutHistory={workoutHistory}
              />
              <WeeklyRpeChart
                lang={lang}
                todayEpochDay={todayEpochDay}
                workoutHistory={workoutHistory}
                onStartWorkout={onNavigateToWorkout}
              />
            </div>
          </Suspense>
        )}

        {workspaceView === 'tools' && (
          <Suspense fallback={<TodaySubViewFallback />}>
            <RemindersCard
              lang={lang}
              settings={reminderSettings}
              hasCompletedWorkoutToday={hasCompletedWorkoutToday}
              notificationPermission={notificationPermission}
              activeAlert={activeReminderAlert}
              onUpdateSettings={onUpdateReminderSettings}
              onRequestNotifications={onRequestReminderNotifications}
              onTestReminder={onTestReminder}
              onDismissAlert={onDismissReminderAlert}
              onQuickAddWater={onAddWater}
              onStartWorkout={onNavigateToWorkout}
            />

            <AndroidHealthCard
              lang={lang}
              todayEpochDay={todayEpochDay}
              dailyActivity={dailyActivity}
              dailyStepsGoal={dailyStepsGoal}
              isNativeBridgeAvailable={isNativeBridgeAvailable}
              onRequestNativeSync={onRequestNativeSync}
              onUpdateStepsGoal={onUpdateStepsGoal}
              onSaveTodayActivity={onSaveTodayActivity}
              onImportHealthRecords={onImportHealthRecords}
            />

            <MembershipSummaryCard
              lang={lang}
              planTier={planTier}
              subscription={subscription}
              weightUnit={weightUnit}
              workoutHistory={workoutHistory}
              meals={meals}
              onOpenProModal={onOpenProModal}
            />

            {onOpenUpdates && (
              <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-100 dark:border-teal-900/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {uStrings.cardTitle}
                      </h3>
                      <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300">
                        v{APP_VERSION}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {uStrings.cardDesc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenUpdates}
                  className="pressable min-h-[44px] w-full sm:w-auto px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>{uStrings.checkBtn}</span>
                </button>
              </section>
            )}

            {onOpenSupport && (
              <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-900/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                    <Headphones className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      {sStrings.cardTitle}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sStrings.cardDesc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="pressable min-h-[44px] w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 sm:whitespace-nowrap shrink-0"
                >
                  <Headphones className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
                  <span>{sStrings.openBtn}</span>
                </button>
              </section>
            )}
          </Suspense>
        )}
      </div>

      {/* Responsive Google AdSense Banner (Free Tier Only) */}
      <div className="cv-auto-sm">
        <GoogleAdSenseBanner
          lang={lang}
          planTier={planTier}
          placementIndex={0}
          onOpenProModal={onOpenProModal}
        />
      </div>
    </div>
  );
}

function VitalProgressRing({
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

function MacroItem({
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

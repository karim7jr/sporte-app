import {
  DailyActivityEntry,
  Language,
  MealEntry,
  PlanTier,
  RecoveryCheckIn,
  ReminderSettings,
  SavedRunSession,
  SavedWorkoutSession,
  SessionExercise,
  SessionSummary,
  SubscriptionRecord,
  ThemeMode,
  UserProfile,
  WaterIntakeEntry,
  WaterReminderInterval,
  WeightEntry,
  WeightUnit,
} from '../domain/types';
import { MAX_DAILY_WATER_ML } from '../domain/nutrition';
import { clearOfflineCacheStorage } from '../offline/offlineCacheService';
import { invalidateCachePrefix } from './smartCache';

const STORAGE_KEY = 'strength_fitness_app_data_v1';
const LEGACY_STORAGE_KEY = 'qowafit_app_data_v1';
const PRE_MIGRATION_BACKUP_KEY = 'strength_fitness_app_data_backup_pre_migration';
export const CURRENT_SCHEMA_VERSION = 2;

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  waterEnabled: false,
  waterIntervalMinutes: 120,
  waterStartHour: 8,
  waterEndHour: 22,
  workoutEnabled: false,
  workoutTime: '18:00',
  workoutDays: [0, 2, 4],
};

export interface AppPersistedData {
  schemaVersion?: number;
  language: Language;
  theme: ThemeMode;
  weightUnit: WeightUnit;
  planTier: PlanTier;
  subscription: SubscriptionRecord | null;
  profile: UserProfile | null;
  meals: MealEntry[];
  weights: WeightEntry[];
  workoutHistory: SavedWorkoutSession[];
  runHistory: SavedRunSession[];
  recoveryCheckIns: RecoveryCheckIn[];
  dailyActivity: DailyActivityEntry[];
  waterIntake: WaterIntakeEntry[];
  dailyWaterGoalMl: number;
  reminderSettings: ReminderSettings;
  dailyStepsGoal: number;
  weeklyWorkoutGoal: number;
  activeSession: {
    startedAt: number;
    exercises: SessionExercise[];
  } | null;
}

const DEFAULT_DATA: AppPersistedData = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  language: 'ar',
  theme: 'light',
  weightUnit: 'kg',
  planTier: 'free',
  subscription: null,
  profile: null,
  meals: [],
  weights: [],
  workoutHistory: [],
  runHistory: [],
  recoveryCheckIns: [],
  dailyActivity: [],
  waterIntake: [],
  dailyWaterGoalMl: 3000,
  reminderSettings: DEFAULT_REMINDER_SETTINGS,
  dailyStepsGoal: 8000,
  weeklyWorkoutGoal: 4,
  activeSession: null,
};

function sanitizeReminderSettings(raw?: Partial<ReminderSettings>): ReminderSettings {
  const validIntervals: WaterReminderInterval[] = [60, 90, 120, 180];
  const interval =
    raw?.waterIntervalMinutes && validIntervals.includes(raw.waterIntervalMinutes)
      ? raw.waterIntervalMinutes
      : DEFAULT_REMINDER_SETTINGS.waterIntervalMinutes;
  const startHour =
    typeof raw?.waterStartHour === 'number' && Number.isFinite(raw.waterStartHour)
      ? Math.min(22, Math.max(5, Math.round(raw.waterStartHour)))
      : DEFAULT_REMINDER_SETTINGS.waterStartHour;
  const endHour =
    typeof raw?.waterEndHour === 'number' && Number.isFinite(raw.waterEndHour)
      ? Math.min(23, Math.max(startHour + 1, Math.round(raw.waterEndHour)))
      : DEFAULT_REMINDER_SETTINGS.waterEndHour;
  const workoutTime =
    typeof raw?.workoutTime === 'string' && /^\d{2}:\d{2}$/.test(raw.workoutTime)
      ? raw.workoutTime
      : DEFAULT_REMINDER_SETTINGS.workoutTime;
  const workoutDays = Array.isArray(raw?.workoutDays)
    ? Array.from(
        new Set(
          raw.workoutDays.filter(
            (d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6
          )
        )
      )
    : DEFAULT_REMINDER_SETTINGS.workoutDays;

  return {
    waterEnabled: Boolean(raw?.waterEnabled),
    waterIntervalMinutes: interval,
    waterStartHour: startHour,
    waterEndHour: endHour,
    lastWaterNotifiedAt:
      typeof raw?.lastWaterNotifiedAt === 'number' && Number.isFinite(raw.lastWaterNotifiedAt)
        ? raw.lastWaterNotifiedAt
        : undefined,
    workoutEnabled: Boolean(raw?.workoutEnabled),
    workoutTime,
    workoutDays,
    lastWorkoutNotifiedDay:
      typeof raw?.lastWorkoutNotifiedDay === 'number' && Number.isFinite(raw.lastWorkoutNotifiedDay)
        ? raw.lastWorkoutNotifiedDay
        : undefined,
  };
}

function sanitizeSubscription(
  raw: unknown,
  fallbackTier: PlanTier
): SubscriptionRecord | null {
  if (fallbackTier === 'free') return null;
  if (!raw || typeof raw !== 'object') {
    return {
      tier: fallbackTier,
      status: 'active',
      billingCycle: fallbackTier === 'pro_annual' ? 'annual' : 'monthly',
      activatedAt: Date.now(),
      nextBillingAt:
        Date.now() +
        (fallbackTier === 'pro_annual' ? 365 : 30) * 86_400_000,
      amountPaidUsd:
        fallbackTier === 'pro_annual'
          ? 24.99
          : fallbackTier === 'coach_monthly'
          ? 4.49
          : 2.99,
      currency: 'USD',
      paymentMethodLabel: 'Card',
      receiptId: 'SF-ACTIVE',
    };
  }
  const obj = raw as Partial<SubscriptionRecord>;
  const tier: PlanTier =
    obj.tier === 'pro_monthly' ||
    obj.tier === 'pro_annual' ||
    obj.tier === 'coach_monthly'
      ? obj.tier
      : fallbackTier;
  const activatedAt =
    typeof obj.activatedAt === 'number' && Number.isFinite(obj.activatedAt)
      ? obj.activatedAt
      : Date.now();
  const nextBillingAt =
    typeof obj.nextBillingAt === 'number' && Number.isFinite(obj.nextBillingAt)
      ? obj.nextBillingAt
      : activatedAt + (tier === 'pro_annual' ? 365 : 30) * 86_400_000;
  const amountPaidUsd =
    typeof obj.amountPaidUsd === 'number' &&
    Number.isFinite(obj.amountPaidUsd) &&
    obj.amountPaidUsd >= 0
      ? Number(obj.amountPaidUsd.toFixed(2))
      : tier === 'pro_annual'
      ? 24.99
      : tier === 'coach_monthly'
      ? 4.49
      : 2.99;

  return {
    tier,
    status: obj.status === 'cancelled' ? 'cancelled' : 'active',
    billingCycle: tier === 'pro_annual' ? 'annual' : 'monthly',
    activatedAt,
    nextBillingAt,
    amountPaidUsd,
    currency: 'USD',
    paymentMethodLabel:
      typeof obj.paymentMethodLabel === 'string' && obj.paymentMethodLabel.trim()
        ? obj.paymentMethodLabel.trim().slice(0, 60)
        : 'Card',
    receiptId:
      typeof obj.receiptId === 'string' && obj.receiptId.trim()
        ? obj.receiptId.trim().slice(0, 40)
        : 'SF-ACTIVE',
    ...(typeof obj.billingEmail === 'string' && obj.billingEmail.trim()
      ? { billingEmail: obj.billingEmail.trim().slice(0, 160) }
      : {}),
    ...(typeof obj.promoCode === 'string' && obj.promoCode.trim()
      ? { promoCode: obj.promoCode.trim().slice(0, 32) }
      : {}),
  };
}

export function loadAppData(): AppPersistedData {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_DATA;
    const parsed = JSON.parse(raw) as Partial<AppPersistedData>;
    const storedVersion =
      typeof parsed.schemaVersion === 'number' && Number.isFinite(parsed.schemaVersion)
        ? parsed.schemaVersion
        : 1;
    if (storedVersion < CURRENT_SCHEMA_VERSION) {
      try {
        localStorage.setItem(
          PRE_MIGRATION_BACKUP_KEY,
          JSON.stringify({
            backedUpAt: Date.now(),
            fromVersion: storedVersion,
            toVersion: CURRENT_SCHEMA_VERSION,
            raw,
          })
        );
      } catch {
        // Ignore storage quota issues while snapshotting pre-migration backup
      }
    }
    const rawGoal = parsed.weeklyWorkoutGoal;
    const weeklyWorkoutGoal =
      typeof rawGoal === 'number' && Number.isFinite(rawGoal)
        ? Math.min(7, Math.max(1, Math.round(rawGoal)))
        : 4;
    const rawStepsGoal = parsed.dailyStepsGoal;
    const dailyStepsGoal =
      typeof rawStepsGoal === 'number' && Number.isFinite(rawStepsGoal)
        ? Math.min(30000, Math.max(2000, Math.round(rawStepsGoal)))
        : 8000;
    const rawWaterGoal = parsed.dailyWaterGoalMl;
    const dailyWaterGoalMl =
      typeof rawWaterGoal === 'number' && Number.isFinite(rawWaterGoal)
        ? Math.min(5000, Math.max(1500, Math.round(rawWaterGoal / 250) * 250))
        : 3000;
    const planTier: PlanTier =
      parsed.planTier === 'pro_monthly' ||
      parsed.planTier === 'pro_annual' ||
      parsed.planTier === 'coach_monthly'
        ? parsed.planTier
        : 'free';
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      language: parsed.language === 'en' ? 'en' : 'ar',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      weightUnit: parsed.weightUnit === 'lbs' ? 'lbs' : 'kg',
      planTier,
      subscription: sanitizeSubscription(parsed.subscription, planTier),
      profile: parsed.profile ?? null,
      meals: Array.isArray(parsed.meals) ? parsed.meals : [],
      weights: Array.isArray(parsed.weights) ? parsed.weights : [],
      workoutHistory: Array.isArray(parsed.workoutHistory) ? parsed.workoutHistory : [],
      runHistory: Array.isArray(parsed.runHistory) ? parsed.runHistory : [],
      recoveryCheckIns: Array.isArray(parsed.recoveryCheckIns) ? parsed.recoveryCheckIns : [],
      dailyActivity: Array.isArray(parsed.dailyActivity) ? parsed.dailyActivity : [],
      waterIntake: Array.isArray(parsed.waterIntake)
        ? parsed.waterIntake.map((entry) => ({
            ...entry,
            ml: Math.min(
              MAX_DAILY_WATER_ML,
              Math.max(0, Math.round(Number(entry.ml) || 0))
            ),
          }))
        : [],
      dailyWaterGoalMl,
      reminderSettings: sanitizeReminderSettings(parsed.reminderSettings),
      dailyStepsGoal,
      weeklyWorkoutGoal,
      activeSession: parsed.activeSession ?? null,
    };
  } catch {
    return DEFAULT_DATA;
  }
}

export function saveAppData(data: AppPersistedData) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...data, schemaVersion: CURRENT_SCHEMA_VERSION })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function exportStorageBackupJson(): string | null {
  try {
    return (
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function restorePreMigrationBackup(): boolean {
  try {
    const snap = localStorage.getItem(PRE_MIGRATION_BACKUP_KEY);
    if (!snap) return false;
    const parsed = JSON.parse(snap) as { raw?: unknown };
    if (typeof parsed.raw !== 'string' || !parsed.raw.trim()) return false;
    JSON.parse(parsed.raw);
    localStorage.setItem(STORAGE_KEY, parsed.raw);
    return true;
  } catch {
    return false;
  }
}

export function clearAllLocalAppData(): AppPersistedData {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem(PRE_MIGRATION_BACKUP_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
  invalidateCachePrefix('');
  clearOfflineCacheStorage();
  return { ...DEFAULT_DATA };
}

/**
 * Mirrors the fixed `WorkoutRepository.recentSessions(exerciseId, limit)`:
 * Returns newest sessions first (`ORDER BY startedAt DESC`) up to `limit`.
 */
export function getRecentSessionsForExercise(
  history: SavedWorkoutSession[],
  exerciseId: string,
  limit: number = 4
): SessionSummary[] {
  return [...history]
    .sort((a, b) => b.startedAt - a.startedAt)
    .reduce<SessionSummary[]>((acc, session) => {
      if (acc.length >= limit) return acc;
      const match = session.exercises.find((e) => e.exerciseId === exerciseId);
      if (match && match.sets.length > 0) {
        acc.push({
          sessionId: session.id,
          startedAt: session.startedAt,
          sets: match.sets,
        });
      }
      return acc;
    }, []);
}

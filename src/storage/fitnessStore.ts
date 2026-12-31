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
const LEGACY_MIGRATION_OWNER_KEY = 'strength_fitness_legacy_owner_uid_v1';
const UI_PREFS_KEY = 'strength_fitness_ui_prefs_v1';
export const GUEST_OWNER_UID = 'guest';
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
  ownerUid?: string;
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
  ownerUid: GUEST_OWNER_UID,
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

export interface UiPrefs {
  language: Language;
  theme: ThemeMode;
  weightUnit: WeightUnit;
}

export function normalizeOwnerUid(uid?: string | null): string {
  const trimmed = typeof uid === 'string' ? uid.trim() : '';
  if (!trimmed || trimmed === GUEST_OWNER_UID) {
    return GUEST_OWNER_UID;
  }
  return trimmed;
}

export function getStorageKeyForUid(uid?: string | null): string {
  const owner = normalizeOwnerUid(uid);
  if (owner === GUEST_OWNER_UID) {
    return STORAGE_KEY;
  }
  return `${STORAGE_KEY}:u:${encodeURIComponent(owner)}`;
}

export function getBackupKeyForUid(uid?: string | null): string {
  const owner = normalizeOwnerUid(uid);
  if (owner === GUEST_OWNER_UID) {
    return PRE_MIGRATION_BACKUP_KEY;
  }
  return `${PRE_MIGRATION_BACKUP_KEY}:u:${encodeURIComponent(owner)}`;
}

export function readUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UiPrefs>;
      return {
        language: parsed.language === 'en' ? 'en' : 'ar',
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        weightUnit: parsed.weightUnit === 'lbs' ? 'lbs' : 'kg',
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { language: 'ar', theme: 'light', weightUnit: 'kg' };
}

export function saveUiPrefs(prefs: UiPrefs): void {
  try {
    localStorage.setItem(
      UI_PREFS_KEY,
      JSON.stringify({
        language: prefs.language === 'en' ? 'en' : 'ar',
        theme: prefs.theme === 'dark' ? 'dark' : 'light',
        weightUnit: prefs.weightUnit === 'lbs' ? 'lbs' : 'kg',
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function createDefaultAppData(
  ownerUid: string = GUEST_OWNER_UID,
  prefs?: Partial<UiPrefs>
): AppPersistedData {
  const savedPrefs = readUiPrefs();
  return {
    ...DEFAULT_DATA,
    ownerUid: normalizeOwnerUid(ownerUid),
    language: prefs?.language ?? savedPrefs.language,
    theme: prefs?.theme ?? savedPrefs.theme,
    weightUnit: prefs?.weightUnit ?? savedPrefs.weightUnit,
    reminderSettings: { ...DEFAULT_REMINDER_SETTINGS },
    meals: [],
    weights: [],
    workoutHistory: [],
    runHistory: [],
    recoveryCheckIns: [],
    dailyActivity: [],
    waterIntake: [],
  };
}

function hasMeaningfulUserData(parsed: Partial<AppPersistedData>): boolean {
  return Boolean(
    parsed.profile ||
      parsed.activeSession ||
      (Array.isArray(parsed.meals) && parsed.meals.length > 0) ||
      (Array.isArray(parsed.weights) && parsed.weights.length > 0) ||
      (Array.isArray(parsed.workoutHistory) && parsed.workoutHistory.length > 0) ||
      (Array.isArray(parsed.runHistory) && parsed.runHistory.length > 0) ||
      (Array.isArray(parsed.recoveryCheckIns) && parsed.recoveryCheckIns.length > 0) ||
      (Array.isArray(parsed.dailyActivity) && parsed.dailyActivity.length > 0) ||
      (Array.isArray(parsed.waterIntake) && parsed.waterIntake.length > 0)
  );
}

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

function sanitizePersistedPayload(
  raw: string,
  ownerUid: string,
  backupKey: string
): AppPersistedData {
  const parsed = JSON.parse(raw) as Partial<AppPersistedData>;
  const storedVersion =
    typeof parsed.schemaVersion === 'number' && Number.isFinite(parsed.schemaVersion)
      ? parsed.schemaVersion
      : 1;
  if (storedVersion < CURRENT_SCHEMA_VERSION) {
    try {
      localStorage.setItem(
        backupKey,
        JSON.stringify({
          backedUpAt: Date.now(),
          ownerUid,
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
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ownerUid,
    language: parsed.language === 'en' ? 'en' : 'ar',
    theme: parsed.theme === 'dark' ? 'dark' : 'light',
    weightUnit: parsed.weightUnit === 'lbs' ? 'lbs' : 'kg',
    // Subscription status is authoritative in Firestore (users/{uid}/subscription/current)
    planTier: 'free',
    subscription: null,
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
}

function tryMigrateLegacyOrGuestDataOnce(ownerUid: string): AppPersistedData | null {
  try {
    const claimedOwner = localStorage.getItem(LEGACY_MIGRATION_OWNER_KEY);
    if (claimedOwner && claimedOwner !== ownerUid) {
      return null;
    }

    const legacyRaw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyRaw) {
      return null;
    }

    const parsed = JSON.parse(legacyRaw) as Partial<AppPersistedData>;
    const existingOwner = normalizeOwnerUid(parsed.ownerUid);
    if (existingOwner !== GUEST_OWNER_UID && existingOwner !== ownerUid) {
      return null;
    }

    saveUiPrefs({
      language: parsed.language === 'en' ? 'en' : 'ar',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      weightUnit: parsed.weightUnit === 'lbs' ? 'lbs' : 'kg',
    });

    if (!hasMeaningfulUserData(parsed)) {
      return null;
    }

    const uidKey = getStorageKeyForUid(ownerUid);
    const uidBackupKey = getBackupKeyForUid(ownerUid);
    const legacyBackup = localStorage.getItem(PRE_MIGRATION_BACKUP_KEY);

    if (legacyBackup) {
      try {
        localStorage.setItem(uidBackupKey, legacyBackup);
      } catch {
        // Ignore quota error copying old backup
      }
    } else {
      try {
        localStorage.setItem(
          uidBackupKey,
          JSON.stringify({
            backedUpAt: Date.now(),
            ownerUid,
            fromVersion: parsed.schemaVersion ?? 1,
            toVersion: CURRENT_SCHEMA_VERSION,
            raw: legacyRaw,
          })
        );
      } catch {
        // Ignore quota error snapshotting migration backup
      }
    }

    const migrated = sanitizePersistedPayload(legacyRaw, ownerUid, uidBackupKey);
    const { planTier: _ignoredTier, subscription: _ignoredSub, ...safeMigrated } =
      migrated;
    localStorage.setItem(
      uidKey,
      JSON.stringify({
        ...safeMigrated,
        ownerUid,
        planTier: 'free',
        subscription: null,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      })
    );
    localStorage.setItem(LEGACY_MIGRATION_OWNER_KEY, ownerUid);

    // Clear un-namespaced legacy/guest slots so no second account can claim them
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem(PRE_MIGRATION_BACKUP_KEY);

    return migrated;
  } catch {
    return null;
  }
}

export function loadAppData(uid?: string | null): AppPersistedData {
  const owner = normalizeOwnerUid(uid);
  const storageKey = getStorageKeyForUid(owner);
  const backupKey = getBackupKeyForUid(owner);

  try {
    if (owner !== GUEST_OWNER_UID) {
      const namespacedRaw = localStorage.getItem(storageKey);
      if (namespacedRaw) {
        const parsed = JSON.parse(namespacedRaw) as Partial<AppPersistedData>;
        const storedOwner = parsed.ownerUid ? normalizeOwnerUid(parsed.ownerUid) : owner;
        if (storedOwner !== owner) {
          return createDefaultAppData(owner);
        }
        return sanitizePersistedPayload(namespacedRaw, owner, backupKey);
      }

      const migrated = tryMigrateLegacyOrGuestDataOnce(owner);
      if (migrated) {
        return migrated;
      }

      return createDefaultAppData(owner);
    }

    const guestRaw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!guestRaw) {
      return createDefaultAppData(GUEST_OWNER_UID);
    }

    const parsedGuest = JSON.parse(guestRaw) as Partial<AppPersistedData>;
    const storedOwner = normalizeOwnerUid(parsedGuest.ownerUid);
    if (storedOwner !== GUEST_OWNER_UID) {
      return createDefaultAppData(GUEST_OWNER_UID);
    }

    return sanitizePersistedPayload(guestRaw, GUEST_OWNER_UID, backupKey);
  } catch {
    return createDefaultAppData(owner);
  }
}

export function saveAppData(data: AppPersistedData, uid?: string | null) {
  const targetOwner = normalizeOwnerUid(uid);
  const dataOwner = data.ownerUid ? normalizeOwnerUid(data.ownerUid) : targetOwner;

  // Never persist data owned by one account into another account's namespace
  if (dataOwner !== targetOwner) {
    return;
  }

  try {
    // Strip authoritative subscription fields from client localStorage
    const { planTier: _ignoredTier, subscription: _ignoredSub, ...safeLocalData } =
      data;
    const storageKey = getStorageKeyForUid(targetOwner);
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        ...safeLocalData,
        ownerUid: targetOwner,
        planTier: 'free',
        subscription: null,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      })
    );
    saveUiPrefs({
      language: data.language,
      theme: data.theme,
      weightUnit: data.weightUnit,
    });
  } catch {
    // Ignore storage quota errors
  }
}

export function exportStorageBackupJson(uid?: string | null): string | null {
  const owner = normalizeOwnerUid(uid);
  try {
    const namespaced = localStorage.getItem(getStorageKeyForUid(owner));
    if (namespaced) return namespaced;
    if (owner === GUEST_OWNER_UID) {
      return localStorage.getItem(LEGACY_STORAGE_KEY);
    }
    return null;
  } catch {
    return null;
  }
}

export function restorePreMigrationBackup(uid?: string | null): boolean {
  const owner = normalizeOwnerUid(uid);
  try {
    const snap = localStorage.getItem(getBackupKeyForUid(owner));
    if (!snap) return false;
    const parsed = JSON.parse(snap) as { raw?: unknown; ownerUid?: unknown };
    if (
      typeof parsed.ownerUid === 'string' &&
      normalizeOwnerUid(parsed.ownerUid) !== owner
    ) {
      return false;
    }
    if (typeof parsed.raw !== 'string' || !parsed.raw.trim()) return false;
    const rawParsed = JSON.parse(parsed.raw) as Partial<AppPersistedData>;
    const rawOwner = normalizeOwnerUid(rawParsed.ownerUid);
    if (rawOwner !== GUEST_OWNER_UID && rawOwner !== owner) {
      return false;
    }
    localStorage.setItem(
      getStorageKeyForUid(owner),
      JSON.stringify({
        ...rawParsed,
        ownerUid: owner,
        planTier: 'free',
        subscription: null,
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearAllLocalAppData(uid?: string | null): AppPersistedData {
  const hasExplicitUid = typeof uid === 'string' && uid.trim().length > 0 && uid.trim() !== GUEST_OWNER_UID;
  try {
    if (hasExplicitUid) {
      const owner = normalizeOwnerUid(uid);
      localStorage.removeItem(getStorageKeyForUid(owner));
      localStorage.removeItem(getBackupKeyForUid(owner));
      invalidateCachePrefix(`user_account:${owner}`);
      clearOfflineCacheStorage(owner);
      return createDefaultAppData(owner);
    }

    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem(PRE_MIGRATION_BACKUP_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
  invalidateCachePrefix('');
  clearOfflineCacheStorage();
  return createDefaultAppData(GUEST_OWNER_UID);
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

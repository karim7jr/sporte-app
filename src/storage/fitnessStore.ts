import {
  DailyActivityEntry,
  Language,
  MealEntry,
  PlanTier,
  RecoveryCheckIn,
  SavedRunSession,
  SavedWorkoutSession,
  SessionExercise,
  SessionSummary,
  ThemeMode,
  UserProfile,
  WeightEntry,
  WeightUnit,
} from '../domain/types';

const STORAGE_KEY = 'strength_fitness_app_data_v1';
const LEGACY_STORAGE_KEY = 'qowafit_app_data_v1';

export interface AppPersistedData {
  language: Language;
  theme: ThemeMode;
  weightUnit: WeightUnit;
  planTier: PlanTier;
  profile: UserProfile | null;
  meals: MealEntry[];
  weights: WeightEntry[];
  workoutHistory: SavedWorkoutSession[];
  runHistory: SavedRunSession[];
  recoveryCheckIns: RecoveryCheckIn[];
  dailyActivity: DailyActivityEntry[];
  dailyStepsGoal: number;
  weeklyWorkoutGoal: number;
  activeSession: {
    startedAt: number;
    exercises: SessionExercise[];
  } | null;
}

const DEFAULT_DATA: AppPersistedData = {
  language: 'ar',
  theme: 'light',
  weightUnit: 'kg',
  planTier: 'free',
  profile: null,
  meals: [],
  weights: [],
  workoutHistory: [],
  runHistory: [],
  recoveryCheckIns: [],
  dailyActivity: [],
  dailyStepsGoal: 8000,
  weeklyWorkoutGoal: 4,
  activeSession: null,
};

export function loadAppData(): AppPersistedData {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_DATA;
    const parsed = JSON.parse(raw) as Partial<AppPersistedData>;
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
    const planTier: PlanTier =
      parsed.planTier === 'pro_monthly' || parsed.planTier === 'pro_annual'
        ? parsed.planTier
        : 'free';
    return {
      language: parsed.language === 'en' ? 'en' : 'ar',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      weightUnit: parsed.weightUnit === 'lbs' ? 'lbs' : 'kg',
      planTier,
      profile: parsed.profile ?? null,
      meals: Array.isArray(parsed.meals) ? parsed.meals : [],
      weights: Array.isArray(parsed.weights) ? parsed.weights : [],
      workoutHistory: Array.isArray(parsed.workoutHistory) ? parsed.workoutHistory : [],
      runHistory: Array.isArray(parsed.runHistory) ? parsed.runHistory : [],
      recoveryCheckIns: Array.isArray(parsed.recoveryCheckIns) ? parsed.recoveryCheckIns : [],
      dailyActivity: Array.isArray(parsed.dailyActivity) ? parsed.dailyActivity : [],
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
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

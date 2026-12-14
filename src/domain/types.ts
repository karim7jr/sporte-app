export type Language = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';
export type WeightUnit = 'kg' | 'lbs';
export type PlanTier = 'free' | 'pro_monthly' | 'pro_annual' | 'coach_monthly';

export type PaymentMethodId = 'binance' | 'shamcash' | 'instant';

export interface SubscriptionRecord {
  tier: PlanTier;
  status: 'active' | 'cancelled';
  billingCycle: 'monthly' | 'annual' | 'free';
  activatedAt: number;
  nextBillingAt: number | null;
  amountPaidUsd: number;
  currency: 'USD';
  paymentMethodLabel: string;
  receiptId: string;
  billingEmail?: string;
  promoCode?: string;
}

export type MuscleGroup = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core';
export type EquipmentType = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight';

export interface BilingualText {
  ar: string;
  en: string;
}

export interface Exercise {
  id: string;
  name: BilingualText;
  muscle: MuscleGroup;
  equipment: EquipmentType;
  isCompound: boolean;
  defaultSets: number;
  repRangeMin: number;
  repRangeMax: number;
  cues: BilingualText;
  videoId?: string;
}

export interface SetLog {
  index: number;
  weight: number;
  reps: number;
  rpe: number;
  done: boolean;
}

export interface SessionExercise {
  exercise: Exercise;
  sets: SetLog[];
  notes?: string;
}

export interface SessionSummary {
  sessionId: string;
  startedAt: number;
  sets: SetLog[];
}

export interface SavedWorkoutSession {
  id: string;
  title: BilingualText;
  startedAt: number;
  finishedAt: number;
  exercises: {
    exerciseId: string;
    exerciseName: BilingualText;
    muscle: MuscleGroup;
    sets: SetLog[];
    notes?: string;
  }[];
  totalVolumeKg: number;
  deloadActive: boolean;
}

export interface ProgressionSuggestion {
  recommendedWeight: number;
  recommendedWeightKg: number;
  recommendedReps: number;
  reasonKey: 'increase_weight' | 'add_rep' | 'deload_recover' | 'maintain_base';
}

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
}

export enum ActivityLevel {
  SEDENTARY = 'SEDENTARY',
  LIGHT = 'LIGHT',
  MODERATE = 'MODERATE',
  HIGH = 'HIGH',
  VERY_HIGH = 'VERY_HIGH',
}

export enum Goal {
  WEIGHT_LOSS = 'WEIGHT_LOSS',
  MAINTAIN = 'MAINTAIN',
  MUSCLE_GAIN = 'MUSCLE_GAIN',
}

export interface Macros {
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export interface UserProfile {
  gender: Gender;
  age: number;
  weightKg: number;
  heightCm: number;
  activity: ActivityLevel;
  goal: Goal;
  bmr: number;
  tdee: number;
  targetKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  updatedAt: number;
}

export interface MealEntry {
  id: string;
  name: string;
  kcal: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  dateEpochDay: number;
  loggedAt: number;
}

export interface WeightEntry {
  dateEpochDay: number;
  weightKg: number;
  loggedAt: number;
}

export interface RecoveryCheckIn {
  dateEpochDay: number;
  sleepHours: number;
  sleepQuality: 1 | 2 | 3 | 4 | 5;
  sorenessLevel: 1 | 2 | 3 | 4 | 5;
  updatedAt: number;
}

export type HealthSyncSource = 'manual' | 'import' | 'health_connect';

export interface DailyActivityEntry {
  dateEpochDay: number;
  steps: number;
  activeCalories: number;
  sleepHours?: number;
  source: HealthSyncSource;
  updatedAt: number;
}

export interface RunTrackPoint {
  lat: number;
  lng: number;
  timestamp: number;
  accuracy?: number;
}

export type RunSource = 'gps' | 'watch_ble' | 'gpx_import' | 'manual';

export interface SavedRunSession {
  id: string;
  startedAt: number;
  finishedAt: number;
  durationSec: number;
  distanceKm: number;
  avgPaceSecPerKm: number | null;
  caloriesBurned: number;
  avgHeartRateBpm?: number;
  maxHeartRateBpm?: number;
  avgCadenceSpm?: number;
  watchName?: string;
  source: RunSource;
  routePoints: RunTrackPoint[];
}

export type RecipeCategory =
  | 'breakfast'
  | 'main'
  | 'snack'
  | 'healthy_sweets'
  | 'oat_sweets';
export type RecipeGoalTag = 'high_protein' | 'weight_loss' | 'muscle_gain';

export interface HealthyRecipe {
  id: string;
  category: RecipeCategory;
  tags: RecipeGoalTag[];
  prepMinutes: number;
  servings: number;
  yieldLabel?: BilingualText;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  title: BilingualText;
  summary: BilingualText;
  ingredients: {
    ar: string[];
    en: string[];
  };
  steps: {
    ar: string[];
    en: string[];
  };
}

export interface WaterIntakeEntry {
  dateEpochDay: number;
  ml: number;
  updatedAt: number;
}

export type WaterReminderInterval = 60 | 90 | 120 | 180;

export interface ReminderSettings {
  waterEnabled: boolean;
  waterIntervalMinutes: WaterReminderInterval;
  waterStartHour: number;
  waterEndHour: number;
  lastWaterNotifiedAt?: number;
  workoutEnabled: boolean;
  workoutTime: string;
  workoutDays: number[]; // JS getDay(): 0=Sun..6=Sat
  lastWorkoutNotifiedDay?: number;
}

import { ActivityLevel, Gender, Goal, Macros } from './types';

export const ACTIVITY_MULTIPLIER: Record<ActivityLevel, number> = {
  [ActivityLevel.SEDENTARY]: 1.2,
  [ActivityLevel.LIGHT]: 1.375,
  [ActivityLevel.MODERATE]: 1.55,
  [ActivityLevel.HIGH]: 1.725,
  [ActivityLevel.VERY_HIGH]: 1.9,
};

export const GOAL_CALORIE_OFFSET: Record<Goal, number> = {
  [Goal.WEIGHT_LOSS]: -400,
  [Goal.MAINTAIN]: 0,
  [Goal.MUSCLE_GAIN]: 300,
};

export const NutritionCalculator = {
  bmr(gender: Gender, weightKg: number, heightCm: number, age: number): number {
    const base = 10.0 * weightKg + 6.25 * heightCm - 5.0 * age;
    return gender === Gender.MALE ? base + 5.0 : base - 161.0;
  },

  tdee(bmr: number, activity: ActivityLevel): number {
    return bmr * ACTIVITY_MULTIPLIER[activity];
  },

  dailyTarget(tdee: number, goal: Goal): number {
    return Math.max(1200.0, tdee + GOAL_CALORIE_OFFSET[goal]);
  },
};

export type ValidationErrorKey =
  | 'age_out_of_range'
  | 'weight_out_of_range'
  | 'height_out_of_range';

export type ProfileValidationErrors = Partial<
  Record<'age' | 'weight' | 'height', ValidationErrorKey>
>;

export const ProfileValidator = {
  validate(age: number, weightKg: number, heightCm: number): ProfileValidationErrors {
    const errors: ProfileValidationErrors = {};
    if (!Number.isFinite(age) || age < 14 || age > 90) {
      errors.age = 'age_out_of_range';
    }
    if (!Number.isFinite(weightKg) || weightKg < 30.0 || weightKg > 300.0) {
      errors.weight = 'weight_out_of_range';
    }
    if (!Number.isFinite(heightCm) || heightCm < 120.0 || heightCm > 230.0) {
      errors.height = 'height_out_of_range';
    }
    return errors;
  },
};

export interface MacroAutoSuggestion extends Macros {
  ratios: {
    proteinPct: number;
    carbsPct: number;
    fatPct: number;
  };
}

const ACTIVITY_MACRO_RATIOS: Record<
  ActivityLevel,
  { proteinPct: number; carbsPct: number; fatPct: number }
> = {
  [ActivityLevel.SEDENTARY]: { proteinPct: 33, carbsPct: 35, fatPct: 32 },
  [ActivityLevel.LIGHT]: { proteinPct: 32, carbsPct: 38, fatPct: 30 },
  [ActivityLevel.MODERATE]: { proteinPct: 30, carbsPct: 42, fatPct: 28 },
  [ActivityLevel.HIGH]: { proteinPct: 28, carbsPct: 47, fatPct: 25 },
  [ActivityLevel.VERY_HIGH]: { proteinPct: 26, carbsPct: 52, fatPct: 22 },
};

export const MacroCalculator = {
  split(targetKcal: number, weightKg: number, goal: Goal): Macros {
    const proteinPerKg = goal === Goal.MUSCLE_GAIN ? 2.0 : 1.8;
    const rawProtein = proteinPerKg * weightKg;
    const rawFat = (targetKcal * 0.275) / 9.0;

    // Prevent protein + fat from exceeding targetKcal on high body-weight / low-kcal targets
    const maxProteinKcal = targetKcal * 0.65;
    const proteinG = Math.round(
      Math.min(rawProtein * 4, maxProteinKcal) / 4
    );
    const fatG = Math.round(rawFat);
    const remainingKcal = Math.max(0, targetKcal - proteinG * 4 - fatG * 9);
    const carbsG = Math.round(remainingKcal / 4.0);

    return {
      proteinG,
      fatG,
      carbsG,
    };
  },

  suggestFromTarget(
    targetKcal: number,
    activity: ActivityLevel
  ): MacroAutoSuggestion {
    const safeKcal = Math.max(800, Math.min(10000, Math.round(targetKcal) || 2000));
    const ratios = ACTIVITY_MACRO_RATIOS[activity];
    const proteinG = Math.round((safeKcal * (ratios.proteinPct / 100)) / 4);
    const fatG = Math.round((safeKcal * (ratios.fatPct / 100)) / 9);
    const remainingKcal = Math.max(0, safeKcal - proteinG * 4 - fatG * 9);
    const carbsG = Math.round(remainingKcal / 4);

    return {
      proteinG,
      carbsG,
      fatG,
      ratios,
    };
  },
};

export function getLocalEpochDay(date: Date = new Date()): number {
  const utcMidnight = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );
  return Math.floor(utcMidnight / 86_400_000);
}

export function formatEpochDay(epochDay: number, locale: 'ar' | 'en'): string {
  const date = new Date(epochDay * 86_400_000);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

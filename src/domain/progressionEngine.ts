import {
  Exercise,
  ProgressionSuggestion,
  SessionSummary,
  WeightUnit,
} from './types';
import { fromDisplayWeight, toDisplayWeight } from './units';

export const ProgressionEngine = {
  sessionVolume(session: SessionSummary): number {
    return session.sets
      .filter((s) => s.done && s.weight >= 0 && s.reps > 0)
      .reduce((sum, s) => sum + s.weight * s.reps, 0);
  },

  averageRpe(session: SessionSummary): number {
    const doneSets = session.sets.filter((s) => s.done && s.rpe > 0);
    if (doneSets.length === 0) return 0;
    return doneSets.reduce((sum, s) => sum + s.rpe, 0) / doneSets.length;
  },

  /**
   * Expects sessions ordered newest-first (`ORDER BY ws.startedAt DESC`).
   * Detects 3 consecutive volume drops across the last 4 sessions:
   * newest < prev1 < prev2 < oldest
   */
  needsDeload(recentSessionsNewestFirst: SessionSummary[]): boolean {
    if (recentSessionsNewestFirst.length < 4) return false;
    const ordered = [...recentSessionsNewestFirst]
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 4);

    const volumes = ordered.map((s) => this.sessionVolume(s));
    const threeConsecutiveDrops =
      volumes[0] < volumes[1] &&
      volumes[1] < volumes[2] &&
      volumes[2] < volumes[3];

    if (threeConsecutiveDrops) return true;

    const avgRpes = ordered.slice(0, 3).map((s) => this.averageRpe(s));
    const chronicHighRpe = avgRpes.every((rpe) => rpe >= 9.3);
    return chronicHighRpe;
  },

  suggestNextTarget(
    exercise: Exercise,
    recentSessionsNewestFirst: SessionSummary[],
    deloadSuggested: boolean,
    unit: WeightUnit = 'kg'
  ): ProgressionSuggestion | null {
    const sorted = [...recentSessionsNewestFirst].sort(
      (a, b) => b.startedAt - a.startedAt
    );
    const latest = sorted[0];
    if (!latest) return null;

    const doneSets = latest.sets.filter((s) => s.done);
    if (doneSets.length === 0) return null;

    const workingWeightKg = doneSets[0].weight;
    const workingDisplay = toDisplayWeight(workingWeightKg, unit, 1);
    const minReps = Math.min(...doneSets.map((s) => s.reps));
    const avgRpe = this.averageRpe(latest);

    const stepSize = unit === 'lbs' ? 5 : 2.5;
    if (deloadSuggested) {
      const reducedDisplay = Math.max(
        0,
        Math.round((workingDisplay * 0.85) / stepSize) * stepSize
      );
      return {
        recommendedWeight: reducedDisplay,
        recommendedWeightKg: fromDisplayWeight(reducedDisplay, unit),
        recommendedReps: exercise.repRangeMin,
        reasonKey: 'deload_recover',
      };
    }

    const increment =
      unit === 'lbs'
        ? exercise.isCompound
          ? 5
          : 2.5
        : exercise.isCompound
          ? 2.5
          : 1.25;

    if (minReps >= exercise.repRangeMax && (avgRpe === 0 || avgRpe <= 8.5)) {
      if (exercise.equipment === 'bodyweight' && workingWeightKg === 0) {
        return {
          recommendedWeight: 0,
          recommendedWeightKg: 0,
          recommendedReps: Math.min(exercise.repRangeMax + 2, minReps + 2),
          reasonKey: 'add_rep',
        };
      }
      const nextDisplay = Number((workingDisplay + increment).toFixed(2));
      return {
        recommendedWeight: nextDisplay,
        recommendedWeightKg: fromDisplayWeight(nextDisplay, unit),
        recommendedReps: exercise.repRangeMin,
        reasonKey: 'increase_weight',
      };
    }

    if (minReps < exercise.repRangeMax && (avgRpe === 0 || avgRpe <= 9.0)) {
      return {
        recommendedWeight: workingDisplay,
        recommendedWeightKg: workingWeightKg,
        recommendedReps: Math.min(exercise.repRangeMax, minReps + 1),
        reasonKey: 'add_rep',
      };
    }

    return {
      recommendedWeight: workingDisplay,
      recommendedWeightKg: workingWeightKg,
      recommendedReps: minReps,
      reasonKey: 'maintain_base',
    };
  },
};

import { getLocalEpochDay } from './nutrition';
import { RecoveryCheckIn, SavedWorkoutSession } from './types';

export type RecoveryReadiness = 'high_intensity' | 'moderate' | 'recovery_focused';
export type TrendDirection = 'up' | 'stable' | 'down';

export interface DailyRecoveryAnalysis {
  score: number;
  readiness: RecoveryReadiness;
  hasTodayCheckIn: boolean;
  todayCheckIn: RecoveryCheckIn | null;
  sleepScore: number;
  sleepTrend: TrendDirection;
  avgSleepHours: number;
  sorenessScore: number;
  sorenessTrend: TrendDirection;
  avgSoreness: number;
  intensityScore: number;
  recentAvgRpe: number | null;
  recentSessions7d: number;
  consecutiveTrainingDays: number;
  intensityTrend: TrendDirection;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function scoreSleepEntry(entry: RecoveryCheckIn): number {
  // Ideal sleep duration is 7.5–9 hours; penalty for < 7h
  const hours = clamp(entry.sleepHours, 3, 12);
  let durationScore = 100;
  if (hours < 7.5) {
    durationScore = clamp(40 + ((hours - 4) / 3.5) * 60, 15, 100);
  } else if (hours > 9.5) {
    durationScore = 88;
  }
  const qualityScore = ((clamp(entry.sleepQuality, 1, 5) - 1) / 4) * 100;
  return Math.round(durationScore * 0.65 + qualityScore * 0.35);
}

function scoreSorenessLevel(level: number): number {
  // 1 = fresh (100), 2 = mild (82), 3 = moderate (60), 4 = high (38), 5 = severe (18)
  const map: Record<number, number> = {
    1: 100,
    2: 82,
    3: 60,
    4: 38,
    5: 18,
  };
  return map[clamp(Math.round(level), 1, 5)] ?? 60;
}

function computeAvgRpe(sessions: SavedWorkoutSession[]): number | null {
  let sum = 0;
  let count = 0;
  for (const s of sessions) {
    for (const ex of s.exercises) {
      for (const set of ex.sets) {
        if (set.done && Number.isFinite(set.rpe) && set.rpe > 0) {
          sum += set.rpe;
          count += 1;
        }
      }
    }
  }
  return count > 0 ? sum / count : null;
}

export function analyzeDailyRecovery(params: {
  todayEpochDay: number;
  checkIns: RecoveryCheckIn[];
  workoutHistory: SavedWorkoutSession[];
}): DailyRecoveryAnalysis {
  const { todayEpochDay, checkIns, workoutHistory } = params;

  const sortedCheckIns = [...checkIns].sort(
    (a, b) => b.dateEpochDay - a.dateEpochDay
  );
  const todayCheckIn =
    sortedCheckIns.find((c) => c.dateEpochDay === todayEpochDay) ?? null;

  const recent7CheckIns = sortedCheckIns.filter(
    (c) =>
      c.dateEpochDay >= todayEpochDay - 6 && c.dateEpochDay <= todayEpochDay
  );
  const priorCheckIns = sortedCheckIns.filter(
    (c) =>
      c.dateEpochDay >= todayEpochDay - 13 && c.dateEpochDay <= todayEpochDay - 7
  );

  // 1. Sleep analysis (40% weight)
  let sleepScore = 72;
  let avgSleepHours = 7.5;
  let sleepTrend: TrendDirection = 'stable';

  if (recent7CheckIns.length > 0) {
    const avgRecentSleep =
      recent7CheckIns.reduce((sum, c) => sum + scoreSleepEntry(c), 0) /
      recent7CheckIns.length;
    avgSleepHours = Number(
      (
        recent7CheckIns.reduce((sum, c) => sum + c.sleepHours, 0) /
        recent7CheckIns.length
      ).toFixed(1)
    );
    if (todayCheckIn) {
      sleepScore = Math.round(
        scoreSleepEntry(todayCheckIn) * 0.65 + avgRecentSleep * 0.35
      );
    } else {
      sleepScore = Math.round(avgRecentSleep);
    }

    if (priorCheckIns.length > 0) {
      const priorAvg =
        priorCheckIns.reduce((sum, c) => sum + scoreSleepEntry(c), 0) /
        priorCheckIns.length;
      if (avgRecentSleep - priorAvg >= 6) sleepTrend = 'up';
      else if (priorAvg - avgRecentSleep >= 6) sleepTrend = 'down';
    } else if (todayCheckIn && recent7CheckIns.length >= 2) {
      const todayS = scoreSleepEntry(todayCheckIn);
      if (todayS - avgRecentSleep >= 8) sleepTrend = 'up';
      else if (avgRecentSleep - todayS >= 8) sleepTrend = 'down';
    }
  }

  // 2. Muscle soreness analysis (30% weight)
  let sorenessScore = 76;
  let avgSoreness = 2.0;
  let sorenessTrend: TrendDirection = 'stable';

  if (recent7CheckIns.length > 0) {
    const avgRecentSorenessScore =
      recent7CheckIns.reduce(
        (sum, c) => sum + scoreSorenessLevel(c.sorenessLevel),
        0
      ) / recent7CheckIns.length;
    avgSoreness = Number(
      (
        recent7CheckIns.reduce((sum, c) => sum + c.sorenessLevel, 0) /
        recent7CheckIns.length
      ).toFixed(1)
    );
    if (todayCheckIn) {
      sorenessScore = Math.round(
        scoreSorenessLevel(todayCheckIn.sorenessLevel) * 0.7 +
          avgRecentSorenessScore * 0.3
      );
    } else {
      sorenessScore = Math.round(avgRecentSorenessScore);
    }

    if (priorCheckIns.length > 0) {
      const priorSorenessScore =
        priorCheckIns.reduce(
          (sum, c) => sum + scoreSorenessLevel(c.sorenessLevel),
          0
        ) / priorCheckIns.length;
      if (avgRecentSorenessScore - priorSorenessScore >= 8) sorenessTrend = 'up';
      else if (priorSorenessScore - avgRecentSorenessScore >= 8) sorenessTrend = 'down';
    }
  }

  // 3. Workout intensity & load analysis (30% weight)
  const sessionsLast7d = workoutHistory.filter((s) => {
    const day = getLocalEpochDay(new Date(s.startedAt));
    return day >= todayEpochDay - 6 && day <= todayEpochDay;
  });
  const sessionsPrior21d = workoutHistory.filter((s) => {
    const day = getLocalEpochDay(new Date(s.startedAt));
    return day >= todayEpochDay - 27 && day <= todayEpochDay - 7;
  });

  const trainedDaySet = new Set(
    workoutHistory.map((s) => getLocalEpochDay(new Date(s.startedAt)))
  );
  let consecutiveTrainingDays = 0;
  let cursor = trainedDaySet.has(todayEpochDay)
    ? todayEpochDay
    : todayEpochDay - 1;
  while (trainedDaySet.has(cursor) && consecutiveTrainingDays < 14) {
    consecutiveTrainingDays += 1;
    cursor -= 1;
  }

  const recentAvgRpe = computeAvgRpe(sessionsLast7d);
  const priorAvgRpe = computeAvgRpe(sessionsPrior21d);
  const trainedYesterday = trainedDaySet.has(todayEpochDay - 1);

  let intensityScore = 85;
  if (sessionsLast7d.length > 0) {
    // High average RPE (>= 8.5) or 4+ consecutive days increases fatigue
    const rpeVal = recentAvgRpe ?? 7.5;
    const rpePenalty = rpeVal > 7.5 ? (rpeVal - 7.5) * 14 : 0;
    const streakPenalty =
      consecutiveTrainingDays >= 3 ? (consecutiveTrainingDays - 2) * 11 : 0;
    const frequencyPenalty =
      sessionsLast7d.length >= 6 ? (sessionsLast7d.length - 5) * 10 : 0;

    // Acute vs chronic weekly volume spike check
    const recentVol = sessionsLast7d.reduce((sum, s) => sum + s.totalVolumeKg, 0);
    const baselineWeeklyVol =
      sessionsPrior21d.length > 0
        ? sessionsPrior21d.reduce((sum, s) => sum + s.totalVolumeKg, 0) / 3
        : recentVol;
    const volumeSpikePenalty =
      baselineWeeklyVol > 0 && recentVol > baselineWeeklyVol * 1.35 ? 12 : 0;

    // Bonus for having had a rest day yesterday
    const restDayBonus = !trainedYesterday && consecutiveTrainingDays === 0 ? 6 : 0;

    intensityScore = Math.round(
      clamp(
        95 - rpePenalty - streakPenalty - frequencyPenalty - volumeSpikePenalty + restDayBonus,
        20,
        100
      )
    );
  }

  let intensityTrend: TrendDirection = 'stable';
  if (recentAvgRpe !== null && priorAvgRpe !== null) {
    // Lower RPE / lighter strain = upward readiness trend; surging RPE = downward readiness
    if (recentAvgRpe - priorAvgRpe >= 0.7) intensityTrend = 'down';
    else if (priorAvgRpe - recentAvgRpe >= 0.7) intensityTrend = 'up';
  } else if (consecutiveTrainingDays >= 3) {
    intensityTrend = 'down';
  }

  const rawScore = Math.round(
    clamp(
      sleepScore * 0.4 + sorenessScore * 0.3 + intensityScore * 0.3,
      10,
      100
    )
  );

  let readiness: RecoveryReadiness = 'moderate';
  if (rawScore >= 75) readiness = 'high_intensity';
  else if (rawScore < 50) readiness = 'recovery_focused';

  return {
    score: rawScore,
    readiness,
    hasTodayCheckIn: Boolean(todayCheckIn),
    todayCheckIn,
    sleepScore,
    sleepTrend,
    avgSleepHours,
    sorenessScore,
    sorenessTrend,
    avgSoreness,
    intensityScore,
    recentAvgRpe: recentAvgRpe !== null ? Number(recentAvgRpe.toFixed(1)) : null,
    recentSessions7d: sessionsLast7d.length,
    consecutiveTrainingDays,
    intensityTrend,
  };
}

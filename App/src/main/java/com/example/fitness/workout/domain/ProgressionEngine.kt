package com.example.fitness.workout.domain

object ProgressionEngine {

    fun sessionVolume(session: SessionSummary): Double =
        session.sets
            .filter { it.done && it.weight >= 0.0 && it.reps > 0 }
            .sumOf { it.weight * it.reps }

    fun averageRpe(session: SessionSummary): Double {
        val rpes = session.sets.filter { it.done }.mapNotNull { it.rpe }
        return if (rpes.isEmpty()) 0.0 else rpes.average()
    }

    /**
     * Expects recent sessions ordered newest-first (`ORDER BY ws.startedAt DESC`).
     * Detects 3 consecutive volume drops across the last 4 sessions,
     * or 3 consecutive sessions with average RPE >= 9.3.
     */
    fun needsDeload(recentSessionsNewestFirst: List<SessionSummary>): Boolean {
        if (recentSessionsNewestFirst.size < 4) return false
        val ordered = recentSessionsNewestFirst
            .sortedByDescending { it.startedAt }
            .take(4)

        val volumes = ordered.map { sessionVolume(it) }
        val threeConsecutiveDrops =
            volumes[0] < volumes[1] &&
                volumes[1] < volumes[2] &&
                volumes[2] < volumes[3]

        if (threeConsecutiveDrops) return true

        val recentThreeRpe = ordered.take(3).map { averageRpe(it) }
        return recentThreeRpe.all { it >= 9.3 }
    }
}

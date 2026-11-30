package com.example.fitness.workout.data

import com.example.fitness.workout.domain.SessionSummary
import com.example.fitness.workout.domain.SetLog
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class WorkoutRepository @Inject constructor(
    private val setDao: ExerciseSetDao
) {
    suspend fun recentSessions(exerciseId: String, limit: Int): List<SessionSummary> {
        val rows = setDao.recentSetsForExercise(exerciseId, limit)
        if (rows.isEmpty()) return emptyList()

        val grouped = rows.groupBy { it.sessionId }
        val sessionMap = setDao.sessionsByIds(grouped.keys.toList())
            .associateBy { it.id }

        return grouped.entries.map { (sessionId, sessionRows) ->
            SessionSummary(
                sessionId = sessionId,
                startedAt = sessionMap[sessionId]?.startedAt ?: 0L,
                sets = sessionRows.map {
                    SetLog(
                        index = it.setIndex,
                        weight = it.weight,
                        reps = it.reps,
                        rpe = it.rpe,
                        done = it.done
                    )
                }
            )
        }.sortedByDescending { it.startedAt }
    }
}

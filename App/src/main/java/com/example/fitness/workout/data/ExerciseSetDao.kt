package com.example.fitness.workout.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import com.example.fitness.workout.domain.ExerciseSetEntity
import com.example.fitness.workout.domain.WorkoutSessionEntity

@Dao
interface ExerciseSetDao {
    @Query(
        """
        SELECT es.* FROM exercise_sets es
        INNER JOIN workout_sessions ws ON es.sessionId = ws.id
        WHERE es.exerciseId = :exerciseId
          AND es.sessionId IN (
              SELECT es2.sessionId
              FROM exercise_sets es2
              INNER JOIN workout_sessions ws2 ON es2.sessionId = ws2.id
              WHERE es2.exerciseId = :exerciseId
              GROUP BY es2.sessionId
              ORDER BY MAX(ws2.startedAt) DESC
              LIMIT :limit
          )
        ORDER BY ws.startedAt DESC, es.setIndex ASC
        """
    )
    suspend fun recentSetsForExercise(exerciseId: String, limit: Int): List<ExerciseSetEntity>

    @Query("SELECT * FROM workout_sessions WHERE id IN (:sessionIds)")
    suspend fun sessionsByIds(sessionIds: List<String>): List<WorkoutSessionEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSession(session: WorkoutSessionEntity)

    @Insert
    suspend fun insertSets(sets: List<ExerciseSetEntity>)
}

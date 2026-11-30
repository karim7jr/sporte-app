package com.example.fitness.workout.domain

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "workout_sessions")
data class WorkoutSessionEntity(
    @PrimaryKey val id: String,
    val startedAt: Long,
    val finishedAt: Long? = null
)

@Entity(
    tableName = "exercise_sets",
    foreignKeys = [
        ForeignKey(
            entity = WorkoutSessionEntity::class,
            parentColumns = ["id"],
            childColumns = ["sessionId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["sessionId"]),
        Index(value = ["exerciseId"])
    ]
)
data class ExerciseSetEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val sessionId: String,
    val exerciseId: String,
    val setIndex: Int,
    val weight: Double,
    val reps: Int,
    val rpe: Double? = null,
    val done: Boolean = true
)

data class ExerciseInfo(
    val id: String,
    val nameEn: String,
    val nameAr: String,
    val isCompound: Boolean = true
)

data class SetLog(
    val index: Int,
    val weight: Double,
    val reps: Int,
    val rpe: Double? = null,
    val done: Boolean = false
)

data class SessionExercise(
    val exercise: ExerciseInfo,
    val sets: List<SetLog>
)

data class SessionSummary(
    val sessionId: String,
    val startedAt: Long,
    val sets: List<SetLog>
)

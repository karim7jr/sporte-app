package com.example.fitness.workout.ui

import com.example.fitness.workout.domain.SessionExercise

data class LiveSessionUiState(
    val exercises: List<SessionExercise> = emptyList(),
    val startedAt: Long = System.currentTimeMillis(),
    val isSaving: Boolean = false,
    val deloadSuggested: Boolean = false
) {
    val totalSets: Int get() = exercises.sumOf { it.sets.size }
    val doneSets: Int get() = exercises.sumOf { ex -> ex.sets.count { it.done } }
    val progress: Float get() = if (totalSets == 0) 0f else doneSets.toFloat() / totalSets
}

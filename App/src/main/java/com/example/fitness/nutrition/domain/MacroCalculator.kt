package com.example.fitness.nutrition.domain

import kotlin.math.min
import kotlin.math.roundToInt

data class Macros(val proteinG: Int, val fatG: Int, val carbsG: Int)

object MacroCalculator {
    fun split(targetKcal: Double, weightKg: Double, goal: Goal): Macros {
        val proteinPerKg = if (goal == Goal.MUSCLE_GAIN) 2.0 else 1.8
        val rawProteinKcal = proteinPerKg * weightKg * 4.0
        val cappedProteinKcal = min(rawProteinKcal, targetKcal * 0.65)
        val protein = cappedProteinKcal / 4.0
        val fat = targetKcal * 0.275 / 9.0
        val carbs = (targetKcal - protein * 4.0 - fat * 9.0) / 4.0
        return Macros(
            proteinG = protein.roundToInt(),
            fatG = fat.roundToInt(),
            carbsG = carbs.coerceAtLeast(0.0).roundToInt()
        )
    }
}

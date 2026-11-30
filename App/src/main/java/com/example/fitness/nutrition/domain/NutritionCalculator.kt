package com.example.fitness.nutrition.domain

enum class Gender {
    MALE,
    FEMALE
}

enum class ActivityLevel(val multiplier: Double) {
    SEDENTARY(1.2),
    LIGHT(1.375),
    MODERATE(1.55),
    HIGH(1.725),
    VERY_HIGH(1.9)
}

enum class Goal(val calorieOffset: Double) {
    WEIGHT_LOSS(-400.0),
    MAINTAIN(0.0),
    MUSCLE_GAIN(300.0)
}

object NutritionCalculator {

    fun bmr(
        gender: Gender,
        weightKg: Double,
        heightCm: Double,
        age: Int
    ): Double {
        val base = (10.0 * weightKg) + (6.25 * heightCm) - (5.0 * age)
        return when (gender) {
            Gender.MALE -> base + 5.0
            Gender.FEMALE -> base - 161.0
        }
    }

    fun tdee(bmr: Double, activity: ActivityLevel): Double =
        bmr * activity.multiplier

    fun dailyTarget(tdee: Double, goal: Goal): Double =
        (tdee + goal.calorieOffset).coerceAtLeast(1200.0)
}

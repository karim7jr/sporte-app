package com.example.fitness.nutrition.domain

import com.example.fitness.R

enum class ProfileError(val stringRes: Int) {
    AGE_OUT_OF_RANGE(R.string.age_out_of_range),
    WEIGHT_OUT_OF_RANGE(R.string.weight_out_of_range),
    HEIGHT_OUT_OF_RANGE(R.string.height_out_of_range)
}

object ProfileValidator {
    fun validate(age: Int, weightKg: Double, heightCm: Double): Map<String, ProfileError> {
        val errors = mutableMapOf<String, ProfileError>()
        if (age !in 14..90) errors["age"] = ProfileError.AGE_OUT_OF_RANGE
        if (weightKg.isNaN() || weightKg !in 30.0..300.0) {
            errors["weight"] = ProfileError.WEIGHT_OUT_OF_RANGE
        }
        if (heightCm.isNaN() || heightCm !in 120.0..230.0) {
            errors["height"] = ProfileError.HEIGHT_OUT_OF_RANGE
        }
        return errors
    }
}

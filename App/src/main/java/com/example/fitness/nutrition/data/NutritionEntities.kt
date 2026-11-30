package com.example.fitness.nutrition.data

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey
import com.example.fitness.nutrition.domain.ActivityLevel
import com.example.fitness.nutrition.domain.Gender
import com.example.fitness.nutrition.domain.Goal

@Entity(tableName = "user_profile")
data class ProfileEntity(
    @PrimaryKey val id: Int = 1,
    val gender: Gender,
    val age: Int,
    val weightKg: Double,
    val heightCm: Double,
    val activity: ActivityLevel,
    val goal: Goal,
    val bmr: Int,
    val tdee: Int,
    val targetKcal: Int,
    val proteinG: Int,
    val fatG: Int,
    val carbsG: Int
)

@Entity(
    tableName = "meal_entries",
    indices = [Index(value = ["dateEpochDay"])]
)
data class MealEntry(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val kcal: Int,
    val dateEpochDay: Long,
    val loggedAt: Long
)

@Entity(tableName = "weight_entries")
data class WeightEntry(
    @PrimaryKey val dateEpochDay: Long,
    val weightKg: Double,
    val loggedAt: Long
)

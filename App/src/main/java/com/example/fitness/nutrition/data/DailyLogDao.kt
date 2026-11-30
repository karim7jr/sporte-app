package com.example.fitness.nutrition.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface DailyLogDao {
    @Query("SELECT * FROM meal_entries WHERE dateEpochDay = :day ORDER BY loggedAt")
    fun mealsFor(day: Long): Flow<List<MealEntry>>

    @Query("SELECT COALESCE(SUM(kcal), 0) FROM meal_entries WHERE dateEpochDay = :day")
    fun caloriesFor(day: Long): Flow<Int>

    @Query("SELECT * FROM weight_entries ORDER BY dateEpochDay DESC LIMIT :limit")
    fun recentWeights(limit: Int): Flow<List<WeightEntry>>

    @Query("SELECT COUNT(*) FROM meal_entries")
    suspend fun countMeals(): Int

    @Insert
    suspend fun insertMeal(meal: MealEntry)

    @Query("DELETE FROM meal_entries WHERE id = :mealId")
    suspend fun deleteMealById(mealId: Long)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertWeight(entry: WeightEntry)
}
